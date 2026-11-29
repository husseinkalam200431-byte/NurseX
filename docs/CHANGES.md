# NurseX — change record

Baseline: the project archive you supplied (`nursex.zip`). **No original file was deleted or replaced wholesale**; every change below is an addition or a targeted edit.

## Database migrations added (apply in order after 0001–0006)
| File | Purpose | Verified how |
|---|---|---|
| `0007_hardening.sql` | server-side booking price; Beirut dates; helper functions locked down; contact-form throttle; availability helper | automated DB tests (pass) |
| `0008_rereview_on_change.sql` | verified nurse/agency returns to *pending* when name, bio/description or rates change | automated DB tests (pass) |
| `0011_professional_categories.sql` | professional categories (Law 221/2021), document verification, supervision, scope rules, suspension, history; see `docs/CATEGORIES.md` | local DB tests executed: all pass (see below); not yet run on Supabase |
| `0010_case_privacy_for_applicants.sql` | applicant/assigned nurses can no longer read the base case row (`owner_id`, `admin_note`); they use new view `participant_cases` | automated DB tests (pass) |
| `0009_privacy_and_case_edit.sql` | data export; account deletion (anonymising, history preserved); admin-set retention (30–3650 days) + purge; case editing; `profiles.deleted_at` | automated DB tests (pass) |

## Files modified
`.env.example`, `.gitignore`, `README.md`, `next.config.mjs`, `package.json` (only `"license": "UNLICENSED"` added; no dependency changes),
`src/actions/admin.ts` (+2 actions: retention), `src/actions/cases.ts` (+`updateCaseAction`),
`src/app/[locale]/dashboard/account/page.tsx` (+Privacy card), `…/dashboard/admin/page.tsx` (+retention card in Settings),
`…/dashboard/cases/[id]/page.tsx` (+Edit button), `…/nurses/page.tsx` (+availability filter),
`src/components/forms/case-forms.tsx` (form can create **or** edit),
`src/lib/i18n/dictionaries/en.ts` and `ar.ts` (+ new keys in both; password hints now 10 characters), `src/lib/validation.ts` (password minimum 10; separate schema for editing a case).

## Files added
`LICENSE`, `deploy/cloudflare/wrangler.jsonc.template`, `deploy/cloudflare/open-next.config.ts.template` (inactive templates),
`docs/AUDIT.md`, `docs/CHANGES.md`, `docs/CLOUDFLARE_DEMO.md`, `docs/DEPLOYMENT.md`, `docs/SETUP_GUIDE.md`,
`supabase/migrations/0007…0009`, `supabase/tests/00_supabase_shim.sql`, `supabase/tests/rls_tests.sql`, `supabase/tests/run.sh`,
`src/actions/account.ts` (delete account), `src/app/auth/export/route.ts` (download my data), `src/app/global-error.tsx`,
`src/app/[locale]/loading.tsx`, `src/app/[locale]/dashboard/loading.tsx`, `src/app/[locale]/dashboard/cases/[id]/edit/page.tsx`,
`src/app/robots.ts`, `src/app/sitemap.ts`, `src/components/forms/privacy-panel.tsx`, `src/components/dashboard/retention-controls.tsx`.

## Stage 2c additions
* `0010` migration (above) + app reads switched to `participant_cases` in `cases/[id]/page.tsx` and `dashboard/nurse/page.tsx`.
* `next.config.mjs`: Content-Security-Policy header (self + project Supabase host only; `unsafe-inline` for scripts remains until nonces are added).
* Accessibility/RTL: skip link and navigation/pagination labels are now translated (new `a11y` dictionary block; edited `layout.tsx`, `header-nav.tsx`, `dash-nav.tsx`, `cases/page.tsx`, `nurses/page.tsx`, `nurse-forms.tsx`).

## Stage 2d additions (professional categories) - database tested locally; app not built
* `supabase/migrations/0011_professional_categories.sql` and 43 new `0011:` checks in `supabase/tests/rls_tests.sql` (the older 0008 section now switches `require_complete_documents` off, because it approves nurses without documents; the 0011 section reactivates nurse 2 and reopens the shared case, which older sections had suspended/closed).
* New: `docs/CATEGORIES.md`, `src/components/dashboard/professional-forms.tsx`, `src/components/dashboard/professional-admin-controls.tsx`.
* Edited: `src/actions/nurse.ts`, `src/actions/admin.ts`, `src/lib/validation.ts`, `src/components/dashboard/nurse-workspace.tsx`, `nurse-forms.tsx`, `src/components/ui/badge.tsx`, `src/components/marketplace/cards.tsx`, `src/app/[locale]/dashboard/admin/page.tsx`, `dashboard/layout.tsx`, `nurses/page.tsx`, `nurses/[id]/page.tsx`, `en.ts`, `ar.ts` (new `prof` block, certificate kinds, error codes, notification types; "Licenses & certificates verified" reworded to "Documents reviewed by NurseX").
* **Executed on a disposable local PostgreSQL 16 (synthetic data, no Supabase): 173 checks, 0 failures = 130 earlier checks + 43 new. (Earlier reports said 125/131: those counts included the final "ALL TESTS PASSED" line, so the true earlier numbers were 124 and 130.)** The 0011 migration needed no changes; the only failures were test-fixture assumptions.
* Also executed: upgrading a database that had 0001-0009 with the separate 0010 and 0011 files (no errors); syntax parse (100 files, 0 errors); AR/EN key parity (935 keys).
* NOT executed: type-check, build, every screen, and the migration on the real Supabase test project.

## Stage 2e: application checks (no packages installable in the build session)
* **Could not run:** the real `tsc` type-check, `next build`, and any screen or user flow. `npm install` is blocked (registry unreachable), so Next.js, React types, Supabase client etc. are not available.
* **Executed instead:**
  * a *partial* type-check of the project's own code with the 19 missing libraries stubbed as `any` (zod real). It found **1 real error that was already in the original code**: `dict.enums as Record<...>` in `dashboard/admin/page.tsx` (enums contain `weekdays: string[]`), which would have failed `next build`. Fixed with `as unknown as`. The remaining ~220 messages are artefacts of the stubs (implicit any from stubbed Supabase, React prop types, `key` props) and were reviewed, not fixed. This is NOT a substitute for the real type-check.
  * `tests/validation-check.ts`: 24 checks of the zod rules (scope rules need source + date, supervision, suspension, eligibility, all 8 document kinds): 24 pass.
  * Database suite again: 173 checks pass (unchanged).
* Still required on a machine with packages: `npm install`, `npx tsc --noEmit`, `npm run lint`, `next build`, then manual walk-through of every screen in AR/EN at phone/tablet/desktop.

## Stage 2f: first real compile (packages installed)
* `npm install` succeeded (379 packages; `package-lock.json` generated and should be committed). Installed: Next.js 15.5.x, React 19.x, TypeScript 5.9, ESLint 9.
* **Real `tsc --noEmit` found 3 errors (all fixed):**
  * `middleware.ts` and `src/lib/supabase/server.ts`: untyped `setAll` cookie callback (implicit any). Now typed with `CookieOptions` from `@supabase/ssr`.
  * `src/components/forms/auth-forms.tsx`: login `useState<ActionResult>` rejected `{ redirectTo }`; now `ActionResult<any>`.
* **Lint:** added `eslint.config.mjs` (next/core-web-vitals + next/typescript). Result: 0 errors, 99 warnings. All warnings are `no-explicit-any` (known debt, shown as warnings on purpose). Fixed: unused import in `nurses/[id]/page.tsx`, stale eslint-disable in `lib/utils.ts`, an expression statement in `tests/validation-check.ts`, and a justified eslint-disable for the plain `<a>` in `global-error.tsx` (it renders outside the router).
* **Production build:** `next build` compiles and generates all pages (exit 0). In the build sandbox, Google Fonts could not be downloaded, so the build was run with Next's font mock. That affects only the check environment. On GitHub/Cloudflare the real fonts download normally. Not yet confirmed there.
* `tests/validation-check.ts`: 24 of 24 pass (re-run).
* `npm audit`: 3 findings (postcss bundled inside Next, zod < 4.6.6). Not changed; needs a decision (zod major upgrade could break schemas).
* NOT executed yet: running the app, every screen and flow, AR/EN, device widths, live Supabase, Cloudflare.

## Stage 2g: Cloudflare activation (prepared, NOT deployed)
* Installed (authorised): `@opennextjs/cloudflare@1.20.19`, `wrangler@4.169.0`. Activated `wrangler.jsonc` and `open-next.config.ts` (copied from `deploy/cloudflare/` templates, which stay as reference). Added scripts `preview`, `deploy`, `cf:build`. `.gitignore` now also ignores `.open-next`, `.wrangler`, `.dev.vars`.
* **Executed:** `opennextjs-cloudflare build` succeeds (with the font mock, sandbox only). `wrangler deploy --dry-run`: total upload 7.9 MiB, **1.57 MiB gzip**, under the ~3 MiB free-plan limit (estimate; the real deploy confirms). `opennextjs-cloudflare preview` runs in the Workers runtime locally: /en, /ar, /en/nurses, /en/login return HTTP 200; iPhone 14 screenshots of home (EN and AR/RTL), login and nurses show no horizontal overflow.
* **NOT executed:** any real deployment; any connection to Supabase (the sandbox network blocks supabase.co and cloudflare.com, 403); login, data, uploads; full flows for all roles. Whether migrations 0010/0011 are on the test project is unconfirmed.
* `wrangler.jsonc` Worker name set to `noisy-block-7bc4` to match the Worker the owner already created in Cloudflare (Workers Builds requires the names to match). Rename later by creating a new Worker and changing this one line.
* No secrets in the ZIP: `.env.local` is excluded.

## Stage 2h: migrations applied to Supabase TEST project (approved by owner)
* Project `ypavvvkbgyztvmjmkdcn` (test). Applied `0010_case_privacy_for_applicants` and `0011_professional_categories` via the Supabase connector (statements copied from the files; comments omitted in the applied SQL).
* Before: profiles 8, nurse_profiles 5, nursing_cases 2, bookings 2, certificates 4, cities 128, notifications 2, reviews 1. After: identical. Added: professional_categories 5, category_required_documents 16, category_scope_rules 84, view participant_cases.
* Backup: row-count snapshot only. Supabase's own backups depend on the plan. Migrations are additive (one policy replaced, one certificates constraint widened).
* Demo data (`NurseX_2`) is NOT on the test project.
* NOT executed: any app flow against the database.

## Test status (honest)
* **Executed and passing:** 131 database checks (125 earlier + 6 for 0010) on PostgreSQL 16 with synthetic data only (no real personal data).
* **Executed:** syntax parse of all TypeScript files (0 errors); Arabic/English dictionary parity (839 keys each).
* **NOT executed (written only):** type-checking, build, and every screen/button: loading screens, global error page, privacy panel, delete flow, export download, case edit page, retention controls, availability filter. Packages could not be installed.

## Bugs found in my own new code by testing, and fixed
1. `export_my_data` was declared read-only but writes an audit entry → would have failed.
2. Array concatenation typo in `account_deletion_blockers` → errors instead of reporting blockers.
3. Retention purge authorisation was always true inside a SECURITY DEFINER function (any signed-in user could run it) → now admin or trusted server job only.
4. Test-fixture mistakes (not product bugs) corrected so tests really exercise the rules.
