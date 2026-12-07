/**
 * Numbers, % used, bar colours and "when it resets" (from the site's c/limitsFormat), shown in the viewer's own
 * time zone instead of India time, since the extension can be used anywhere.
 */
const num = new Intl.NumberFormat();
const PACIFIC = "America/Los_Angeles";

/** Minutes a time zone is ahead of UTC at a moment. */
function tzOffsetMin(tz, ms) {
  const p = {};
  for (const x of new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric"
  }).formatToParts(new Date(ms)))
    p[x.type] = x.value;
  const asUtc = Date.UTC(
    Number(p.year),
    Number(p.month) - 1,
    Number(p.day),
    Number(p.hour) % 24,
    Number(p.minute)
  );
  return Math.round((asUtc - Math.floor(ms / 60000) * 60000) / 60000);
}

/** The next midnight in a time zone (tomorrow, or the 1st of next month with month = true), as a moment. */
export function nextMidnight(tz, nowMs, month = false) {
  const off = tzOffsetMin(tz, nowMs);
  const local = new Date(nowMs + off * 60000);
  const y = local.getUTCFullYear();
  const m = local.getUTCMonth();
  const d = local.getUTCDate();
  const target = month ? Date.UTC(y, m + 1, 1) : Date.UTC(y, m, d + 1);
  const guess = target - off * 60000;
  return target - tzOffsetMin(tz, guess) * 60000;
}

/** "Tue, 17 Nov, 5:30 am" in the viewer's time zone (tz only for tests). */
export function when(ms, tz) {
  return new Intl.DateTimeFormat(undefined, {
    timeZone: tz,
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit"
  }).format(new Date(ms));
}

/** When a limit is back to 0, or how it frees up when it is not on a clock. "" when not known. */
export function resetInfo(kind, nowMs = Date.now(), tz) {
  const k = String(kind || "");
  if (k === "DataStorageMB" || k === "FileStorageMB")
    return "No reset: space comes back only when records or files are deleted.";
  if (k === "code")
    return "No reset: frees up only when code or jobs are removed.";
  if (k === "SingleEmail" || k === "DailyWorkflowEmails" || k === "MassEmail")
    return `Resets to 0 at midnight GMT: ${when(nextMidnight("UTC", nowMs), tz)}.`;
  if (k === "pacificDay")
    return `Resets to 0 at midnight US Pacific time: ${when(nextMidnight(PACIFIC, nowMs), tz)}.`;
  if (k.startsWith("Hourly"))
    return `Counts the last hour only: back to 0 by ${when(nowMs + 3600000, tz)} if nothing more is used.`;
  if (k.startsWith("Daily"))
    return `Rolling 24 hours: each use drops off 24 h later. Back to 0 by ${when(nowMs + 86400000, tz)} if nothing more is used.`;
  return "";
}

/** The short form for the "all other limits" list. */
export function resetShort(kind) {
  const k = String(kind || "");
  if (k.startsWith("Hourly")) return "last hour";
  if (k.startsWith("Daily")) return "rolling 24 h";
  if (/StorageMB$/.test(k)) return "no reset";
  return "";
}

/** 1536 MB -> "1.5 GB", bytes -> MB, other numbers grouped the viewer's way. */
export function formatAmount(n, unit) {
  if (unit === "MB")
    return n >= 1024
      ? `${(n / 1024).toFixed(n % 1024 ? 1 : 0)} GB`
      : `${num.format(n)} MB`;
  if (unit === "bytes")
    return `${(n / 1048576).toFixed(n >= 1048576 ? 0 : 2)} MB`;
  if (unit === "ms") return `${(n / 1000).toFixed(n >= 1000 ? 1 : 2)} s`;
  if (unit === "chars") return `${num.format(n)} chars`;
  return num.format(n);
}

/** One limit for the page: numbers, % used and the colour (ok < 75% ≤ warn < 90% ≤ stop). */
export function sfLimit(l) {
  const max = Number(l.max) || 0;
  const used = Number(l.used) || 0;
  const pct = max > 0 ? Math.min(100, Math.round((used / max) * 100)) : 0;
  const status = pct >= 90 ? "stop" : pct >= 75 ? "warn" : "ok";
  return {
    ...l,
    pct,
    status,
    usedText: formatAmount(used, l.unit),
    maxText: formatAmount(max, l.unit),
    leftText: `${formatAmount(Math.max(0, max - used), l.unit)} left`,
    pctText: `${pct}% used`,
    barWidth: `${Math.max(pct, used > 0 ? 1 : 0)}%`
  };
}

/** The n limits closest to their cap, across org limits, code and licenses in use. */
export function topLimits(o, n = 3) {
  if (!o) return [];
  return [
    ...(o.main || []),
    ...(o.more || []),
    ...(o.code || []),
    ...(o.licenses || []).filter((l) => Number(l.used) > 0),
    ...(o.permLicenses || []).filter((l) => Number(l.used) > 0)
  ]
    .filter((l) => Number(l.max) > 0)
    .map(sfLimit)
    .sort((a, b) => b.pct - a.pct)
    .slice(0, n);
}

export function seats(l) {
  return `${num.format(Number(l.used) || 0)} / ${num.format(Number(l.max) || 0)}`;
}
export const fmt = (n) => num.format(Number(n) || 0);
