/**
 * Reads every limit of one org over the REST API, with the session found in session.js. The same numbers as the
 * Salesforce Limits site (SalesforceLimits.cls), but for any org: org limits, licenses, Apex code size, static
 * resources, scheduled jobs and public file links. Each part is read on its own: a part the user can't see (no
 * "View Setup", no access to file links…) is left out with a note, and the rest still shows.
 */

export const APEX_CODE_LIMIT = 6000000;
export const SCHEDULED_JOB_LIMIT = 100;
export const STATIC_RESOURCE_LIMIT = 250 * 1048576;

/** Org limits shown first, in this order: key -> [label, what uses it, unit]. Every other limit goes in "more". */
export const MAIN = {
  DataStorageMB: ["Data storage", "Records of every object", "MB"],
  FileStorageMB: ["File storage", "Files, attachments and documents", "MB"],
  DailyApiRequests: [
    "API requests (24 h)",
    "Integrations, data loaders, CLI and tools like this one",
    ""
  ],
  DailyAsyncApexExecutions: [
    "Async Apex (24 h)",
    "Batch, queueable, future and scheduled Apex",
    ""
  ],
  HourlyPublishedPlatformEvents: [
    "Platform events (hour)",
    "Events published by Apex, flows and APIs",
    ""
  ],
  SingleEmail: ["Emails (today)", "Emails sent from Apex and the API", ""],
  DailyWorkflowEmails: [
    "Workflow emails (24 h)",
    "Flow and email alert emails",
    ""
  ],
  DailyBulkApiBatches: ["Bulk API batches (24 h)", "Data loads", ""],
  ContentDistViewLimit: [
    "File link views (24 h)",
    "Opens of public file links (Content Delivery)",
    ""
  ],
  ContentDistBandwidthLimitMB: [
    "File link bandwidth (24 h)",
    "Data downloaded through public file links",
    "MB"
  ],
  ContentPublicationLimit: [
    "File publishing (24 h)",
    "Files and new versions uploaded",
    ""
  ],
  PermissionSets: ["Permission sets", "Custom permission sets in the org", ""],
  MassEmail: ["Mass emails (today)", "List emails", ""]
};

/** "DailyBulkV2QueryJobs" -> "Daily Bulk V2 Query Jobs". */
export function readable(key) {
  return String(key)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2");
}

/** Test classes don't count toward the Apex limit; we can only tell them by name (…Test, …Tests, Test…). */
export function isTestName(name) {
  return /(Test|Tests)$|^Test/.test(String(name || ""));
}

function item(key, label, usedBy, unit, used, max) {
  return {
    key,
    label,
    usedBy: usedBy || "",
    unit: unit || "",
    used: Number(used) || 0,
    max: max == null ? null : Number(max)
  };
}

/** A REST client for one org. fetchFn: window.fetch (or a stand-in in tests). */
export function client(host, sid, fetchFn = fetch) {
  let version;
  async function get(path) {
    const res = await fetchFn(`https://${host}${path}`, {
      headers: { Authorization: `Bearer ${sid}`, Accept: "application/json" },
      credentials: "omit"
    });
    if (res.status === 401)
      throw Object.assign(
        new Error(
          "Your Salesforce session has ended. Reload the Salesforce tab (log in again), then click the icon."
        ),
        { status: 401 }
      );
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        Array.isArray(body) && body[0] && body[0].message
          ? body[0].message
          : `HTTP ${res.status}`;
      throw Object.assign(new Error(msg), { status: res.status });
    }
    return body;
  }
  async function post(path, payload) {
    const res = await fetchFn(`https://${host}${path}`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${sid}`,
        Accept: "application/json",
        "Content-Type": "application/json"
      },
      credentials: "omit",
      body: JSON.stringify(payload)
    });
    if (res.status === 401)
      throw Object.assign(
        new Error(
          "Your Salesforce session has ended. Reload the Salesforce tab (log in again), then click the icon."
        ),
        { status: 401 }
      );
    const body = await res.json().catch(() => null);
    if (!res.ok) {
      const msg =
        Array.isArray(body) && body[0] && body[0].message
          ? body[0].message
          : `HTTP ${res.status}`;
      throw Object.assign(new Error(msg), { status: res.status });
    }
    return body;
  }
  async function base() {
    if (!version) {
      const list = await get("/services/data/");
      version =
        list && list.length
          ? list[list.length - 1].url
          : "/services/data/v62.0";
    }
    return version;
  }
  /** Every row of a query (follows nextRecordsUrl). */
  async function query(soql) {
    let r = await get(`${await base()}/query?q=${encodeURIComponent(soql)}`);
    const rows = [...(r.records || [])];
    while (!r.done && r.nextRecordsUrl) {
      // eslint-disable-next-line no-await-in-loop
      r = await get(r.nextRecordsUrl);
      rows.push(...(r.records || []));
    }
    return { rows, total: r.totalSize };
  }
  return { get, post, base, query, host };
}

/** The whole page for one org. api: client(). now: for tests. */
export async function loadOverview(api, now = new Date()) {
  const o = {
    org: null,
    user: null,
    main: [],
    more: [],
    code: [],
    licenses: [],
    permLicenses: [],
    fileLinks: [],
    topLinks: [],
    skipped: [],
    asOf: now.toISOString()
  };
  const part = async (name, fn) => {
    try {
      await fn();
    } catch (e) {
      if (e && e.status === 401) throw e;
      o.skipped.push(`${name}: ${(e && e.message) || e}`);
    }
  };

  // org limits first: without them there is no page
  const limits = await api.get(`${await api.base()}/limits`);
  const rest = { ...limits };
  for (const [key, [label, usedBy, unit]] of Object.entries(MAIN)) {
    const l = rest[key];
    delete rest[key];
    if (l && Number(l.Max) > 0)
      o.main.push(item(key, label, usedBy, unit, l.Max - l.Remaining, l.Max));
  }
  for (const key of Object.keys(rest).sort()) {
    const l = rest[key];
    if (l && Number(l.Max) > 0)
      o.more.push(
        item(
          key,
          readable(key),
          "",
          /MB$/.test(key) ? "MB" : "",
          l.Max - l.Remaining,
          l.Max
        )
      );
  }

  await Promise.all([
    part("Org", async () => {
      const { rows } = await api.query(
        "SELECT Id, Name, OrganizationType, IsSandbox, InstanceName FROM Organization"
      );
      const r = rows[0] || {};
      o.org = {
        id: r.Id,
        name: r.Name,
        edition: r.OrganizationType,
        sandbox: !!r.IsSandbox,
        instance: r.InstanceName,
        host: api.host
      };
    }),
    part("You", async () => {
      const u = await api.get("/services/oauth2/userinfo");
      o.user = { id: u.user_id, name: u.name, email: u.email };
    }),
    part("Apex code", async () => {
      const [cls, trg] = await Promise.all([
        api.query(
          "SELECT Name, LengthWithoutComments FROM ApexClass WHERE NamespacePrefix = null"
        ),
        api.query(
          "SELECT LengthWithoutComments FROM ApexTrigger WHERE NamespacePrefix = null"
        )
      ]);
      let total = 0;
      let tests = 0;
      for (const c of cls.rows) {
        if (isTestName(c.Name)) tests++;
        else total += Number(c.LengthWithoutComments) || 0;
      }
      for (const t of trg.rows) total += Number(t.LengthWithoutComments) || 0;
      o.code.unshift(
        item(
          "ApexCode",
          "Apex code size",
          `${cls.rows.length} classes and ${trg.rows.length} triggers (comments and ${tests} test classes, found by name, not counted)`,
          "chars",
          total,
          APEX_CODE_LIMIT
        )
      );
    }),
    part("Static resources", async () => {
      const { rows } = await api.query(
        "SELECT COUNT(Id) n, SUM(BodyLength) b FROM StaticResource WHERE NamespacePrefix = null"
      );
      const r = rows[0] || {};
      o.code.push(
        item(
          "StaticResources",
          "Static resources",
          `${r.n || 0} files (250 MB per org)`,
          "bytes",
          r.b || 0,
          STATIC_RESOURCE_LIMIT
        )
      );
    }),
    part("Scheduled jobs", async () => {
      const { total } = await api.query(
        "SELECT Id FROM CronTrigger WHERE CronJobDetail.JobType = '7' AND State NOT IN ('COMPLETE', 'DELETED', 'ERROR')"
      );
      o.code.push(
        item(
          "ScheduledJobs",
          "Scheduled Apex jobs",
          "Apex classes set to run on a schedule",
          "",
          total,
          SCHEDULED_JOB_LIMIT
        )
      );
    }),
    part("Licenses", async () => {
      const [ul, psl] = await Promise.all([
        api.query(
          "SELECT Name, Status, TotalLicenses, UsedLicenses FROM UserLicense WHERE TotalLicenses > 0 ORDER BY Name"
        ),
        api.query(
          "SELECT MasterLabel, TotalLicenses, UsedLicenses, ExpirationDate FROM PermissionSetLicense WHERE TotalLicenses > 0 ORDER BY MasterLabel"
        )
      ]);
      const usedFirst = (xs) => [
        ...xs.filter((x) => x.used > 0),
        ...xs.filter((x) => !(x.used > 0))
      ];
      o.licenses = usedFirst(
        ul.rows.map((l) =>
          item(
            `UL:${l.Name}`,
            l.Name,
            l.Status === "Active" ? "" : l.Status,
            "",
            l.UsedLicenses,
            l.TotalLicenses
          )
        )
      );
      o.permLicenses = usedFirst(
        psl.rows.map((l) =>
          item(
            `PSL:${l.MasterLabel}`,
            l.MasterLabel,
            l.ExpirationDate ? `Ends ${l.ExpirationDate}` : "",
            "",
            l.UsedLicenses,
            l.TotalLicenses
          )
        )
      );
    }),
    part("Public file links", async () => {
      const [agg, active, top] = await Promise.all([
        api.query(
          "SELECT COUNT(Id) n, SUM(ViewCount) v FROM ContentDistribution"
        ),
        api.query(
          `SELECT Id FROM ContentDistribution WHERE PreferencesExpires = false OR ExpiryDate > ${now.toISOString().replace(/\.\d+Z$/, "Z")} LIMIT 2000`
        ),
        api.query(
          "SELECT Name, ViewCount, LastViewDate, ExpiryDate, PreferencesExpires FROM ContentDistribution ORDER BY ViewCount DESC NULLS LAST, CreatedDate DESC LIMIT 10"
        )
      ]);
      const a = agg.rows[0] || {};
      o.fileLinks = [
        item(
          "FileLinks",
          "Public file links",
          `${active.total} active now`,
          "",
          a.n || 0,
          null
        ),
        item(
          "FileLinkViews",
          "Opens of all links (all time)",
          "Every view of every link",
          "",
          a.v || 0,
          null
        )
      ];
      o.topLinks = top.rows.map((d) => ({
        name: d.Name,
        views: Number(d.ViewCount) || 0,
        lastViewed: d.LastViewDate || null,
        expires: d.PreferencesExpires ? d.ExpiryDate : null
      }));
    })
  ]);
  // the same order every time: code size, static resources, scheduled jobs
  const order = ["ApexCode", "StaticResources", "ScheduledJobs"];
  o.code.sort((x, y) => order.indexOf(x.key) - order.indexOf(y.key));
  return o;
}

/** Active people in the org with an email address, for the ✉ picker. */
export async function orgUsers(api) {
  const { rows } = await api.query(
    "SELECT Id, Name, Email FROM User WHERE IsActive = true AND UserType = 'Standard' AND Email != null ORDER BY Name LIMIT 500"
  );
  return rows.map((u) => ({ id: u.Id, name: u.Name, email: u.Email }));
}

/**
 * Sends the emails with the standard "Send Email" action (20 per call). Returns { sent, failed: [{to, error}] }.
 * inputs: emailInputs() from email.js.
 */
export async function sendEmails(api, inputs) {
  let sent = 0;
  const failed = [];
  for (let i = 0; i < inputs.length; i += 20) {
    const chunk = inputs.slice(i, i + 20);
    // eslint-disable-next-line no-await-in-loop
    const out = await api.post(
      `${await api.base()}/actions/standard/emailSimple`,
      { inputs: chunk }
    );
    (out || []).forEach((r, k) => {
      if (r && r.isSuccess) sent++;
      else
        failed.push({
          to: chunk[k].emailAddresses,
          error:
            ((r && r.errors) || []).map((e) => e.message).join("; ") ||
            "not sent"
        });
    });
  }
  return { sent, failed };
}
