# Salesforce Limits — Chrome / Edge extension

See every limit and license of the Salesforce org in your tab, get an alert before one runs out, and email the report.

[![Chrome Web Store](https://img.shields.io/badge/Chrome%20Web%20Store-Add%20to%20Chrome-4285F4?logo=googlechrome&logoColor=white)](https://chromewebstore.google.com/detail/salesforce-limits/ecgpfdofdeleppbjoobfkfinkcjljhgn)
[![Edge Add-ons](https://img.shields.io/badge/Edge%20Add--ons-Add%20to%20Edge-0078D7?logo=microsoftedge&logoColor=white)](https://microsoftedge.microsoft.com/addons/detail/salesforce-limits/fciekoblloahcapkpjfhakdnjjelmgal)

![The full page: closest limits, storage and daily limits](store/images/1-full-page.png)

On a busy enterprise org, with many integrations, flows, batch jobs and millions of records, one limit can quietly
stop the business: API requests run out and integrations fail, or data storage fills up and records can't be saved.
This extension shows them all in one click, on any org you're logged in to, with nothing installed in the org.

## What it shows

- **Storage:** data and file storage, with what's left.
- **Daily limits:** API requests, async Apex, emails, platform events, Bulk API and more, and when each resets.
- **All other org limits** (60+), sorted by how full they are; "Closest to the limit" at the top.
- **Licenses:** user and permission set licenses in use.
- **Apex code size** against the 6,000,000-character limit, static resources and scheduled Apex jobs.
- **Public file links** (Content Delivery) and the most opened ones.
- 🔔 **Alerts:** turn on the bell for an org; every hour (while you're logged in to it) a browser notification tells you
  when a limit reaches 75 / 80 / 90 / 95 %. Once a day per limit; licenses never alert.
- ✉ **Email:** send the report to any addresses, or pick people from the org, with a note.

Works in production, sandboxes and Developer Edition, from Lightning, Setup and Visualforce pages. Light and dark mode.

## Security and privacy

This is the part your security team will ask about, so here it is in full.

- **No server.** The extension talks only to the Salesforce org open in your tab, from your browser. There is no
  backend, no analytics and no tracking. You can check this in the code: every request is built in
  [`src/api.js`](src/api.js) as `https://<your org's my.salesforce.com host>/services/...`.
- **Your existing login.** Like [Salesforce Inspector](https://github.com/tprouvot/Salesforce-Inspector-reloaded), it
  reads the org's session cookie (`sid`), which your browser already holds once you're logged in, and calls the
  org's REST API with it ([`src/session.js`](src/session.js)). So it can see what the logged-in user can see; what
  that user can't read (for example without "View Setup and Configuration") is left out with a note.
- **Read-only, except Email.** It reads `/limits`, `/services/oauth2/userinfo` (your name) and runs read-only SOQL on
  Organization, UserLicense, PermissionSetLicense, ApexClass, ApexTrigger, StaticResource, CronTrigger,
  ContentDistribution and (only when you open the email picker) active Users. The one thing that changes anything is
  pressing **Send** in ✉ Email: your org then sends the report as you with Salesforce's standard `emailSimple`
  action, one email per person, counted in the org's daily single-email limit.
- **API usage:** about 12 API requests per refresh, counted in the org's daily API requests.
- **Stored:** only in your browser (`chrome.storage.local`): for each org where you turn on 🔔 alerts, its address,
  name, your alert level and the days it last alerted. Remove the extension to delete it.
- **Permissions** ([`manifest.json`](manifest.json)):

  | Permission | Why |
  | --- | --- |
  | `cookies` + Salesforce hosts (`*.salesforce.com`, `*.force.com`, `*.salesforce-setup.com`, `*.cloudforce.com`) | Read the org's session cookie and call that org's API. No other sites. |
  | `storage` | Remember the 🔔 alert setting per org. |
  | `alarms`, `notifications` | The hourly alert check and its notification. |

- **Content Security Policy:** `script-src 'self'`, so no remote code is loaded.
- Full privacy policy: [store/PRIVACY.md](store/PRIVACY.md). To report a security problem, see
  [SECURITY.md](SECURITY.md).

### For IT teams

To allow it in a managed browser, add it to the extension allowlist (Google Admin console, Microsoft Intune or Group
Policy `ExtensionInstallAllowlist`) by its ID:

- Chrome: `ecgpfdofdeleppbjoobfkfinkcjljhgn`
- Edge: `fciekoblloahcapkpjfhakdnjjelmgal`

Chrome's Enhanced Safe Browsing may show "Proceed with caution" for extensions from developers who are new to the
Chrome Web Store; Google lifts it once a developer has followed its policies for a few months. It isn't a finding
about the extension.

## Install from source

1. Download or clone this repository.
2. Chrome: open `chrome://extensions`; Edge: open `edge://extensions`.
3. Turn on **Developer mode**, choose **Load unpacked** and pick this folder.
4. Pin the icon, open any org and click it.

After changing the code, press the ↻ reload button on the extension's card.

## Develop

Needs Node.js 18 or later; there are no dependencies to install.

- `npm test` — session lookup, every query, numbers and resets, alerts and email, with stand-ins for Chrome and fetch.
- `npm run zip` — `dist/salesforce-limits-<version>.zip`, the package uploaded to the stores (raise `version` in
  `manifest.json` first).
- `npm run icons` — redraws `icons/`. `node tools/store-images.mjs` renders the store screenshots from a made-up
  "Acme" org (needs Chrome or Edge, and `jsdom`).
- Code: [`src/session.js`](src/session.js) (which org, its session), [`src/api.js`](src/api.js) (REST calls),
  [`src/format.js`](src/format.js) (numbers, resets in your time zone), [`src/render.js`](src/render.js) (the page),
  [`src/alerts.js`](src/alerts.js) and [`src/background.js`](src/background.js) (hourly alerts),
  [`src/email.js`](src/email.js) (the report email), [`src/app.js`](src/app.js) (popup and page start).

Issues and pull requests are welcome.

## License

[MIT](LICENSE) © 2026 Rakshana. Not affiliated with or endorsed by Salesforce. Salesforce is a trademark of
Salesforce, Inc.
