// node --test test/  (no Chrome needed: the cookie and fetch APIs are stand-ins)
import { test } from "node:test";
import assert from "node:assert/strict";
import { apiHostFor, isSalesforceHost, findSession, orgIdOf } from "../src/session.js";
import { client, loadOverview, isTestName, readable, sendEmails, orgUsers } from "../src/api.js";
import { dueAlerts, orgSettings, markSent, alertText, dayOf } from "../src/alerts.js";
import { buildEmail, emailInputs, parseAddresses } from "../src/email.js";
import { sfLimit, formatAmount, resetInfo, topLimits, nextMidnight } from "../src/format.js";

test("maps every kind of Salesforce page to the org's My Domain API host", () => {
  assert.equal(apiHostFor("acme.lightning.force.com"), "acme.my.salesforce.com");
  assert.equal(apiHostFor("acme--uat.sandbox.lightning.force.com"), "acme--uat.sandbox.my.salesforce.com");
  assert.equal(apiHostFor("acme-dev-ed.develop.lightning.force.com"), "acme-dev-ed.develop.my.salesforce.com");
  assert.equal(apiHostFor("acme.my.salesforce-setup.com"), "acme.my.salesforce.com");
  assert.equal(apiHostFor("acme.my.salesforce.com"), "acme.my.salesforce.com");
  assert.equal(apiHostFor("acme--c.vf.force.com"), "acme.my.salesforce.com");
  assert.equal(apiHostFor("acme--uat--c.sandbox.vf.force.com"), "acme--uat.sandbox.my.salesforce.com");
  assert.equal(apiHostFor("example.com"), null);
  assert.equal(isSalesforceHost("evil-salesforce.com.example.org"), false);
  assert.equal(isSalesforceHost("acme.lightning.force.com"), true);
  assert.equal(orgIdOf("00D5g000000abcd!AQ4AQ..."), "00D5g000000abcd");
});

function cookieJar(list) {
  return {
    get: async ({ url, name }) => list.find((c) => c.name === name && new URL(url).hostname === c.domain.replace(/^\./, "")) || null,
    getAll: async ({ name, domain }) => list.filter((c) => c.name === name && c.domain.endsWith(domain))
  };
}

test("finds the session of the org open in the tab", async () => {
  const jar = cookieJar([
    { name: "sid", domain: "acme.lightning.force.com", value: "00DA!light" },
    { name: "sid", domain: "acme.my.salesforce.com", value: "00DA!api" },
    { name: "sid", domain: "other.my.salesforce.com", value: "00DB!other" }
  ]);
  assert.deepEqual(await findSession("https://acme.lightning.force.com/lightning/setup/Home", jar), {
    host: "acme.my.salesforce.com",
    sid: "00DA!api"
  });
  // an unusual page host: matched by org id
  const jar2 = cookieJar([
    { name: "sid", domain: "weird.force.com", value: "00DA!x" },
    { name: "sid", domain: ".acme.my.salesforce.com", value: "00DA!api" }
  ]);
  assert.equal((await findSession("https://weird.force.com/apex/Page", jar2)).host, "acme.my.salesforce.com");
  await assert.rejects(findSession("https://www.google.com/", jar), /Open a Salesforce org/);
  await assert.rejects(findSession("https://nobody.lightning.force.com/", cookieJar([])), /not logged in/);
});

function fakeOrg(overrides = {}) {
  const calls = [];
  const answers = {
    "/services/oauth2/userinfo": { user_id: "005A", name: "Rakshana", email: "r@example.com" },
    "/services/data/": [{ url: "/services/data/v61.0" }, { url: "/services/data/v62.0" }],
    "/services/data/v62.0/limits": {
      DataStorageMB: { Max: 5, Remaining: 1 },
      DailyApiRequests: { Max: 15000, Remaining: 14000 },
      DailyBulkV2QueryJobs: { Max: 10000, Remaining: 10000 },
      HourlyODataCallout: { Max: 0, Remaining: 0 }
    },
    ...overrides
  };
  const queries = {
    Organization: { records: [{ Id: "00DA", Name: "Acme", OrganizationType: "Developer Edition", IsSandbox: false, InstanceName: "IND174" }] },
    ApexClass: {
      records: [
        { Name: "Big", LengthWithoutComments: 1000 },
        { Name: "BigTest", LengthWithoutComments: 900 }
      ],
      done: false,
      nextRecordsUrl: "/services/data/v62.0/query/01g-2000"
    },
    "01g-2000": { records: [{ Name: "Small", LengthWithoutComments: 10 }], done: true },
    ApexTrigger: { records: [{ LengthWithoutComments: 5 }] },
    StaticResource: { records: [{ n: 3, b: 2097152 }] },
    CronTrigger: { records: [], totalSize: 4 },
    UserLicense: {
      records: [
        { Name: "Salesforce", Status: "Active", TotalLicenses: 2, UsedLicenses: 2 },
        { Name: "Chatter Free", Status: "Active", TotalLicenses: 5, UsedLicenses: 0 }
      ]
    },
    PermissionSetLicense: { records: [{ MasterLabel: "Einstein", TotalLicenses: 1, UsedLicenses: 1, ExpirationDate: "2027-01-01" }] },
    ContentDistribution: null
  };
  const fetchFn = async (url, init) => {
    calls.push({ url, auth: init.headers.Authorization });
    const p = new URL(url).pathname + new URL(url).search;
    if (p in answers) return { ok: true, status: 200, json: async () => answers[p] };
    const q = decodeURIComponent(p);
    const key = Object.keys(queries).find((k) => q.includes(`FROM ${k}`) || q.endsWith(k));
    if (key === "ContentDistribution") return { ok: false, status: 403, json: async () => [{ message: "Insufficient privileges" }] };
    if (key) return { ok: true, status: 200, json: async () => ({ done: true, totalSize: 0, ...queries[key] }) };
    return { ok: false, status: 404, json: async () => [{ message: `no ${q}` }] };
  };
  return { fetchFn, calls };
}

test("reads every part of an org, leaving out what the user can't see", async () => {
  const { fetchFn, calls } = fakeOrg();
  const o = await loadOverview(client("acme.my.salesforce.com", "00DA!api", fetchFn), new Date("2026-12-01T05:00:00Z"));
  assert.ok(calls.every((c) => c.auth === "Bearer 00DA!api"));
  assert.ok(calls.every((c) => c.url.startsWith("https://acme.my.salesforce.com/services/")));
  assert.deepEqual(o.user, { id: "005A", name: "Rakshana", email: "r@example.com" });
  assert.deepEqual(o.org, { id: "00DA", name: "Acme", edition: "Developer Edition", sandbox: false, instance: "IND174", host: "acme.my.salesforce.com" });
  assert.deepEqual(
    o.main.map((m) => [m.key, m.used, m.max]),
    [
      ["DataStorageMB", 4, 5],
      ["DailyApiRequests", 1000, 15000]
    ]
  );
  assert.deepEqual(o.more.map((m) => m.label), ["Daily Bulk V2 Query Jobs"]); // a 0 max is left out
  assert.deepEqual(o.code.map((c) => [c.key, c.used]), [
    ["ApexCode", 1015], // test class by name not counted; second page followed
    ["StaticResources", 2097152],
    ["ScheduledJobs", 4]
  ]);
  assert.deepEqual(o.licenses.map((l) => l.label), ["Salesforce", "Chatter Free"]);
  assert.equal(o.permLicenses[0].usedBy, "Ends 2027-01-01");
  assert.deepEqual(o.fileLinks, []);
  assert.match(o.skipped.join(), /Public file links: Insufficient privileges/);
});

test("an ended session says to log in again", async () => {
  const fetchFn = async () => ({ ok: false, status: 401, json: async () => [{ message: "Session expired" }] });
  await assert.rejects(loadOverview(client("acme.my.salesforce.com", "x", fetchFn)), /session has ended/);
});

test("numbers, colours and resets", () => {
  assert.equal(formatAmount(1536, "MB"), "1.5 GB");
  assert.equal(formatAmount(2097152, "bytes"), "2 MB");
  const x = sfLimit({ used: 4, max: 5, unit: "MB" });
  assert.equal(x.pct, 80);
  assert.equal(x.status, "warn");
  assert.equal(sfLimit({ used: 95, max: 100 }).status, "stop");
  assert.equal(topLimits({ main: [{ key: "a", used: 1, max: 10 }, { key: "b", used: 9, max: 10 }] }, 1)[0].key, "b");
  assert.match(resetInfo("DataStorageMB"), /No reset/);
  assert.match(resetInfo("DailyApiRequests", 0, "UTC"), /Rolling 24 hours/);
  assert.equal(new Date(nextMidnight("UTC", Date.parse("2026-12-01T05:00:00Z"))).toISOString(), "2026-12-02T00:00:00.000Z");
  assert.equal(isTestName("FooTests"), true);
  assert.equal(isTestName("Contest"), false);
  assert.equal(readable("HourlyODataCallout"), "Hourly O Data Callout");
});

test("🔔 alerts once a day per limit at the chosen level, never for licenses", () => {
  const o = {
    main: [
      { key: "DataStorageMB", label: "Data storage", used: 4.6, max: 5, unit: "MB" },
      { key: "DailyApiRequests", label: "API requests", used: 100, max: 15000 }
    ],
    code: [{ key: "ApexCode", label: "Apex code size", used: 5500000, max: 6000000, unit: "chars" }],
    licenses: [{ key: "UL:Salesforce", label: "Salesforce", used: 2, max: 2 }]
  };
  const now = Date.parse("2026-12-01T10:00:00");
  let s = orgSettings({ "acme.my.salesforce.com": { on: true, level: 90 } }, "acme.my.salesforce.com");
  const due = dueAlerts(o, s, now);
  assert.deepEqual(due.map((l) => l.key), ["DataStorageMB", "ApexCode"]);
  assert.match(alertText("Acme", due).title, /2 limits are nearly full · Acme/);
  assert.match(alertText("Acme", due.slice(0, 1)).title, /Data storage is at 92% · Acme/);
  s = markSent(s, due, now);
  assert.deepEqual(dueAlerts(o, s, now), []); // not again today
  assert.equal(dueAlerts(o, s, now + 86400000).length, 2); // again tomorrow if still high
  assert.equal(dueAlerts(o, { ...s, level: 95, sent: {} }, now).length, 0);
  assert.equal(orgSettings({}, "x").level, 90);
  assert.equal(orgSettings({}, "x").on, false);
  assert.equal(dayOf(now), "2026-12-01");
});

test("✉ the email: addresses, report and one email per person", async () => {
  assert.deepEqual(parseAddresses("a@x.com, A@x.com; b@y.org  nope"), { ok: ["a@x.com", "b@y.org"], bad: ["nope"] });
  const o = {
    org: { name: "Acme <Prod>", edition: "Enterprise Edition", host: "acme.my.salesforce.com" },
    user: { name: "Rakshana" },
    main: [{ key: "DataStorageMB", label: "Data storage", used: 4, max: 5, unit: "MB" }],
    code: [],
    licenses: [{ key: "UL:Salesforce", label: "Salesforce", used: 2, max: 3 }],
    permLicenses: []
  };
  const m = buildEmail(o, { note: "Please clean up", nowMs: Date.parse("2026-12-01T10:00:00Z") });
  assert.match(m.subject, /^Salesforce limits · Acme <Prod> · /);
  assert.match(m.html, /Acme &lt;Prod&gt;/); // org text is escaped
  assert.match(m.html, /sent by Rakshana/);
  assert.match(m.html, /Please clean up/);
  assert.match(m.html, /Salesforce \(2 \/ 3\)/);
  assert.match(m.html, /made by Rakshana/);
  const inputs = emailInputs(["a@x.com", "b@y.org"], m);
  assert.equal(inputs.length, 2);
  assert.deepEqual(Object.keys(inputs[0]).sort(), ["emailAddresses", "emailBody", "emailSubject", "sendRichBody", "senderType"]);

  const posts = [];
  const fetchFn = async (url, init) => {
    if (url.endsWith("/services/data/")) return { ok: true, status: 200, json: async () => [{ url: "/services/data/v62.0" }] };
    if (init.method === "POST") {
      const body = JSON.parse(init.body);
      posts.push({ url, n: body.inputs.length });
      return { ok: true, status: 200, json: async () => body.inputs.map((x) => (x.emailAddresses === "bad@x.com" ? { isSuccess: false, errors: [{ message: "Invalid" }] } : { isSuccess: true })) };
    }
    return { ok: true, status: 200, json: async () => ({ done: true, totalSize: 1, records: [{ Id: "005A", Name: "Ann", Email: "ann@x.com" }] }) };
  };
  const api = client("acme.my.salesforce.com", "s", fetchFn);
  const many = Array.from({ length: 25 }, (_, i) => `p${i}@x.com`).concat("bad@x.com");
  const r = await sendEmails(api, emailInputs(many, m));
  assert.equal(r.sent, 25);
  assert.deepEqual(r.failed, [{ to: "bad@x.com", error: "Invalid" }]);
  assert.deepEqual(posts.map((p) => [p.url, p.n]), [
    ["https://acme.my.salesforce.com/services/data/v62.0/actions/standard/emailSimple", 20],
    ["https://acme.my.salesforce.com/services/data/v62.0/actions/standard/emailSimple", 6]
  ]);
  assert.deepEqual(await orgUsers(api), [{ id: "005A", name: "Ann", email: "ann@x.com" }]);
});
