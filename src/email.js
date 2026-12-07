/**
 * ✉ The limits report email: built here, sent by the org itself with Salesforce's standard "Send Email" action
 * (emailSimple), as the logged-in user. Each recipient gets their own copy (addresses aren't shown to each other),
 * and each copy counts toward the org's daily single-email limit.
 */
import { sfLimit, topLimits, seats, when } from "./format.js";

const esc = (s) =>
  String(s == null ? "" : s).replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ]
  );
const COLOR = { ok: "#2e844a", warn: "#fe9339", stop: "#ba0517" };

/** "a@x.com, b@y.org; c@z.in" -> valid, de-duplicated addresses (and the ones that aren't valid). */
export function parseAddresses(text) {
  const parts = String(text || "")
    .split(/[\s,;]+/)
    .map((x) => x.trim())
    .filter(Boolean);
  const ok = [];
  const bad = [];
  for (const p of parts) {
    if (/^[^@\s<>]+@[^@\s<>]+\.[^@\s<>]+$/.test(p)) {
      if (!ok.some((x) => x.toLowerCase() === p.toLowerCase())) ok.push(p);
    } else bad.push(p);
  }
  return { ok, bad };
}

function row(l) {
  const x = sfLimit(l);
  return `<tr>
<td style="padding:6px 10px;border-top:1px solid #e5e5e5">${esc(x.label)}</td>
<td style="padding:6px 10px;border-top:1px solid #e5e5e5;text-align:right;white-space:nowrap">${esc(x.usedText)} / ${esc(x.maxText)}</td>
<td style="padding:6px 10px;border-top:1px solid #e5e5e5;text-align:right;font-weight:700;color:${COLOR[x.status]}">${x.pct}%</td>
</tr>`;
}

function table(title, list) {
  if (!list.length) return "";
  return `<h3 style="margin:20px 0 6px;font-size:15px">${esc(title)}</h3>
<table style="border-collapse:collapse;width:100%;max-width:640px;font-size:13px">${list.map(row).join("")}</table>`;
}

/** Subject, HTML and plain text for one org's limits. note: an optional line from the sender. */
export function buildEmail(o, { note = "", nowMs = Date.now() } = {}) {
  const org =
    (o.org && o.org.name) || (o.org && o.org.host) || "Salesforce org";
  const from = (o.user && o.user.name) || "";
  const top = topLimits(o, 5).filter((l) => l.pct > 0);
  const subject = `Salesforce limits · ${org} · ${when(nowMs)}`;
  const licenses = [...(o.licenses || []), ...(o.permLicenses || [])].filter(
    (l) => Number(l.used) > 0
  );
  const html = `<div style="font-family:Segoe UI,Arial,sans-serif;color:#181818">
<div style="background:#0b5cab;color:#fff;padding:14px 18px;border-radius:10px;max-width:640px">
<div style="font-size:18px;font-weight:800">☁️ Salesforce Limits</div>
<div style="font-size:13px;margin-top:4px">${esc([org, o.org && o.org.edition, o.org && o.org.sandbox ? "Sandbox" : "", o.org && o.org.host].filter(Boolean).join(" · "))}</div>
<div style="font-size:12px;margin-top:2px;opacity:.85">As of ${esc(when(nowMs))}${from ? ` · sent by ${esc(from)}` : ""}</div>
</div>
${note ? `<p style="max-width:640px;font-size:14px;white-space:pre-wrap">${esc(note)}</p>` : ""}
${table("Closest to the limit", top)}
${table("Storage & daily limits", o.main || [])}
${table("Apex code, files & jobs", o.code || [])}
${table(
  "Licenses in use",
  licenses.map((l) => ({ ...l, label: `${l.label} (${seats(l)})` }))
)}
<p style="font-size:12px;color:#5c5c5c;margin-top:20px">Sent with the Salesforce Limits browser extension, made by Rakshana.</p>
</div>`;
  const text = [
    `Salesforce limits · ${org} · ${when(nowMs)}`,
    note,
    "",
    ...top.map((l) => `${l.label}: ${l.pct}% (${l.usedText} of ${l.maxText})`),
    "",
    "Sent with the Salesforce Limits browser extension, made by Rakshana."
  ]
    .filter((x) => x != null)
    .join("\n");
  return { subject, html, text };
}

/** The standard action's inputs: one email per recipient. */
export function emailInputs(addresses, mail) {
  return addresses.map((a) => ({
    emailAddresses: a,
    emailSubject: mail.subject,
    emailBody: mail.html,
    sendRichBody: true,
    senderType: "CurrentUser"
  }));
}
