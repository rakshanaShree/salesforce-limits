/**
 * The popup (click the toolbar icon on a Salesforce tab) and the full-tab page (page.html?host=…) share this.
 * The popup finds the org from the active tab; the page gets the org's host in its address.
 */
import { findSession } from "./session.js";
import { client, loadOverview, orgUsers, sendEmails } from "./api.js";
import { renderOverview, orgLine, h } from "./render.js";
import { when, fmt } from "./format.js";
import { orgSettings } from "./alerts.js";
import { buildEmail, emailInputs, parseAddresses } from "./email.js";

const isPopup = document.body.classList.contains("popup");
const $ = (id) => document.getElementById(id);
let session;
let overview;
let users = null; // org users, read when the ✉ picker is first opened
const picked = new Map(); // email -> name

async function currentSession() {
  const host = new URLSearchParams(location.search).get("host");
  if (host) return findSession(`https://${host}/`, chrome.cookies);
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  return findSession((tab && tab.url) || "", chrome.cookies);
}

function show(nodes) {
  $("content").replaceChildren(...nodes);
}

async function load() {
  const btn = $("refresh");
  btn.disabled = true;
  btn.textContent = "Refreshing…";
  $("error").hidden = true;
  try {
    session = session || (await currentSession());
    if (!$("content").firstChild)
      show([h("p", { class: "loading" }, "Loading the limits…")]);
    overview = await loadOverview(client(session.host, session.sid));
    const o = overview;
    const name = o.user && o.user.name;
    $("hello").textContent = name ? `Hi, ${name} 👋` : "";
    $("hello").hidden = !name;
    $("org").textContent = orgLine(o) || session.host;
    $("asof").textContent = `As of ${when(Date.parse(o.asOf))}`;
    document.title = `Salesforce Limits · ${(o.org && o.org.name) || session.host}`;
    $("open-tab").hidden = !isPopup;
    $("bell").hidden = false;
    $("mail").hidden = false;
    await showBell();
    mailHint();
    show(renderOverview(o));
    if (!isPopup && location.hash === "#mail" && $("mail-panel").hidden)
      openMail(true);
  } catch (e) {
    session = e && e.status === 401 ? undefined : session;
    $("error").textContent = (e && e.message) || String(e);
    $("error").hidden = false;
    if (!$("content").querySelector(".grid")) show([]);
  } finally {
    btn.disabled = false;
    btn.textContent = "↻ Refresh";
  }
}

// ---------- 🔔 alerts ----------
async function bellSettings() {
  const { alerts = {} } = await chrome.storage.local.get("alerts");
  return { alerts, s: orgSettings(alerts, session.host) };
}
async function showBell() {
  const { s } = await bellSettings();
  $("bell").textContent = s.on ? `🔔 Alerts at ${s.level}%` : "🔕 Alerts off";
  $("bell").setAttribute("aria-pressed", String(s.on));
  $("bell").classList.toggle("btn_on", s.on);
  $("level").value = String(s.level);
  $("bell-panel").hidden = !s.on;
}
async function saveBell(change) {
  const { alerts } = await bellSettings();
  alerts[session.host] = {
    ...(alerts[session.host] || {}),
    ...change,
    name: (overview && overview.org && overview.org.name) || session.host
  };
  await chrome.storage.local.set({ alerts });
  await showBell();
  chrome.runtime.sendMessage({ type: "bell-changed" }).catch(() => {});
}
$("bell").addEventListener("click", async () => {
  const { s } = await bellSettings();
  saveBell({ on: !s.on, level: s.level });
});
$("level").addEventListener("change", () =>
  saveBell({ level: Number($("level").value), sent: {} })
);

// ---------- ✉ email ----------
function mailHint() {
  const l =
    overview && (overview.main || []).find((x) => x.key === "SingleEmail");
  $("mail-hint").textContent = l
    ? `Sent by this org as you. Each person is one email: ${fmt(Math.max(0, l.max - l.used))} of ${fmt(l.max)} left today.`
    : "Sent by this org as you; each person is one email of the org's daily limit.";
}
function recipients() {
  const { ok, bad } = parseAddresses($("to").value);
  const all = [...ok];
  for (const e of picked.keys())
    if (!all.some((x) => x.toLowerCase() === e.toLowerCase())) all.push(e);
  return { all, bad };
}
function renderUsers() {
  const q = $("user-search").value.trim().toLowerCase();
  const list = (users || [])
    .filter(
      (u) =>
        !q ||
        u.name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q)
    )
    .slice(0, 100);
  $("users").replaceChildren(
    ...list.map((u) => {
      const box = h("input", { type: "checkbox", "data-email": u.email });
      box.checked = picked.has(u.email);
      box.addEventListener("change", () => {
        if (box.checked) picked.set(u.email, u.name);
        else picked.delete(u.email);
        $("pick-summary").textContent = picked.size
          ? `People in this org: ${picked.size} picked`
          : "Or pick people in this org";
      });
      return h(
        "li",
        {},
        h(
          "label",
          { class: "user" },
          box,
          h("span", { class: "user-name" }, u.name),
          h("span", { class: "user-mail" }, u.email)
        )
      );
    })
  );
  if (users && !list.length)
    $("users").replaceChildren(h("li", { class: "hint" }, "No one found."));
}
function openMail(open) {
  $("mail-panel").hidden = !open;
  $("mail").setAttribute("aria-expanded", String(open));
  if (open) $("to").focus();
}
$("mail").addEventListener("click", () => {
  // a popup closes as soon as you click outside it (e.g. to copy an address), losing what was typed:
  // the email form opens in its own tab, which stays
  if (isPopup) {
    if (session)
      chrome.tabs.create({
        url: chrome.runtime.getURL(
          `page.html?host=${encodeURIComponent(session.host)}#mail`
        )
      });
    return;
  }
  openMail($("mail-panel").hidden);
});
document.querySelector(".pick").addEventListener("toggle", async (e) => {
  if (!e.target.open || users) return;
  $("users").replaceChildren(h("li", { class: "hint" }, "Loading people…"));
  try {
    users = await orgUsers(client(session.host, session.sid));
    renderUsers();
  } catch (err) {
    users = [];
    $("users").replaceChildren(
      h(
        "li",
        { class: "hint" },
        `Couldn't read the people in this org: ${err.message}`
      )
    );
  }
});
$("user-search").addEventListener("input", renderUsers);
$("send").addEventListener("click", async () => {
  const { all, bad } = recipients();
  const out = $("mail-result");
  out.className = "mail-result";
  if (bad.length) {
    out.textContent = `Not an email address: ${bad.join(", ")}`;
    out.classList.add("mail-result_bad");
    return;
  }
  if (!all.length) {
    out.textContent = "Add an email address or pick someone first.";
    out.classList.add("mail-result_bad");
    return;
  }
  $("send").disabled = true;
  out.textContent = `Sending to ${all.length}…`;
  try {
    const mail = buildEmail(overview, { note: $("note").value.trim() });
    const r = await sendEmails(
      client(session.host, session.sid),
      emailInputs(all, mail)
    );
    if (r.failed.length) {
      out.textContent = `Sent ${r.sent} of ${all.length}. Not sent: ${r.failed.map((f) => `${f.to} (${f.error})`).join(", ")}`;
      out.classList.add("mail-result_bad");
    } else {
      out.textContent = `✓ Salesforce has sent it to ${r.sent} ${r.sent === 1 ? "person" : "people"}. Not in the inbox in a few minutes? Look in Spam / Junk.`;
      out.classList.add("mail-result_ok");
      $("to").value = "";
      picked.clear();
      renderUsers();
      $("pick-summary").textContent = "Or pick people in this org";
    }
  } catch (e) {
    out.textContent = `Not sent: ${e.message}`;
    out.classList.add("mail-result_bad");
  } finally {
    $("send").disabled = false;
  }
});

$("refresh").addEventListener("click", load);
$("open-tab").addEventListener("click", () => {
  if (session)
    chrome.tabs.create({
      url: chrome.runtime.getURL(
        `page.html?host=${encodeURIComponent(session.host)}`
      )
    });
});
load();
