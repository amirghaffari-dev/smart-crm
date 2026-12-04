# Smart CRM

A personal full-stack portfolio project that shows how an online store can decide who needs a follow-up, why, and what to do next.

[Try the live demo](https://smart-crm-daybreak-staging.pages.dev/) · Stable source release: v1.0.2

> The hosted demo is a separate browser-only preview with fictional data. This repository is the frozen, API-backed v1.0.2 release. Neither is a live store integration.

## Screenshots

![Desktop customer overview](docs/desktop.png)

<img src="docs/mobile.png" width="360" alt="Mobile customer overview">

## What you can try

- Review the dashboard and open a prioritized follow-up case.
- Inspect why it entered the queue, permitted contact channels, and the suggested next action.
- Log a manual follow-up and record replies, returns, purchases, or manual closure.
- Adjust checkout, cart, and category-specific repurchase rules. Rules check timing and channel-specific consent and prevent duplicate open cases.
- Switch between English (LTR) and Persian (RTL); review customer activity and follow-up reports.

## Architecture

- **UI:** React, TypeScript, Vite, and CSS.
- **API:** Node.js built-in HTTP server.
- **Database:** SQLite via node:sqlite.
- **Testing:** Node.js test runner and Chrome browser checks.
- **Hosted preview:** Cloudflare Pages, using a separate static build with tab-local session storage.

## Run v1.0.2 locally

Use Node.js 24 and npm.

```sh
npm ci
npm run build
npm run demo
```

Open http://127.0.0.1:4175. The demo creates its own SQLite database from synthetic fixtures on first run. Run the automated tests with `npm test`.

The local API is intended for a loopback-only portfolio demo, not for exposing to the public internet. No production data, credentials, or pre-existing databases are included.