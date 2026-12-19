<div align="center">

<img src="web/icon-512.png" width="96" alt="ExpenseHub logo">

# ExpenseHub

### Personal finance, organized.

A calm, device-first expense tracker with no-account guest access, independent workspaces, budgets and goals.

[![Live website](https://img.shields.io/badge/Live%20Website-ExpenseHub-7653A5?style=for-the-badge)](https://expensehub.noteshub.tech/)
[![Version](https://img.shields.io/badge/Source-v3.8.0-7653A5?style=for-the-badge)](package.json)
[![Cloudflare](https://img.shields.io/badge/Cloudflare-Workers-F38020?style=for-the-badge&logo=cloudflare)](https://workers.cloudflare.com)
[![D1](https://img.shields.io/badge/Database-D1-F38020?style=for-the-badge)](https://developers.cloudflare.com/d1/)
[![Better Auth](https://img.shields.io/badge/Auth-Better%20Auth-242424?style=for-the-badge)](https://better-auth.com)
[![IndexedDB](https://img.shields.io/badge/Storage-Device%20first-4c9c81?style=for-the-badge)](#storage-and-privacy)
[![Tests](https://img.shields.io/badge/Tests-72%20passed-4c9c81?style=for-the-badge)](tests)

**[Open ExpenseHub](https://expensehub.noteshub.tech/) · [Privacy](https://expensehub.noteshub.tech/privacy) · [Terms](https://expensehub.noteshub.tech/terms) · [Release checklist](docs/release-checklist.md)**

</div>

---

## What is ExpenseHub?

ExpenseHub is an independently developed personal finance tracker built for everyday income and expenses, especially Indian rupee (INR) transactions and methods such as UPI, cash and cards. It combines a mixed pastel interface, responsive navigation, light/dark modes and practical financial tools. It does not connect to banks, process payments or move money.

**Release status:** v3.8.0 introduces local smart import, spending calendar, weekly recaps, shared bills and a redesigned responsive dashboard. v3.7.1 fixes password-reset callback routing, verification retries and retry countdowns, with sanitized email-provider diagnostics. v3.7.0 adds a starting balance setup and money pots, custom expense headings, wallet filters and spending reports, interactive charts, and an in-app installation control. The device-first design and v3.6 authentication, rate limits and privacy protections remain intact. Pull and deploy v3.8.0, then follow the [production checklist](docs/release-checklist.md). Source changes do not update production automatically.

## Features

| Track | Plan | Stay in control |
| --- | --- | --- |
| Income and expenses | Monthly category budgets | Device-first storage |
| Multiple wallets and transfers | Savings goals | Optional manual cloud synchronization |
| Payment-method breakdown | Recurring schedules | JSON backup and restore |
| Six-month cash flow | Monthly spending insights | CSV import/export |
| Search and category filters | Income remaining | Clear device/cloud records separately |
| CSV with wallets and notes | Optional write limits per account | Encrypted backups, delete account |

- Create, edit, delete, filter and export records in Indian rupees.
- Set up a starting balance from Overview or choose **Wallets → Split balance**. Enter an unrecorded total once, name each virtual money pot, and any unallocated remainder is retained as its own wallet. If the funds are already recorded, select the existing wallet; allocation then uses internal transfers instead of creating new money. Pot spending changes only the selected wallet; the combined balance reflects all recorded funds, not just monthly income.
- Select **Other** and enter a custom heading, or choose **New custom category**. Custom expense categories are reusable within the current workspace in entries, budgets, reports and CSV. JSON backups preserve all wallet openings, transfers and custom categories; CSV is transaction-only.
- Tap, hover or keyboard-focus a monthly chart bar or spending category to see exact amounts and percentages.
- Use **Install app** in the workspace bar; when the browser does not provide an install prompt, platform-specific manual instructions appear. Signed-in and guest workspaces remain separate.
- Track wallet opening balances and transfers without counting transfers as expenses or income.
- Record due recurring schedules **when you pay or receive them**; they do not automatically charge or send notifications.
- Create savings goals with manual progress updates.
- Import ExpenseHub-format CSV records, with confirmation. Imports may contain duplicates.
- Use secure account sign-in with Google or email/password, email verification and password recovery.
- Start without an account in guest mode. Install the guest web app on supported browsers; after successful online caching, it can reopen offline. Signed-in startup still requires online account verification.
- Quick-add today’s expenses directly from the dashboard with recent defaults, category and UPI/cash shortcuts, and keyboard entry. See allowance remaining when all recorded monthly income is marked Allowance.
- Create, rename, switch and remove up to 12 extra local workspaces, each with its own records, budgets, wallets, transfers, goals and schedules.
- Export plain or password-encrypted JSON backups (PBKDF2-SHA-256, 600,000 iterations, AES-256-GCM, in-browser; a lost password cannot be recovered) and transaction CSV including wallet and note. CSV import maps wallets by name and creates missing ones after confirmation.
- Delete your account in Settings (password re-entry for email accounts, a session under 10 minutes old for Google), and optionally erase this browser's records on sign-out.
- Export workspace transaction CSV or JSON, and print or save monthly reports as PDFs using the browser print dialog.
- Use the public welcome page, terms and privacy notices. No advertising or third-party analytics tags run inside the application.

## Reviews and feedback

After deploying v3.4, visit [Reviews](https://expensehub.noteshub.tech/reviews) to prepare a 1–5 star rating and feedback email without signing in. No draft is submitted automatically. Publishing permission is optional and off by default; the operator publishes only genuine reviews with explicit consent. The initial review list is empty. See [review moderation](docs/reviews.md).

## Typography and responsive layout

DM Sans is served from local WOFF font assets (regular and bold), including the rupee sign; guest mode includes both fonts in its versioned offline shell. No Google Fonts requests are needed. The bundled font is licensed under the [SIL Open Font License](web/fonts/OFL.txt). Mobile landing navigation uses a compact native menu, and the illustrative income and expense cards stay side by side. Test the actual deployed UI at 320, 360, 390, 430 and tablet widths.

## Public tools and SEO

Seven public resources require no sign-in. The budget, savings and subscription calculators run entirely in the browser and do not save or submit inputs.

| Resource | Path on launch domain |
| --- | --- |
| Expense tracker for India | `/expense-tracker-india` |
| Monthly budget planner | `/monthly-budget-planner` |
| Personal finance tracker | `/personal-finance-tracker` |
| UPI expense tracker | `/upi-expense-tracker` |
| Savings goal calculator | `/savings-goal-calculator` |
| Subscription tracker | `/subscription-tracker` |
| Student expense tracker | `/student-expense-tracker` |

Public HTML includes per-page titles, descriptions, sharing metadata, canonical links, internal navigation, and a dynamic ten-URL sitemap. The private dashboard and account APIs are excluded. See the [custom domain and Search Console guide](docs/custom-domain-seo.md). Indexing and rankings are not guaranteed.

## Storage and privacy

### Smart tracking in v3.8.0

- **Scan / import:** English PNG/JPEG/WebP screenshots up to 10 MB, pasted payment text, and supported text-based PDFs up to 20 MB / 50 pages. Review editable candidate rows and select a wallet; possible duplicates start unchecked. Ambiguous statement rows are skipped. Locked/scanned PDFs and automatic SMS or bank access are not supported.
- **Calendar & weekly recap:** daily spending and scheduled due dates, plus a rolling seven-day summary with category totals and average spending.
- **Shared bills:** track receivable/payable shares, equal or manually specified amounts, and settlement. Actual payments must be recorded separately; there is no shared online ledger or money movement.
- **Upcoming schedules:** in-app due/overdue list, not background push alerts or automatic transactions.
- **Design:** self-hosted Manrope headings and DM Sans labels; contrasting lavender, blue, coral and deep purple; responsive cards and accessible, reduced-motion-aware animations.
- **Deployment:** local reader engines are pinned npm dependencies and built into the Cloudflare static assets binding `READERS`. No additional secret, API key, AI service, database migration or paid service is required by this feature. The first file scan needs an internet connection to download reader assets; subsequent offline file recognition is not guaranteed. Standard guest entry works offline after setup. Static reader asset and Worker request usage still depend on plan limits. Before upgrading, export a backup and close all old guest tabs/PWA windows to activate the latest schema and cache.

**Your financial records are stored on your device by default.** The browser uses IndexedDB and separates records by guest mode, verified account and workspace. Guest mode does not require sign-in and makes no account API requests. Guest and account records are not automatically merged. A person who can access the same browser can open guest workspaces. Additional workspaces stay local; back up each separately. Sign-in, session and password information still reside in Cloudflare D1. Existing cloud records are downloaded once when an account first opens v3.1 on a device, and are not deleted or overwritten automatically.

Cloud sync is **off by default**, manual, and available only in the main signed-in workspace, not guest or additional workspaces. In Settings, enable it and select Sync now to upload local changes or retrieve cloud changes. Revision checks reject conflicting updates, including changes from other tabs. When both copies changed, export a backup and explicitly choose which copy to retain. Disable sync to stop using it, or separately clear the active cloud financial copy. Clearing local records does not erase cloud copies or records on other devices.

Device storage is origin-specific and not application-encrypted. Browsers can remove stored data; private windows, switching domains, clearing site data or losing your device can make a local copy inaccessible. Back up regularly. Sign-out leaves records stored on the device unless you use “Sign out & erase device records” or enable “Erase on every sign-out” (unsynced records are lost); a privileged device user may inspect browser storage. Cloud data is not end-to-end encrypted. Use Settings → Delete account to delete the account and live cloud records; the app also attempts to erase this account’s local records on the current device. Other devices and provider backups are not erased automatically.

## Technology stack

| Area | Technology |
| --- | --- |
| Frontend | HTML, CSS, JavaScript |
| Runtime | Cloudflare Workers |
| On-device financial record storage | IndexedDB |
| Authentication / optional cloud storage | Cloudflare D1 |
| Authentication | Better Auth, Google OAuth |
| Email verification / recovery | Resend |
| Backend validation | Shared record validator, parameterized queries and revisions |
| Build and deployment | Node.js, Wrangler |
| Testing | Node.js test runner, SQLite fixtures, fake-indexeddb |
| Public pages | Static HTML, sitemap and robots.txt |

## How it works

```mermaid
flowchart TD
    A[Browser / installed web app] --> B[Cloudflare Worker]
    B --> C[Better Auth and Google or password sign-in]
    C --> D[D1 authentication tables]
    A --> E[IndexedDB device records]
    E --> F[Explicit opt-in manual cloud sync]
    F --> B
    B --> G[D1 account-scoped financial copy]
    E --> H[JSON backup or CSV export]
```

The Worker validates session identity and controls database access; the browser does not choose a cloud record owner. The same financial-record validator runs on device saves and cloud writes. Device versions and cloud revisions guard against silent stale writes.

---

## Getting started

### 1. Clone and install

Install Node.js 24 LTS.

```bash
git clone https://github.com/nikkipandey-8599/ExpenseHub.git
cd ExpenseHub
npm ci
npm test
npm run check:bundle
```

### 2. Configure Cloudflare D1 (new installation only)

```bash
npx wrangler login
npx wrangler whoami
npx wrangler d1 create expensehub-db
```

Set the returned database UUID in `wrangler.toml`. Keep the binding named `DB`. Choose a unique Worker and database name for independent installations. Never overwrite unrelated Workers or reset an existing database.

```bash
npm run db:remote
npm run deploy
```

For an **existing ExpenseHub deployment**, keep the configured database UUID and existing Worker secrets; v3.8.0 requires no new migrations beyond 0002 and 0003 from v3.6.0. Export a JSON backup before deploying the upgrade.

### 3. Authentication and email

Set up an external Google OAuth web client in [Google Auth Platform](https://console.cloud.google.com/auth/overview). Configure the exact deployed HTTPS origin and callback: `https://your-worker-host/api/auth/callback/google`. Add your Google test account; review test vs production audience requirements before public launch.

Create a dedicated sending-only [Resend](https://resend.com) API key and verify your sender domain. Restricted test senders cannot email arbitrary users.

| Worker secret | Purpose |
| --- | --- |
| `PUBLIC_ORIGIN` | Exact HTTPS app origin, no path |
| `BETTER_AUTH_SECRET` | Random authentication signing secret |
| `GOOGLE_CLIENT_ID` | OAuth web client ID |
| `GOOGLE_CLIENT_SECRET` | OAuth web client secret |
| `RESEND_API_KEY` | Resend sending-only API key |
| `EMAIL_FROM` | Sender on verified domain |
| `SUPPORT_EMAIL` | Actual monitored email displayed on legal notices |
| `TURNSTILE_SECRET_KEY` | Cloudflare Turnstile secret; sign-up, password-reset and verification-email requests fail closed (503) without it |
| `TURNSTILE_SITE_KEY` | Public Turnstile site key (may be a Worker variable); the sign-in page cannot complete those actions without it |

**Turnstile setup:** Cloudflare dashboard → Turnstile → Add widget, hostname = your production hostname (use the published dummy keys only on loopback for local tests), mode Managed. Put the secret in `TURNSTILE_SECRET_KEY` with `wrangler secret put` and the site key in `TURNSTILE_SITE_KEY`. The server requires the verified hostname to match `PUBLIC_ORIGIN` and the action to be `auth` in production. Published dummy keys are rejected on public hosts. Optional tuning variables: `WRITE_MIN_INTERVAL_MS` (default 2000) and `DAILY_WRITE_LIMIT` (default 300 cloud saves per account per UTC day).

Set each using `npx wrangler secret put SECRET_NAME` and enter the value when requested. Generate and set a new auth secret without displaying it:

```bash
node -e "process.stdout.write(require('crypto').randomBytes(32).toString('hex'))" | npx wrangler secret put BETTER_AUTH_SECRET
```

Keep the existing secret when upgrading a deployed instance. Never commit passwords, secret values, OAuth credentials or financial exports to GitHub.

```bash
npx wrangler secret list
npm run deploy
```

Incomplete authentication configuration results in a deliberate setup error rather than exposing the private dashboard.

### 4. Local development

Copy `.dev.vars.example` to `.dev.vars`; configure local credentials and `PUBLIC_ORIGIN=http://localhost:8787`. Add a local Google callback if needed. Never use production D1 for development.

```bash
npm run db:local
npm run dev
```

### 5. Production upgrade (existing installation)

```bash
git pull origin main
npm ci
npm run db:remote   # applies migrations 0002 and 0003 BEFORE deploying code
npm test
npm run check:bundle
npm run deploy
```

If you modified `wrangler.toml` locally, keep your database UUID when pulling. Review the [production checklist](docs/release-checklist.md) before promoting the site.

### 6. Custom domain and analytics

The chosen target is `expensehub.noteshub.tech`. Follow the [step-by-step launch guide](docs/custom-domain-seo.md) for Cloudflare, Google OAuth and Search Console. Add a custom domain in the Worker Domains section in Cloudflare; verify it is on a zone you control. Before changing `PUBLIC_ORIGIN`, export local records: IndexedDB does not follow to a different origin. Update Google authorized origins/callback, host, canonical URLs and search tools. Sign in on the new host and restore the backup. Existing account cloud copies are available after authenticated access to the same D1 database. Do not delete the old domain before backing up.

Use Cloudflare's built-in Worker and D1 metrics for operational monitoring. The app intentionally contains no third-party analytics SDK on the financial origin. If using Google Analytics, keep its tracking script on a separate public marketing origin, configure consent and disable collection of personal/financial data. An analytics property or Search Console entry alone does not install tracking. The public `/welcome` page, dynamic `/sitemap.xml` and `/robots.txt` are available in v3.3.

---

## Repository structure

```text
ExpenseHub/
├── web/                 # Dashboard, welcome, legal, styles, device storage
├── shared/              # Shared record validation and public resource content
├── worker/              # Request handling, authentication, account API
├── migrations/          # D1 account and authentication schemas
├── scripts/             # Worker build
├── tests/               # Frontend, security, features, authentication and SEO
├── docs/                # Production checklist, guest and domain/SEO instructions
├── wrangler.toml        # Worker & D1 binding
└── package.json
```

## Security and limitations

Release verification (18 December 2026): **109 automated tests passed**, including the imported patch and independent regression checks. Review the release checklist for required live tests. This is a source-level verification, not a security/compliance certification. Encrypted backups and self-service account deletion are implemented. Device records remain unencrypted by the application; cloud data is not end-to-end encrypted. A real-browser smoke test could not run in the build environment because the Chromium executable was unavailable. Follow the release checklist and [guest release checks](docs/guest-release.md) on the actual deployed app.

- Cloudflare Turnstile validated server-side (fail-closed) on sign-up, password reset and verification resend; per-user cloud write throttle computed inside the existing compare-and-swap statement (no extra D1 query on success); account deletion with re-authentication and session revocation; password-encrypted backups.
- Server-side session verification, origin validation, parameterized queries, per-account cloud records and revision checks.
- Password hashing, email verification, secure session cookies, logout and rate limiting.
- Shared device/cloud payload validation, CSV formula neutralization and escaped transaction content.
- Local persistence tests run against simulated IndexedDB. The automated checks are not an independent penetration test; production Google OAuth/Resend delivery, browser/device behavior, cookie isolation, and billing must be verified.
- Browser storage and exports are not guaranteed permanent or encrypted; no bank synchronization, background cloud merge, automatic bill payment, or offline signed-in startup is included. The guest offline shell must first cache successfully in a compatible browser. It never caches authenticated HTML or API data.
- Read the Privacy Policy and Terms; review and confirm their operator information and policies before accepting public users.

## Contributing

Report bugs and suggest improvements through [GitHub Issues](https://github.com/nikkipandey-8599/ExpenseHub/issues). Never include real financial records or credentials in an issue. Please discuss major changes before submitting a pull request.

## Built by

**Nikki Pandey** · [GitHub](https://github.com/nikkipandey-8599)

Also building [NotesHub](https://noteshub.tech) and [ExamBrain](https://exambrain.me).

Copyright © 2026 Nikki Pandey / ExpenseHub. Third-party packages retain their own licenses. No open-source license has yet been specified for the original ExpenseHub code; public visibility does not grant reuse rights.

---

<div align="center">

**Small steps add up.**

[![GitHub stars](https://img.shields.io/github/stars/nikkipandey-8599/ExpenseHub?style=social)](https://github.com/nikkipandey-8599/ExpenseHub)

</div>

### Password reset troubleshooting

Wait for the reset countdown and verify Turnstile before retrying. The server limits password-reset requests to three per minute per client IP. Check Resend Emails and the verified sending domain, and confirm `EMAIL_FROM` uses that domain. If needed, run `npx wrangler tail` while testing once; the Worker logs the provider HTTP status without logging email addresses, reset links or API keys. A generic reset response intentionally does not confirm whether an account exists or whether a message was delivered.
