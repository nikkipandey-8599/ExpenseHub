# ExpenseHub v3.3 production release checklist

## Before deploying
- [ ] In v3.0, sign in to all accounts containing financial records and export JSON backups. Keep backups off GitHub.
- [ ] Keep existing D1 database UUID in wrangler.toml and existing Worker secrets; v3.3 is schema compatible.
- [ ] Run npm ci, npm test, npm run check:bundle, npm audit; investigate reported problems before deployment.
- [ ] Verify billing plan (Workers Free if you want no metered overage) and usage across the whole Cloudflare account; check D1 per-database and account limits. [D1 pricing](https://developers.cloudflare.com/d1/platform/pricing/) · [D1 limits](https://developers.cloudflare.com/d1/platform/limits/) · [Workers limits](https://developers.cloudflare.com/workers/platform/limits/).
- [ ] Review actual support contact, retention and verification policies; privacy/terms are drafts to be reviewed by the operator. Confirm Google testing/public audience and Resend verified sender. Keep public signups limited until verified.

## Smoke tests on the actual hosted v3.3
- [ ] Follow the [guest, offline and workspace release checks](guest-release.md). Only the guest shell is cached, not account routes or financial API responses.
- [ ] Signed-out root redirects to /welcome; public landing, sitemap, robots, privacy and terms work. Private dashboard requires sign-in.
- [ ] Sign up with a new email, verify receipt, sign in, request password reset, sign in using new password, sign out. Test Google OAuth using a permitted Google account.
- [ ] Two different accounts on the same browser must see only their own records. Check sign-out and back navigation. Use a second browser to test separate device storage and cloud permissions.
- [ ] Check initial v3.0 account records were copied locally, while cloud copy was not erased. New accounts start with device storage and sync disabled.
- [ ] Add, edit, delete a sample transaction in device-only mode, refresh and check it persists. On a separate browser/device, check the same account does not see those unsynced edits. Open workspace before disconnecting, record a sample expense while offline, reconnect and verify local persistence. Offline app restart is not supported.
- [ ] Enable manual sync and select Sync now; sign in on another device and sync. Confirm device and cloud amounts. Make concurrent edits on both devices and verify sync reports conflict rather than overwriting. Back up first before exercising explicit pull/push.
- [ ] Disable sync. Confirm future edits remain local. Separately clear cloud financial records and confirm device records remain. Re-enable only as desired. Check backups restore correctly, and remember cloud/cloud-provider backups may persist.
- [ ] Test wallet totals, transfers, budgets, categories, savings goals, recurring schedules, CSV/JSON exports, large import rejection and bad restore data.
- [ ] Test Android/iPhone mobile layout, keyboard navigation, light/dark mode and installability in supported browsers; request persistent storage and verify graceful handling when browser denies it.
- [ ] In signed-out context GET /api/account and GET /api/workspace must be unauthorized. Validate production cookie/CSRF handling and check logs for unexpected server errors; never paste secret or session values.
- [ ] Check support-address rendering on legal pages, retention/deletion intake, and scope of personal information. Full account deletion uses verified support process; clear device or cloud record controls do not delete sign-in. Requests to delete the whole account need operator authorization and removal of financial/authentication records under the applicable retention policy.

## Custom domain & analytics
- [ ] Follow the [ExpenseHub domain and SEO launch guide](custom-domain-seo.md) for the chosen hostname, expensehub.noteshub.tech. Check the seven public resource URLs, calculator inputs and reset buttons, canonical tags, ten-URL sitemap, old-host redirects, and login/API noindex headers.
- [ ] Before changing the domain, back up local records; browser storage is isolated by origin.
- [ ] Configure custom domain in the Worker dashboard and DNS zone you control. Add OAuth authorized origin and /api/auth/callback/google for new domain; set PUBLIC_ORIGIN to exact HTTPS origin. Avoid using a delegated free subdomain for sensitive financial sign-in unless continued control and Google/Cloudflare eligibility are verified.
- [ ] Restore exported device data on the new origin, test authentication + synchronization. Verify old origin handling and sitemap. Keep existing domain until migration is confirmed.
- [ ] Submit sitemap to Search Console. Analytics tags are intentionally absent from private financial origin; use Cloudflare request/D1 metrics, or consent-based GA4 on an isolated marketing origin. Never send financial descriptions, transaction amounts, email addresses, account IDs or financial route details to analytics.
- [ ] Monitor Worker errors, email delivery, request usage, D1 row metrics and storage. No storage charges should be assumed without checking the actual account plan and usage.

## Release limitations
This is a staged source upgrade, not a certification of production readiness or regulatory compliance. Automated tests do not replace real browser testing, independent security review or legal review. Existing cloud record retention, third-party account and service costs, and production deployment need operator verification. No real financial data should be entered until the smoke checks are complete.
