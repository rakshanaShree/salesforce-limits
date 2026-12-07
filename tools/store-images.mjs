/**
 * Store pictures from a made-up "Acme" org (no real org data): three 1280×800 screenshots and the 440×280 promo
 * tile, in store/images/. Renders the real page code with jsdom, then screenshots static HTML with Chrome.
 * Run from this folder: node tools/store-images.mjs   (needs jsdom from the repo root and Chrome or Edge)
 */
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";
import { JSDOM } from "jsdom";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUT = path.join(ROOT, "store", "images");
const WORK = path.join(OUT, "html");
const BROWSERS = [
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
];

const NOW = Date.parse("2026-12-01T10:30:00");
const lim = (key, label, usedBy, unit, used, max) => ({ key, label, usedBy, unit, used, max });
const DEMO = {
  org: { name: "Acme Corporation", edition: "Enterprise Edition", sandbox: false, instance: "AP24", host: "acme.my.salesforce.com" },
  user: { name: "Alex Morgan" },
  main: [
    lim("DataStorageMB", "Data storage", "Records of every object", "MB", 9420, 10240),
    lim("FileStorageMB", "File storage", "Files, attachments and documents", "MB", 61850, 112640),
    lim("DailyApiRequests", "API requests (24 h)", "Integrations, data loaders, CLI and tools like this one", "", 118400, 155000),
    lim("DailyAsyncApexExecutions", "Async Apex (24 h)", "Batch, queueable, future and scheduled Apex", "", 41200, 250000),
    lim("HourlyPublishedPlatformEvents", "Platform events (hour)", "Events published by Apex, flows and APIs", "", 2310, 250000),
    lim("SingleEmail", "Emails (today)", "Emails sent from Apex and the API", "", 212, 5000)
  ],
  more: [
    lim("DailyBulkV2QueryJobs", "Daily Bulk V2 Query Jobs", "", "", 120, 10000),
    lim("HourlyAsyncReportRuns", "Hourly Async Report Runs", "", "", 340, 1200),
    lim("DailyStandardVolumePlatformEvents", "Daily Standard Volume Platform Events", "", "", 9000, 25000)
  ],
  code: [
    lim("ApexCode", "Apex code size", "612 classes and 48 triggers (comments and test classes not counted)", "chars", 4180000, 6000000),
    lim("StaticResources", "Static resources", "84 files (250 MB per org)", "bytes", 98 * 1048576, 250 * 1048576),
    lim("ScheduledJobs", "Scheduled Apex jobs", "Apex classes set to run on a schedule", "", 37, 100)
  ],
  licenses: [
    lim("UL:Salesforce", "Salesforce", "", "", 186, 200),
    lim("UL:Salesforce Platform", "Salesforce Platform", "", "", 40, 75),
    lim("UL:Customer Community Login", "Customer Community Login", "", "", 1200, 5000)
  ],
  permLicenses: [lim("PSL:Sales Cloud Einstein", "Sales Cloud Einstein", "Ends 2027-06-30", "", 50, 50)],
  fileLinks: [
    lim("FileLinks", "Public file links", "212 active now", "", 340, null),
    lim("FileLinkViews", "Opens of all links (all time)", "Every view of every link", "", 18240, null)
  ],
  topLinks: [],
  skipped: [],
  asOf: new Date(NOW).toISOString()
};

async function page(kind, opts = {}) {
  const html = fs.readFileSync(path.join(ROOT, `${kind === "popup" ? "popup" : "page"}.html`), "utf8");
  const dom = new JSDOM(html);
  const { window } = dom;
  globalThis.document = window.document;
  globalThis.Node = window.Node;
  const { renderOverview, orgLine } = await import(pathToFileURL(path.join(ROOT, "src", "render.js")).href);
  const { when } = await import(pathToFileURL(path.join(ROOT, "src", "format.js")).href);
  const $ = (id) => window.document.getElementById(id);
  $("hello").textContent = `Hi, ${DEMO.user.name} 👋`;
  $("hello").hidden = false;
  $("org").textContent = orgLine(DEMO);
  $("asof").textContent = `As of ${when(NOW)}`;
  $("bell").hidden = false;
  $("mail").hidden = false;
  $("open-tab").hidden = kind !== "popup";
  if (opts.bell) {
    $("bell").textContent = "🔔 Alerts at 90%";
    $("bell").classList.add("btn_on");
    $("bell-panel").hidden = false;
    $("level").querySelector('option[value="90"]').setAttribute("selected", "");
  }
  if (opts.mail) {
    $("mail-panel").hidden = false;
    $("to").setAttribute("value", "it-team@acme.example, cfo@acme.example");
    $("note").textContent = "Data storage is at 92% — please archive old cases this week.";
    $("mail-hint").textContent = "Sent by this org as you. Each person is one email: 4,788 of 5,000 left today.";
  }
  $("content").replaceChildren(...renderOverview(DEMO, NOW));
  window.document.querySelectorAll("script").forEach((s) => s.remove());
  // the styles inline, so the file needs nothing else
  const css = fs.readFileSync(path.join(ROOT, "styles.css"), "utf8");
  window.document.querySelector('link[rel="stylesheet"]').outerHTML = `<style>${css}</style>`;
  return dom.serialize();
}

/** A popup (460 px) on a blue backdrop, as a 1280×800 picture, with a caption. */
function framed(inner, caption) {
  return `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:1280px;height:800px;overflow:hidden;font-family:system-ui,"Segoe UI",sans-serif}
body{background:linear-gradient(135deg,#032d60,#0b5cab 60%,#1b96ff);display:flex;align-items:center;gap:56px;padding:0 72px;box-sizing:border-box}
.cap{color:#fff;flex:1}.cap h2{font-size:44px;margin:0 0 16px;font-weight:800}.cap p{font-size:22px;opacity:.9;margin:0;line-height:1.4}
iframe{width:460px;height:720px;border:0;border-radius:14px;box-shadow:0 20px 50px rgba(0,0,0,.35);background:#f3f3f3}
</style><div class="cap">${caption}</div><iframe srcdoc="${inner.replace(/&/g, "&amp;").replace(/"/g, "&quot;")}"></iframe>`;
}

const PROMO = `<!doctype html><meta charset="utf-8"><style>
html,body{margin:0;width:440px;height:280px;overflow:hidden;font-family:system-ui,"Segoe UI",sans-serif}
body{background:linear-gradient(135deg,#032d60,#0b5cab);color:#fff;display:flex;flex-direction:column;justify-content:center;padding:0 32px;box-sizing:border-box}
img{width:64px;height:64px}h1{margin:14px 0 6px;font-size:32px;font-weight:800}p{margin:0;font-size:16px;opacity:.92;line-height:1.35}
</style><img src="../../../icons/icon128.png" alt=""><h1>Salesforce Limits</h1><p>Every limit of the org in your tab.<br>🔔 Alerts · ✉ Email reports · by Rakshana</p>`;

const browser = BROWSERS.find((b) => fs.existsSync(b));
if (!browser) throw new Error("Chrome or Edge not found");
fs.mkdirSync(WORK, { recursive: true });
const shots = [
  ["1-full-page", await page("page"), 1280, 800],
  [
    "2-popup",
    framed(await page("popup", { bell: true }), "<h2>One click, any org</h2><p>Open any Salesforce org, click the icon: storage, API requests, licenses and Apex code, with what's left and when it resets.<br><br>🔔 Get an alert when a limit is nearly full.</p>"),
    1280,
    800
  ],
  [
    "3-email",
    await page("page", { mail: true }),
    1280,
    800
  ],
  ["promo-440x280", PROMO, 440, 280]
];
for (const [name, html, w, h] of shots) {
  const file = path.join(WORK, `${name}.html`);
  fs.writeFileSync(file, html);
  execFileSync(browser, [
    "--headless=new",
    "--disable-gpu",
    "--hide-scrollbars",
    `--window-size=${w},${h}`,
    "--virtual-time-budget=2000",
    `--screenshot=${path.join(OUT, `${name}.png`)}`,
    pathToFileURL(file).href
  ], { stdio: "ignore" });
  console.log(`store/images/${name}.png`);
}
fs.rmSync(WORK, { recursive: true, force: true });
