# NurseX — Audit report (Stage 1)

Date: 2026-11-27 · Scope: whole repository (104 files: 6 SQL migrations, demo seed, ~4,400 lines of React/TypeScript, 794 translation keys × 2 languages).

## 1. How this was tested — and what was NOT

| Area | Method | Result |
|---|---|---|
| Database (schema, RLS, triggers, RPCs) | Real PostgreSQL 16, migrations + seed applied, ~70 automated checks acting as anonymous / patient / nurse / agency / admin (`supabase/tests/run.sh`) | **All pass** |
| Translations | Script compares every key in `en.ts` and `ar.ts` | 797/797 keys present in both, none left in English |
| TypeScript | Syntax-only parse of every file | No syntax errors |
| Next.js app (build, type-check, lint, pages, forms, RTL layout, mobile layout) | **Not run** – package installation is blocked in this session | **Unverified** |
| Supabase cloud (Auth e-mails, Storage buckets, redirects) | Not run – no Supabase project connected | **Unverified** (storage policies were applied to a stand-in schema only) |

Nothing marked "unverified" should be called working yet.

## 2. Overall assessment

The project is further along than "early development": every role has pages, the data model is clean (public-safe views, separate table for medical details, SECURITY DEFINER RPCs for state changes, column-protection triggers, audit log) and the security design is sound. The remaining work is mostly **verification, polish and launch operations**, not a rewrite. The architecture (Next.js App Router + Supabase RLS, no service-role key in the app) is appropriate for a Lebanon-wide marketplace and will scale to tens of thousands of users on Supabase/Vercel without redesign.

## 3. Findings

| # | Severity | Finding | Status |
|---|---|---|---|
| 1 | **High** | A patient could set their own price on a direct booking (a $0.01/day booking was accepted via the API). | **Fixed** in `0007`, tested |
| 2 | Medium | Internal helper functions (`case_owner`, `nurse_owner_ids`, `get_setting`, `can_message`, `nurse_has_conflict`) were callable by anonymous visitors (leaks case-owner ids, nurse user ids, a schedule oracle). | **Fixed** in `0007`, tested |
| 3 | Medium | Contact form spam protection was only a browser-side honeypot; the REST API bypasses it. | **Fixed** (DB throttle: 3/hour per address, 30/min global), tested |
| 4 | Low | Business dates (booking/case "not in the past", "too early to complete") used the server's UTC date, wrong for 2–3 hours around Beirut midnight. | **Fixed** (`today_beirut()`); boundary not tested |
| 5 | Medium (feature gap) | Nurse search had no availability filter. | **Implemented** (date range + shift, excludes nurses with accepted overlapping bookings); DB function tested, page **not run** |
| 6 | Medium | No lockfile (non-reproducible builds), no ESLint config, no CI, no automated app tests. | Open — needs network access |
| 7 | Medium | No Content-Security-Policy header (other headers present). | Open — must be tested in a running build |
| 8 | Low | A nurse with a *pending* application can read the base case row (includes owner id and admin note, not medical data). | Open — fix by exposing a view to applicants |
| 9 | Business rule | A verified nurse/agency could change name, bio and rates without re-review. | **Implemented** in `0008` (owner decision): such changes return the profile to *pending* and hide it from public search/booking until an admin re-approves; tested. Trade-off: the profile is offline during review; a later UI upgrade can keep the old version live while changes wait. |
| 10 | Gap | Notifications and messages are in-app only (no e-mail/WhatsApp/SMS); messages are not real-time. | Open |
| 11 | Launch blocker | Supabase's built-in e-mail sender is for testing only; production sign-up/reset e-mails need a custom SMTP provider. | Needs your account |
| 12 | Quality | Generated database types are missing, so several pages use `any`. | Open (`npm run db:types`) |
| 13 | Low | Saving a nurse's specialties is delete-then-insert (not atomic); featured items only sort within a page. | Open |
| 14 | Legal | Privacy policy / terms are templates; medical-adjacent data and Lebanese personal-data rules need a lawyer's review. | Needs your lawyer |
| 15 | By design | Payments, commission, subscriptions are OFF and unimplemented. | Untouched, as instructed |
| 16 | Operations | Backups / point-in-time recovery depend on the Supabase plan. | Decide before launch |

## 4. Changes made in this stage

* `supabase/migrations/0007_hardening.sql` (findings 1–5).
* `supabase/tests/` — repeatable database test-suite.
* `app/[locale]/nurses/page.tsx` + both dictionaries — availability filter.
* `app/robots.ts`, `app/sitemap.ts`, `X-Robots-Tag` header and `NEXT_PUBLIC_ALLOW_INDEXING` — **the site stays hidden from search engines until you set it to `true`**.
* README, `.env.example`, `docs/DEPLOYMENT.md`.

## 5. Recommended next stages

1. **Verify the app**: install dependencies, generate lockfile, type-check, lint, build; run the app against a test Supabase project; browser-test every role's workflow (Playwright), phone/tablet/desktop in both languages.
2. **UI/UX pass** on real screenshots (RTL, mobile navigation, empty/loading/error states, premium visual polish).
3. **Communication**: real-time messages, e-mail notifications, WhatsApp deep links.
4. **Hardening**: CSP, applicant case view, re-verification policy, rate limiting on sign-up.
5. **Preview deployment** on Vercel (private, not indexed), then your review and explicit approval before anything goes public.
