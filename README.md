# ExpenseHub 3.0 — Cloudflare Workers + D1

Personal finance tracker by Nikki Pandey. Independent self-hosted edition; it does not depend on ChatGPT Sites authentication or storage. The app uses vanilla HTML/CSS/JS, Cloudflare Workers + D1, Better Auth, Google OAuth, and Resend for password verification/reset emails.

## Features
- Income/expenses, monthly/category budgets, categories, notes, payment methods and reports
- Multiple wallets with opening balances; transfers are neither income nor expenses
- Savings goals with manual progress updates
- Recurring weekly/monthly/yearly records: record due schedules manually (not automatic payments or reminders)
- ExpenseHub-format CSV import/export; JSON backup/restore; duplicate imports may add duplicate records
- Responsive mixed pastel dashboard, original logo, light/dark theme and accessible controls
- Privacy policy and terms, with configured support address
- Google and email/password authentication, required email verification, password reset, session sign-out; per-user records

## Deploy to your Cloudflare account

### 1. Prepare the project
Install Node.js 24 LTS and open this extracted folder in VS Code. Run:
```powershell
npm ci
npm test
npm run check:bundle
npx wrangler login
npx wrangler whoami
```
Wrangler opens its official browser authentication. Select the intended Cloudflare account. Never share account tokens, passwords or OAuth secrets. This package uses the Worker name `expensehub-nikki` by default; check your dashboard and change this name in `wrangler.toml` if you already have a Worker with that name. Choose a new Worker and D1 database rather than replacing unrelated services.

### 2. Create and migrate the D1 database
```powershell
npx wrangler d1 create expensehub-db
```
Use a unique name if it already exists. In `wrangler.toml`, replace the placeholder database UUID with the new one; update `database_name` if you chose another name. Keep the binding `DB`.
```powershell
npm run db:remote
npm run deploy
```
The first deploy returns the actual HTTPS workers.dev URL. If prompted, configure your workers.dev subdomain in Cloudflare and confirm the correct account. The server deliberately returns 503 until auth configuration is complete. No financial data is accessible during setup.

### 3. Configure Google OAuth and verification emails
1. Go to Google Cloud Console, select/create a project, configure Google Auth Platform branding, audience and consent screen. For testing, add your own Google address as a test user. Create a **Web application** OAuth client.
2. Add your exact deployed HTTPS origin as an authorized JavaScript origin and add this authorized redirect URI: `https://YOUR-ACTUAL-WORKER-HOST/api/auth/callback/google`. For eventual public use, configure Google's production consent settings and satisfy any verification requirements; this may require a custom verified domain.
3. Use Resend to verify a domain you control and create a sending API key. Configure an email sender on that verified domain, e.g. `ExpenseHub <auth@your-domain>`. You can use a custom subdomain of a domain you control; follow Resend's DNS verification. A genuine monitored support email is needed for privacy/data requests. Resend's restricted test sender cannot send arbitrary users' verification emails.
4. Generate your authentication secret locally:
```powershell
node -e "console.log(require('crypto').randomBytes(32).toString('hex'))"
```
Do not use a placeholder secret, send any secrets to chat or commit them to Git. Store values by running each command and entering its value at Wrangler's interactive prompt:
```powershell
npx wrangler secret put PUBLIC_ORIGIN
npx wrangler secret put BETTER_AUTH_SECRET
npx wrangler secret put GOOGLE_CLIENT_ID
npx wrangler secret put GOOGLE_CLIENT_SECRET
npx wrangler secret put RESEND_API_KEY
npx wrangler secret put EMAIL_FROM
npx wrangler secret put SUPPORT_EMAIL
```
`PUBLIC_ORIGIN` is the exact HTTPS origin (no path), e.g. your own workers.dev URL. `EMAIL_FROM` is the verified sender; `SUPPORT_EMAIL` is your actual monitored address. Use the same origin in Google OAuth. To switch to a custom domain later, update it in Cloudflare, this secret and Google OAuth settings. Do not expose preview URLs as alternate origins.
```powershell
npm run deploy
```

### 4. Post-deploy checks
- Confirm unregistered visitors see login and GET /api/account returns 401.
- Test email signup, email receipt, verification, sign-in, password reset and sign-out. Verify delivery and sender domain.
- Test Continue with Google using a test account. Google sign-in redirects through the registered callback; cross-provider email account linking is deliberately disabled.
- Create two test accounts; confirm they cannot view or modify one another's transactions, wallets, goals or other records. Log out and verify the dashboard/API is inaccessible.
- Test imports, transfers, reports and mobile navigation. Verify Terms and Privacy show your actual support address and practices.
- For existing private ChatGPT-hosted records, export a JSON backup in Settings, then sign into the new deployment and restore it there. Your old records are not migrated automatically.
- Review Cloudflare usage, D1 storage/quotas, Resend limits, and Google OAuth requirements before opening public signups. This app does not require bank-sync or paid AI services; hosting/email provider quotas and billing still apply. Do not enable billing or buy a domain unless you choose to.
- Public registration is enabled; keep a test/audience restriction until launch. Review legal notices for your operator identity, contact, retention/deletion processes and applicable laws. The provided documents are drafts, not a legal compliance certification. To remove a whole account, implement/perform a verified deletion workflow that also removes its account_records row before deletion; currently users can clear their own financial records, and whole account deletion is handled through support.

## Local development
Copy .dev.vars.example to .dev.vars; set real development credentials and PUBLIC_ORIGIN=http://localhost:8787. Add Google's localhost callback for local OAuth; never use production D1 in development. 
```powershell
npm run db:local
npm run dev
```
Open the localhost URL. The example values are placeholders, never production configuration.

## Tests and security
Run `npm test` (30 automated tests at release). Tests cover validation, cross-origin rejection, parameterized ownership and per-user data isolation, stale-write protection, escaped HTML/CSV, fake platform headers, email registration and verification, hashed passwords, secure session cookies and logout using SQLite test fixtures and mocked email. Local D1 migration and dry-run Worker bundling are also supported. Real Google OAuth and real Resend email delivery need your credentials and must be tested on the deployment. These checks are not a third-party penetration test; data is not end-to-end encrypted. Regularly update dependencies and run npm audit, review auth provider configuration and monitor usage.

Release verification: 30/30 automated tests passed; both schema migrations succeeded in local D1; Wrangler dry-run bundled the Worker. A full local HTTP Worker test could not run in the build environment because network interface enumeration was blocked. Complete the deployment smoke checks above before storing real financial data.
