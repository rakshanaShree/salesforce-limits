/** Hourly limit check for the orgs with the 🔔 on, and what a click on a notification opens. */
import { findSession } from "./session.js";
import { client, loadOverview } from "./api.js";
import {
  orgSettings,
  dueAlerts,
  alertText,
  markSent,
  CHECK_MINUTES
} from "./alerts.js";

const ALARM = "check-limits";

function ensureAlarm() {
  chrome.alarms.get(ALARM, (a) => {
    if (!a)
      chrome.alarms.create(ALARM, {
        periodInMinutes: CHECK_MINUTES,
        delayInMinutes: 1
      });
  });
}
chrome.runtime.onInstalled.addListener(ensureAlarm);
chrome.runtime.onStartup.addListener(ensureAlarm);

export async function checkAll() {
  const { alerts = {} } = await chrome.storage.local.get("alerts");
  for (const host of Object.keys(alerts)) {
    const s = orgSettings(alerts, host);
    if (!s.on) continue;
    try {
      // eslint-disable-next-line no-await-in-loop
      const session = await findSession(`https://${host}/`, chrome.cookies);
      // eslint-disable-next-line no-await-in-loop
      const o = await loadOverview(client(session.host, session.sid));
      const due = dueAlerts(o, s);
      if (!due.length) continue;
      const name = (o.org && o.org.name) || s.name;
      const { title, message } = alertText(name, due);
      chrome.notifications.create(`limits|${host}|${Date.now()}`, {
        type: "basic",
        iconUrl: chrome.runtime.getURL("icons/icon128.png"),
        title,
        message,
        priority: 2
      });
      alerts[host] = { ...alerts[host], ...markSent(s, due), name };
    } catch {
      // logged out of that org, or offline: try again at the next check
    }
  }
  await chrome.storage.local.set({ alerts });
}

chrome.alarms.onAlarm.addListener((a) => {
  if (a.name === ALARM) checkAll();
});
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg && msg.type === "bell-changed") {
    ensureAlarm();
    checkAll().then(() => reply({ ok: true }));
    return true;
  }
  return false;
});
chrome.notifications.onClicked.addListener((id) => {
  const host = id.split("|")[1];
  if (host)
    chrome.tabs.create({
      url: chrome.runtime.getURL(`page.html?host=${encodeURIComponent(host)}`)
    });
  chrome.notifications.clear(id);
});
