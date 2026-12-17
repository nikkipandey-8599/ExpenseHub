# ExpenseHub v3.3: Guest mode and workspaces

This is a source release. No D1 migration, domain changes, credentials or additional Cloudflare resources are needed. The existing main signed-in workspace retains its key and previously stored data. Back up existing records before deployment.

## New behavior

- The public welcome page opens /guest/ for Start tracking. Guest mode requires no account, never calls account APIs, and writes only to local IndexedDB. It is accessible to anyone who can open the same browser profile. Do not treat guest mode as encrypted or access-protected.
- The /guest/sw.js service worker is scoped to /guest/ and caches only a versioned list of public static guest files. It never intercepts private routes, account API responses or auth requests. The first guest visit must be online; wait until the UI shows "offline ready". Offline support still depends on the browser retaining storage and cache. Signed-in startup requires online verification; an open signed-in workspace can continue local editing offline.
- The main signed-in workspace uses the original account key and can optionally sync manually with D1. Every additional workspace is device-only. Guest mode and signed-in mode use disjoint structured keys; they do not auto-import or auto-sync.
- Up to 12 extra workspaces per guest profile or signed-in account can be created, renamed and removed. Removing an extra workspace checks both catalog and record versions in one IndexedDB transaction.
- Quick expense uses today's date, preselects recent category, method and wallet within the active workspace, and uses the category as description when blank. Full transaction entry remains available.
- CSV includes wallet labels and notes; import still assigns rows to General and does not reconstruct wallets or notes. JSON backup/restore preserves full records of one workspace. Print / save as PDF uses the browser print dialog and the selected month in Reports.
- No paid tiers are implemented. There is no automatic account creation or guest upload. Always export a separate JSON backup for each space before clearing browser storage, switching domains or changing devices.

## Release commands

Run from the existing ExpenseHub directory (keep your database UUID, custom domain route and secrets):
```cmd
git pull origin main
npm ci
npm test
npm run check:bundle
npm run deploy
```

No database creation/migration or changes to Google/Resend settings are required for this upgrade. The sitemap stays at ten public URLs; guest is excluded.

## Required real browser smoke checks

Use test records, not sensitive financial information:
- [ ] Visit /welcome signed out; Start tracking goes to /guest/ without requesting email or phone. Sign in remains optional.
- [ ] Guest: create a ₹15 UPI expense using Quick expense; check monthly summary and refresh.
- [ ] On supported mobile and desktop browsers, wait for "offline ready", install guest app if offered, disconnect network, close/reopen the guest app, add and edit a record, then reconnect and verify persisted data. Test cache eviction or unsupported browser gracefully.
- [ ] Check browser DevTools: guest worker scope is /guest/; Cache Storage contains only guest assets; no auth or financial API response is cached, no account API requests are made by guest.
- [ ] Select New workspace, create Household and Business. Add independent transactions, budgets, wallets, transfers, goals and schedules; confirm switching does not mix totals or CSV exports. Rename a workspace, download backup and remove the extra test workspace; verify other spaces unaffected.
- [ ] Sign in using existing Google/email credentials; confirm original account records are present. The guest records and guest workspace list must not appear. On second account verify local separation. Cloud sync remains available only on main account workspace and off by default for new accounts. Extra workspace cannot sync.
- [ ] Export guest JSON, explicitly restore to an intended signed-in workspace (restore replaces that workspace, so back up first); no auto-merge or automatic upload. Verify cloud copy and other local spaces unchanged.
- [ ] Check CSV headers, special characters and spreadsheet formula escaping. Open transaction CSV in a spreadsheet. In Reports print monthly report or save as PDF; check layout and all transaction rows. Do not upload/download sensitive exports on shared devices.
- [ ] Log out and use back button, switch accounts and test unauthorized API access. Verify signed-in HTML is not available offline; only guest startup is offline-capable.
- [ ] Verify policies/terms, custom domain, canonical URLs, sitemap, links and 45 prior regression checks; confirm mobile layout, focus order, dark mode, dialog interactions and storage errors.

Automated tests simulate the device storage and service worker Cache API and test the actual Worker routing. They are not a real-browser test or an independent penetration test; do not advertise verified production offline behavior until the smoke checks pass. The app does not provide application-level encryption or a protected guest login. No third-party analytics scripts are introduced.
