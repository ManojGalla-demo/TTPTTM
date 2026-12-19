# TTPTTM

A mobile-first shared-expense ledger for trips, team lunches, households, events, and one-to-one expenses. Built with vanilla JavaScript, CSS, and a dependency-free Node.js server. No third-party trackers or paid APIs.

## Run the app

Requires **Node.js 22 or later**.

```sh
npm test
npm start
```

Open **http://localhost:3000** in your browser. On a phone, use an HTTPS deployment and choose **Add to home screen / Install app** in the browser menu. The first launch contains clearly labeled sample groups; remove them under Settings to start fresh.

## Features

- Create trip, meal, household, event, direct and other groups; budgets, members, archive/restore groups and switch member perspective.
- Record, edit, duplicate and delete expenses and refunds. Single or multiple payers; pick exactly who participates.
- Six split methods: equal; precise custom amounts; percentages; weighted shares; extra adjustments plus equal remainder; item-by-item allocation with proportional taxes, tips, or discounts.
- Currency-specific minor units and deterministic rounding. Choose from 34 currencies, use one base currency per group, and enter historical exchange rates manually for foreign-currency expenses.
- Category, date, payment method, notes and compressed receipt images. Weekly, monthly and yearly recurring-expense reminders generate reviewable entries; they never silently post a new bill.
- Net member balances, suggested settlement transfers, manual payment records (UPI, cash, bank transfer and others), edit/delete payment history, and copy a settlement summary. **Records payments; does not transfer money.**
- Personal dashboard, spending by category, date-range reports, group and transaction search, CSV exports, JSON backups and import.
- Offline access via service worker and browser local storage. Shared group links via the optional server, background revision-based synchronization, and explicit conflict recovery that preserves pending local changes as a separate group.

## Share a group across devices

Run the Node server on a host accessible to all group members. Use HTTPS (e.g., a TLS reverse proxy). Open a group and select **Share**, then send the generated invite link to trusted members. Invitees choose their member perspective, and can edit the same group. Offline edits sync when online; simultaneous edits require conflict resolution rather than silently overwriting records.

### Deployment

- Set `PORT` (default `3000`), `HOST` (default `0.0.0.0`) and `DATA_DIR` (default `./data`). Mount a persistent data volume and back it up.
- Docker: `docker build -t ttpttm .` then `docker run --rm -p 3000:3000 -v ttpttm-data:/app/data ttpttm`.
- Static hosting of the `public/` directory supports local-only use with HTTPS; it cannot sync shared groups without the server.
- The server uses a single process, JSON files, atomic writes, and optimistic version checks. Keep the shared group files on a private volume. Do not commit data files or receipts to Git.
- Use an HTTPS reverse proxy, suitable rate limits, access restrictions, request-size limits and backups if exposing the app outside a trusted network. Share links are unguessable 256-bit bearer capabilities, not authenticated user accounts; anyone with a link can read and edit that group. Link revocation and account/role-based permissions are not yet implemented. No payment processing, receipt OCR, automatically fetched FX rates, push notifications, or cloud account service is included. Do not deploy the self-hosted server as a public multi-tenant production service without additional security hardening.
- Group sharing has a 5 MB payload limit. Browser storage limits also apply; export backups before clearing browser data. No shared server data is included in the repo.

## Calculation rules

All monetary values are integers in the relevant currency's smallest unit. Weighted and percentage allocations distribute residual minor units by largest remainder, using a stable member-ID tie break. Exact splits and payer amounts must sum to the bill. Refunds reverse both payer and participant postings. Foreign-currency expense totals are converted once with the entered rate, then allocated by the source currency shares, so both sides remain balanced. Itemized split fees/discounts relative to the bill total are allocated proportionally by item shares. Different group currencies are never added together on the dashboard or reports. Settlement suggestions net balances; any actual payment may be recorded (including partial payments or overpayments). All changes recompute balances from the ledger.

## Project layout

```
public/       Offline-capable responsive UI, manifest, service worker
ledger.js    (in public/) Currency, split, balance and validation engine
server.mjs   Static server and versioned shared-group API
test/        Calculation and API/concurrency tests
android/     Android shell with bundled web assets and instrumentation test
```

Run `npm run check` to check JavaScript syntax and `npm test` for the automated tests. No npm install is needed.

## Android app (v1.1.1)

TTPTTM includes an Android 8.0+ APK project (`com.ttpttm.app`) that embeds the same local ledger using Android WebView's secure asset origin. A reasonably current Android System WebView is required. The app does not need a server or network connection to record and split expenses. Android’s document picker handles receipts and JSON import, and its document saver exports JSON backups and CSV files. Device-local data is not automatically backed up; export before removing the app.

To download a test build, open **Actions → Verify and build TTPTTM Android → latest successful Android job → TTPTTM-Android-debug**. Unzip the artifact, then install `TTPTTM-debug.apk` on your test handset. It is debug-signed, not a Play Store release. CI runners can generate different debug keys; if an update cannot install over an earlier debug build, export your backup before uninstalling.

To build locally, install JDK 17, Gradle 8.9, Android platform 35 and build tools 35.0.0, then run `gradle -p android :app:assembleDebug`. The CI also verifies APK signatures, checks all ledger tests, compiles the Android smoke test, and on main-branch pushes runs it using an API 35 emulator.

To share groups in the Android app, deploy the included Node server via HTTPS, enter its origin under **Settings → Sharing server**, test the connection, and save it. Paste invite links for that exact server. The app will never switch servers automatically from an invite; remove local shared groups after exporting a backup before changing servers. No hosting is preconfigured and no group data leaves the device until you explicitly use the sharing feature. Cross-origin API access is restricted to the bundled Android asset origin, but this is not user authentication.
