# ExpenseHub v3.8.0 production release checklist

## Before deploying
- [ ] Before upgrading, sign in to all accounts containing financial records and export JSON backups. Keep backups off GitHub.
- [ ] Keep existing D1 database UUID in wrangler.toml and existing Worker secrets; ensure migrations 0002 and 0003 were applied. No new migration in 3.8.0.
- [ ] Run npm ci, npm test, npm run check:bundle, npm audit; investigate reported problems before deployment.
- [ ] Verify billing plan (Workers Free if you want no metered overage) and usage across the whole Cloudflare account; check D1 per-database and account limits. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
- [ ] Review actual support contact, retention and verification policies; privacy/terms are drafts to be reviewed by the operator. Confirm Google testing/public audience and Resend verified sender. Keep public signups limited until verified.

## Smoke tests on the actual hosted v3.8.0
- [ ] Follow the [guest, offline and workspace release checks](guest-release.md). Only the guest shell is cached, not account routes or financial API responses.
- [ ] Signed-out root redirects to /welcome; public landing, sitemap, robots, privacy and terms work. Private dashboard requires sign-in.
- [ ] Sign up with a new email, verify receipt, sign in, request password reset, sign in using new password, sign out. Test Google OAuth using a permitted Google account.
- [ ] Two different accounts on the same browser must see only their own records. Check sign-out and back navigation. Use a second browser to test separate device storage and cloud permissions.
- [ ] Check initial v3.0 account records were copied locally, while cloud copy was not erased. New accounts start with device storage and sync disabled.
- [ ] Add, edit, delete a sample transaction in device-only mode, refresh and check it persists. On a separate browser/device, check the same account does not see those unsynced edits. Open workspace before disconnecting, record a sample expense while offline, reconnect and verify local persistence. Signed-in offline app restart is not supported; cached guest mode is independently available offline.
- [ ] Enable manual sync and select Sync now; sign in on another device and sync. Confirm device and cloud amounts. Make concurrent edits on both devices and verify sync reports conflict rather than overwriting. Back up first before exercising explicit pull/push.
- [ ] Disable sync. Confirm future edits remain local. Separately clear cloud financial records and confirm device records remain. Re-enable only as desired. Check backups restore correctly, and remember cloud/cloud-provider backups may persist.
- [ ] Test wallet totals, transfers, budgets, categories, savings goals, recurring schedules, CSV/JSON exports, large import rejection and bad restore data.
- [ ] Test Android/iPhone mobile layout, keyboard navigation, light/dark mode and installability in supported browsers; request persistent storage and verify graceful handling when browser denies it.
- [ ] In signed-out context GET /api/account and GET /api/workspace must be unauthorized. Validate production cookie/CSRF handling and check logs for unexpected server errors; never paste secret or session values.
- [ ] Check support-address rendering on legal pages, retention/deletion intake, and scope of personal information. Settings → Delete account removes the sign-in account, sessions and cloud records; clearing device or cloud records alone does not. Verify with a throwaway account only: wrong password is refused, correct password succeeds, the session is revoked, and a Google account signed in over 10 minutes ago is asked to re-authenticate.

## Hardening release checks
- [ ] Apply migrations `0002_write_throttle.sql` and `0003_account_deletion_integrity.sql` to production D1 before deploying; configure a Managed Turnstile widget restricted to the production hostname (never use dummy keys in production); set `TURNSTILE_SITE_KEY` and `TURNSTILE_SECRET_KEY`; confirm the sign-up, forgot-password and resend widgets render and that requests without a token get 403.
- [ ] Download an encrypted backup, restore it in a fresh workspace, and confirm a wrong password is refused. Export CSV, import into an empty workspace and confirm wallets and notes are preserved.
- [ ] Install the app on Android; confirm the maskable icon is not clipped. After deploying a change, open guest mode twice and confirm the new service worker activates and old caches are removed.

## Audit regression checks
- [ ] Authentication POST bodies above 32 KiB are rejected regardless of declared length; valid requests at the limit can reach authentication. Account records above the 1,800,000-byte sync limit are blocked before upload; rapid repeated saves return 429 with Retry-After.
- [ ] Verify invalid backup versions, malformed wallets/transfers/goals/schedules, and cross-workspace changes are rejected before replacing records; valid backups require explicit confirmation. Keep exports outside the repository.
- [ ] Confirm landing and guest shell remain available if account settings are missing in a **non-production test environment**; protected account routes must remain blocked. Do not remove secrets or disconnect the production database to test this.
- [ ] Test the skip-to-content link without losing the current section; verify keyboard focus and reduced-motion behavior, including dark mode.
- [ ] Inspect the WebApplication metadata (free offer in INR, no invented rating or review schema).

## Responsive UI and fonts
- [ ] At 320, 360, 390, 430 and 768 CSS pixel widths, confirm no document-level horizontal scrolling, a compact landing header, visible guest CTA, and equal-width side-by-side example income and expense cards. Verify menu keyboard/touch access, all navigation links, login, review form, dashboard month selector, quick entry, transaction table scrolling and edit controls.
- [ ] Check that DM Sans and Manrope are loaded from the ExpenseHub origin and renders the rupee symbol. After the new guest service worker activates, revisit guest mode offline and confirm fonts and transaction entry remain available.

## Quick entry and reviews
- [ ] In guest mode and signed-in mode, record a small UPI or cash expense using overview quick entry, confirm the active wallet and correct date, and check totals after reload. Simulate a failed save and confirm the draft remains.
- [ ] Add allowance income and expenses; verify the remaining allowance, then add a different income category and confirm the label changes back to Net balance.
- [ ] On mobile, verify touch targets, category chips, payment shortcuts, wallet selection and responsive layout.
- [ ] Open /reviews while signed out: choose stars, enter feedback, prepare and copy the draft, then send a real test email manually to the monitored support address. Consent must be off by default. Confirm no request sends draft contents automatically, no public review endpoint exists and no fabricated testimonials appear. Follow [review moderation](reviews.md).
- [ ] Check the landing directory: three working calculators and four educational guide links; reviews must not be in the SEO sitemap.

## Custom domain & analytics
- [ ] Follow the [ExpenseHub domain and SEO launch guide](custom-domain-seo.md) for the chosen hostname, expensehub.noteshub.tech. Check the seven public resource URLs, calculator inputs and reset buttons, canonical tags, ten-URL sitemap, old-host redirects, and login/API noindex headers.
- [ ] Before changing the domain, back up local records; browser storage is isolated by origin.
- [ ] Configure custom domain in the Worker dashboard and DNS zone you control. Add OAuth authorized origin and /api/auth/callback/google for new domain; set PUBLIC_ORIGIN to exact HTTPS origin. Avoid using a delegated free subdomain for sensitive financial sign-in unless continued control and Google/Cloudflare eligibility are verified.
- [ ] Restore exported device data on the new origin, test authentication + synchronization. Verify old origin handling and sitemap. Keep existing domain until migration is confirmed.
- [ ] Submit sitemap to Search Console. Analytics tags are intentionally absent from private financial origin; use Cloudflare request/D1 metrics, or consent-based GA4 on an isolated marketing origin. Never send financial descriptions, transaction amounts, email addresses, account IDs or financial route details to analytics.
- [ ] Monitor Worker errors, email delivery, request usage, D1 row metrics and storage. No storage charges should be assumed without checking the actual account plan and usage.

## Release limitations
This is a staged source upgrade, not a certification of production readiness or regulatory compliance. Automated tests do not replace real browser testing, independent security review or legal review. Existing cloud record retention, third-party account and service costs, and production deployment need operator verification. No real financial data should be entered until the smoke checks are complete.

## Money pots and chart usability
- [ ] In an empty test workspace, enter a starting balance once and split into multiple pots. Confirm the total and any unallocated remainder reconcile exactly; add spending to one pot and verify the other balances remain unchanged.
- [ ] Split already-recorded wallet money via internal transfers; confirm the combined amount and income/expense totals do not change.
- [ ] Enter a custom heading under Other and reuse it in a budget and reports; test JSON backup and CSV import with custom categories.
- [ ] Hover, tap and keyboard-select chart bars and ring categories; verify amounts, legend and reduced-motion behavior.
- [ ] Test Install app in Chrome/Edge and the manual Android/iOS instructions; confirm installed guest mode works offline after initial setup. Close older guest tabs or installed windows after deploying to allow the versioned service worker to activate.

### Password reset smoke test (3.7.1)

- [ ] Use a verified throwaway account. Request a reset once, confirm Resend reports delivery, click the emailed link, set a new password, verify the old password and session no longer work, and confirm that the reset link cannot reset again.
- [ ] Verify retry countdown after HTTP 429, retry after a failed Turnstile challenge, and do not disable CAPTCHA or rate limits.
- [ ] If the email never arrives, inspect Resend Emails and Domains and run `npx wrangler tail` while testing once. The Worker logs only sanitized provider rejection status or an unavailable message; never share email links, tokens, keys or request bodies.


## Smart tracking smoke checks (3.8.0)
- [ ] Verify `READERS` assets binding is present after build/deploy. From a guest workspace, scan a fabricated English payment screenshot and verify no external OCR calls or raw-file uploads; confirm amount, wallet and editable categories. Test a supported text PDF with debit/credit and an ambiguous row, duplicate detection, canceled import, and invalid/password-protected PDF errors. Confirm unsupported formats never silently create data.
- [ ] Record and settle a sample split; confirm wallet balances and income/expenses do not change. Export JSON, restore in a test workspace, and verify shares and settlements.
- [ ] Test calendar across month boundaries, weekly recap, upcoming overdue items, touch and keyboard navigation, dark theme and reduced motion. Check the actual mobile and desktop layouts.
- [ ] Close old guest app tabs / installed windows before testing after deploy. Verify guest manual entry offline; reader downloads may require connectivity. No new migration is required for an existing 3.7.1 deployment.
