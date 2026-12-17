# Launch ExpenseHub on expensehub.noteshub.tech

Target: `https://expensehub.noteshub.tech` (existing NotesHub domain, separate Worker and application). No new domain registration or D1 database is needed. This document does not configure your account by itself.

## 1. Back up before changing the address

On the existing Worker, sign in and download a JSON backup from Settings for each account/device with local records. Keep backups securely outside GitHub. Browser storage and cookies are origin-specific; changing the domain does not copy them. Existing synced records remain in the same D1 database. Users of the older origin should export their local records **before** the cutover. Existing password reset and email verification URLs on the old host must be re-requested afterward.

## 2. Prepare the new version and Google OAuth

From your existing project directory:
```sh
git pull origin main
npm ci
npm test
npm run check:bundle
```

Keep your existing Worker name, D1 binding and UUID in `wrangler.toml`, and do not regenerate the auth secret or create a new database. No schema migration is required for this release.

In [Google Auth Platform → Clients](https://console.cloud.google.com/auth/clients), open the existing ExpenseHub Web OAuth client and add:

- Authorized JavaScript origin: `https://expensehub.noteshub.tech`
- Authorized redirect URI: `https://expensehub.noteshub.tech/api/auth/callback/google`

Keep the old entries during migration, then remove them once the new login works. On Branding, use the new site's homepage, privacy policy and terms links. Verify the authorized domain `noteshub.tech` in Search Console with the Google account that manages the OAuth project if needed. Review the audience and brand verification requirements before allowing public sign-ups. Resend keys/sender can stay as long as they still work.

## 3. Attach the custom domain and deploy

Confirm `noteshub.tech` is an active zone in the **same Cloudflare account** as ExpenseHub. In Workers & Pages, select `expensehub-nikki`, then Settings → Domains & Routes → Add → Custom Domain. Enter only `expensehub.noteshub.tech`; Cloudflare manages DNS and TLS. Do not modify the existing NotesHub apex or other hostnames.

Alternatively (or to persist the dashboard mapping for subsequent deployments), add this top-level setting to your **local** `wrangler.toml` before the `[[d1_databases]]` table; if a top-level routes list already exists, append the entry instead of creating another routes key:
```toml
routes = [{ pattern = "expensehub.noteshub.tech", custom_domain = true }]
```
Keep `workers_dev = true` for the old public redirect.

Then deploy while the old origin is still configured:
```sh
npm run deploy
```
When the custom domain and TLS are ready, run:
```sh
npx wrangler secret put PUBLIC_ORIGIN
```
At the hidden input, enter exactly `https://expensehub.noteshub.tech` (no trailing slash, path, or quotes). Secret upload updates the existing Worker. Do not paste your other secret values. Until the origin updates, the new host deliberately returns an invalid-host response.

When configured with the new origin, the Worker permanently redirects safe public GET/HEAD URLs on the old hostname to the corresponding new URLs (root → /welcome). It never redirects API requests, auth callbacks, sensitive query parameters or private asset requests. If the cutover fails, restore the old PUBLIC_ORIGIN and Google settings and investigate before importing data.

## 4. Confirm operation

- Open `https://expensehub.noteshub.tech/welcome` in an incognito browser and check the guides and calculators.
- Test Google and email sign-in, email verification, password reset, and sign-out on the new host.
- Restore each device's backup on the new host (after making a backup of any currently loaded records). Check totals and optional sync.
- Open the old root and check it redirects; old-host API/auth requests must fail.
- Check mobile display, keyboard navigation and calculator results. No records are sent or written by the anonymous calculators.
- Open `https://expensehub.noteshub.tech/sitemap.xml` and `https://expensehub.noteshub.tech/robots.txt`. The sitemap should contain 10 public URLs. Verify no private routes, login or reset-password URLs appear. Confirm anonymous /api/account returns 401.

## 5. Google Search Console

Open [Google Search Console](https://search.google.com/search-console/). If your `noteshub.tech` **Domain property** is already verified, its subdomains are covered; create a separate URL-prefix property `https://expensehub.noteshub.tech/` to keep ExpenseHub monitoring distinct. If it is not already verified, add the Domain property `expensehub.noteshub.tech` and copy the generated TXT record into the Cloudflare DNS settings for the correct hostname. Do not assume that a NotesHub URL-prefix property verifies ExpenseHub.

Submit `https://expensehub.noteshub.tech/sitemap.xml` under Sitemaps. Use URL Inspection to check and request indexing of /welcome and selected guides. Google determines whether pages are indexed and where they rank; the sitemap and verification are not guarantees.

## 6. Public resources

| Path | Resource |
| --- | --- |
| /welcome | Public landing page |
| /expense-tracker-india | Indian rupee expense tracking guide |
| /monthly-budget-planner | Monthly budget calculator |
| /personal-finance-tracker | Personal finance organization guide |
| /upi-expense-tracker | Manual UPI tracking guide |
| /savings-goal-calculator | Savings goal calculator |
| /subscription-tracker | Subscription cost calculator and tracking guide |
| /student-expense-tracker | Adult college student budgeting guide |
| /privacy | Privacy policy |
| /terms | Terms of service |

The public pages are rendered into HTML at build time, with unique titles/descriptions, social sharing metadata, linked resources, canonical URLs and sitemap entries derived from PUBLIC_ORIGIN. All tools are client-only and do not submit or retain the inputs. The signed-in workspace and account/auth APIs remain private and noindex. Do not add third-party analytics scripts to this origin: they share access to any browser-stored data on that origin. Use Cloudflare dashboard metrics or a separately hosted marketing origin.

Reference: [Cloudflare Custom Domains](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/) · [Google site ownership verification](https://support.google.com/webmasters/answer/9008080) · [Google sitemap guidance](https://developers.google.com/search/docs/crawling-indexing/sitemaps/overview).
