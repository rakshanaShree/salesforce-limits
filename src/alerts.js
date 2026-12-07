/**
 * 🔔 Limit alerts: for each org whose bell is on, the background worker checks the limits every hour (while you
 * are logged in to that org in this browser) and shows a notification when a limit reaches the chosen level.
 * Each limit alerts once a day per org (again the next day if it is still high). Licenses never alert: a fully
 * assigned license is normal.
 */
import { sfLimit } from "./format.js";

export const DEFAULT_LEVEL = 90;
export const LEVELS = [75, 80, 90, 95];
export const CHECK_MINUTES = 60;

/** Settings live in chrome.storage.local under "alerts": { [host]: { on, level, name, sent: { [key]: day } } }. */
export function orgSettings(all, host) {
  const s = (all && all[host]) || {};
  return {
    on: !!s.on,
    level: LEVELS.includes(s.level) ? s.level : DEFAULT_LEVEL,
    name: s.name || host,
    sent: s.sent || {}
  };
}

/** The local calendar day, yyyy-mm-dd. */
export function dayOf(ms) {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** The limits at or over the level that have not alerted today, most used first. */
export function dueAlerts(o, settings, nowMs = Date.now()) {
  const today = dayOf(nowMs);
  return [...(o.main || []), ...(o.more || []), ...(o.code || [])]
    .filter((l) => Number(l.max) > 0)
    .map(sfLimit)
    .filter((l) => l.pct >= settings.level && settings.sent[l.key] !== today)
    .sort((a, b) => b.pct - a.pct);
}

/** The notification for some due limits. */
export function alertText(orgName, due) {
  const first = due[0];
  return {
    title:
      due.length === 1
        ? `${first.label} is at ${first.pct}% · ${orgName}`
        : `${due.length} limits are nearly full · ${orgName}`,
    message: due
      .slice(0, 4)
      .map((l) => `${l.label}: ${l.pct}% (${l.usedText} of ${l.maxText})`)
      .join("\n")
  };
}

/** Marks limits as alerted today; drops older days so the store stays small. */
export function markSent(settings, due, nowMs = Date.now()) {
  const today = dayOf(nowMs);
  const sent = Object.fromEntries(
    Object.entries(settings.sent).filter(([, d]) => d === today)
  );
  for (const l of due) sent[l.key] = today;
  return { ...settings, sent };
}
