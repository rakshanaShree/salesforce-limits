/**
 * Which org is open in a tab, and its session, the way Salesforce Inspector finds it: the browser already holds a
 * "sid" cookie for the org's My Domain (…my.salesforce.com). That session id works as a Bearer token for the REST
 * API, so nothing has to be installed in the org and nothing leaves the browser.
 */

/** Salesforce pages we know how to map to an API host. */
export function isSalesforceHost(hostname) {
  return /(\.|^)(salesforce\.com|force\.com|salesforce-setup\.com|cloudforce\.com)$/i.test(
    String(hostname || "")
  );
}

/**
 * The My Domain API host for a page's host, or null when it can't be told from the name:
 *   acme.lightning.force.com              -> acme.my.salesforce.com
 *   acme--uat.sandbox.lightning.force.com -> acme--uat.sandbox.my.salesforce.com
 *   acme.my.salesforce-setup.com          -> acme.my.salesforce.com
 *   acme--c.vf.force.com, acme--uat--c.sandbox.vf.force.com (Visualforce) -> the org's my.salesforce.com
 */
export function apiHostFor(hostname) {
  const h = String(hostname || "").toLowerCase();
  if (h.endsWith(".my.salesforce.com")) return h;
  if (h.endsWith(".lightning.force.com"))
    return h.replace(/\.lightning\.force\.com$/, ".my.salesforce.com");
  if (h.endsWith(".my.salesforce-setup.com"))
    return h.replace(/\.my\.salesforce-setup\.com$/, ".my.salesforce.com");
  const vf = h.match(
    /^(.+)--[a-z0-9_]+\.((?:sandbox|develop|scratch|patch|trailblaze|demo)\.)?vf\.force\.com$/
  );
  if (vf) return `${vf[1]}.${vf[2] || ""}my.salesforce.com`;
  return null;
}

/** The org id a session id starts with ("00D…!…"). */
export function orgIdOf(sid) {
  const s = String(sid || "");
  const i = s.indexOf("!");
  return i > 0 ? s.slice(0, i) : null;
}

/**
 * The org's API host and session for a page URL. cookies: the chrome.cookies API (or a stand-in in tests).
 * Throws an Error with a plain message when there is no org or no login.
 */
export async function findSession(pageUrl, cookies) {
  let url;
  try {
    url = new URL(pageUrl);
  } catch {
    throw new Error("Open a Salesforce org in this tab, then click the icon.");
  }
  if (url.protocol !== "https:" || !isSalesforceHost(url.hostname))
    throw new Error("Open a Salesforce org in this tab, then click the icon.");

  // 1. the My Domain host the page belongs to
  const guess = apiHostFor(url.hostname);
  if (guess) {
    const c = await cookies.get({ url: `https://${guess}/`, name: "sid" });
    if (c && c.value) return { host: guess, sid: c.value };
  }
  // 2. any salesforce.com session of the same org (older instance hosts, unusual domains)
  const here = await cookies.get({ url: url.origin + "/", name: "sid" });
  const orgId = orgIdOf(here && here.value);
  if (orgId) {
    const all = await cookies.getAll({ name: "sid", domain: "salesforce.com" });
    const hit = (all || [])
      .filter((c) => c.secure !== false && orgIdOf(c.value) === orgId)
      .map((c) => ({ host: c.domain.replace(/^\./, ""), sid: c.value }))
      .sort(
        (a, b) =>
          Number(b.host.endsWith(".my.salesforce.com")) -
          Number(a.host.endsWith(".my.salesforce.com"))
      )[0];
    if (hit) return hit;
    if (url.hostname.endsWith(".salesforce.com"))
      return { host: url.hostname, sid: here.value };
  }
  throw new Error(
    "You're not logged in to this org in this browser. Log in, then click the icon again."
  );
}
