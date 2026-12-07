# Salesforce Limits — Privacy policy

_Last updated: 8 December 2026 · Extension by Rakshana_

**In short: the extension has no server. Your data stays in your browser and in your own Salesforce org.**

## What the extension reads

- **Your Salesforce session cookie** for the org open in your tab (the same cookie your browser already uses for
  that org). It is used only to call **that org's own Salesforce API** from your browser, to read its limits,
  licenses, Apex code size, static resources, scheduled jobs, public file link counts, your name, and, when you
  open the email picker, the names and email addresses of active users in that org.
- The cookie and the data are never sent to anyone other than that Salesforce org, never sold, and never used for
  advertising or tracking.

## What it stores

- In your browser only (`chrome.storage.local`): for each org where you turn on 🔔 alerts, its address, its name,
  your alert level and the days it last alerted. Remove the extension to delete it.
- Nothing else is stored. There are no analytics.

## Emails

- When you press **Send** in ✉ Email, your Salesforce org sends the limits report, as you, to the addresses you
  chose, with Salesforce's standard "Send Email" action. The extension itself sends no email and keeps no copy.

## Notifications

- With 🔔 on, the extension checks that org's limits about once an hour while you are logged in to it, and shows a
  browser notification when one reaches your level.

## Contact

Questions: open an issue at https://github.com/rakshanaShree/salesforce-limits/issues. To report a security problem privately, use that repository's Security tab (Report a vulnerability).

The full source code is public: https://github.com/rakshanaShree/salesforce-limits
