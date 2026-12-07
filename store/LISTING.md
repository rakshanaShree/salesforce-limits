# Store listing (copy into the Chrome Web Store / Edge Add-ons forms)

**Name:** Salesforce Limits

**Summary (up to 132 characters):**
See every limit and license of the Salesforce org in your tab, get an alert when one is nearly full, and email the report.

**Category:** Developer Tools (Chrome) · Developer tools (Edge)

**Language:** English

**Description:**

Salesforce Limits shows, in one click, how much of every limit the Salesforce org in your current tab has used —
the way Salesforce Inspector works: open any org, click the icon, done. Nothing to install in the org.

What you see:
• Storage: data and file storage, with what's left
• Daily limits: API requests, async Apex, emails, platform events, bulk API, file links… and when each resets
• All 60+ other org limits, sorted by how full they are
• User licenses and permission set licenses in use
• Apex code size against the 6,000,000-character limit, static resources and scheduled Apex jobs
• Public file links (Content Delivery) and the most opened ones
• "Closest to the limit" at the top, in green / orange / red

Extras:
🔔 Alerts — turn on the bell for an org and get a browser notification when a limit reaches 75 / 80 / 90 / 95 %.
✉ Email — send the limits report to any email address or to people in the org, with an optional note.
Works in production, sandboxes, Developer Edition, Lightning, Setup and Visualforce pages. Light and dark mode.

Privacy: no server, no tracking. The extension uses your existing Salesforce login only to call that org's own API
from your browser.

Made with ❤️ by Rakshana.

Salesforce is a trademark of Salesforce, Inc. This extension is an independent tool and is not made, endorsed or
supported by Salesforce.

## Permission justifications (the store asks for each)

- **cookies:** reads the Salesforce session cookie of the org in the current tab, only for Salesforce domains, to
  call that org's REST API from the browser (as Salesforce Inspector does). Not sent anywhere else.
- **host permissions (\*.salesforce.com, \*.force.com, \*.salesforce-setup.com, \*.cloudforce.com):** the org's API
  lives on these domains.
- **storage:** remembers which orgs have alerts on and the alert level.
- **alarms:** checks the limits of orgs with alerts on, once an hour.
- **notifications:** shows the alert when a limit is nearly full.

**Privacy policy URL:** https://gist.github.com/rakshanaShree/62edc9a36112d67199a0565a1c281537
(update it with `gh gist edit 62edc9a36112d67199a0565a1c281537 store/PRIVACY.md` after changing PRIVACY.md)

**Single purpose:** show a Salesforce org's limits and alert or report on them.

**Data usage (Chrome "Privacy practices" tab):** handles "Authentication information" (the session cookie) and
"Personally identifiable information" (the user's name, and org users' names/emails for the email picker) — used
only for the extension's purpose, not sold, not transferred, not used for credit or advertising.

## Images to upload (ready in store/images/, made from a made-up demo org)

- Store icon 128×128: `icons/icon128.png`
- Screenshots 1280×800: `store/images/1-full-page.png`, `2-popup.png`, `3-email.png`
- Small promo tile 440×280: `store/images/promo-440x280.png`
- Rebuild them after UI changes: `node tools/store-images.mjs`
