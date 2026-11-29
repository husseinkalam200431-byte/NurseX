# NurseX — nursing marketplace for Lebanon

NurseX connects patients and families with nurses and nursing agencies. Roles: **patient**, **nurse**, **agency**, **admin**.
Arabic (RTL) and English (LTR), USD pricing, Lebanese governorates/cities and phone formats.

**Stack:** Next.js 15 (App Router) · TypeScript · React 19 · Tailwind · shadcn-style UI · Supabase (Auth, Postgres + RLS, Storage) · React Hook Form + Zod · Lucide. Vercel-compatible.

## 1. Run locally

Requirements: Node.js 20+ and a free Supabase project.

```bash
npm install
cp .env.example .env.local     # then fill in the values (section 3)
npm run dev                    # http://localhost:3000
```

Without Supabase keys the site redirects database pages to `/setup`, which explains what is missing.

## 2. Database setup (Supabase)

1. Create a project at supabase.com.
2. Open **SQL Editor** and run these files **in order**:
   `supabase/migrations/0001_schema.sql` → `0002_functions_triggers.sql` → `0003_rls.sql` → `0004_storage.sql` → `0005_lebanon_locations.sql` → `0006_reference_data.sql` → `0007_hardening.sql` → `0008_rereview_on_change.sql` → `0009_privacy_and_case_edit.sql` → `0010_case_privacy_for_applicants.sql` → `0011_professional_categories.sql` (0011 is written but not yet tested)
   (or `supabase db push` with the Supabase CLI).
3. Optional demo data: run `supabase/seed/demo_data.sql` (password for all demo users: `Demo#12345`; e.g. `admin@nursex.demo`, `patient@nursex.demo`, `nurse1@nursex.demo`, `agency@nursex.demo`). Remove it any time with `select public.remove_demo_data();`.

### Database tests

`supabase/tests/run.sh` builds a throwaway PostgreSQL database (Supabase shim + all migrations + demo seed) and runs ~125 security/workflow checks
(role escalation, private medical data, booking price integrity, double-booking, application flow, throttling, suspension). Run it before every release that touches `supabase/migrations`.
**Never point it at a real Supabase project.**

## 3. Configuration

| Variable | Where to find it |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase → Project Settings → API |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | same page (anon / public key) |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` locally, your domain in production |
| `NEXT_PUBLIC_CONTACT_EMAIL` | optional, shown on the Contact page |
| `NEXT_PUBLIC_ALLOW_INDEXING` | keep `false` until you approve the public launch (hides the site from Google); set `true` on launch day |

The **service-role key is never used** — all access goes through the anon key and Row Level Security.

Supabase → Authentication → URL Configuration: set *Site URL* to `NEXT_PUBLIC_SITE_URL` and add `<site>/auth/callback` to *Redirect URLs*. Decide whether email confirmation is required (Authentication → Providers → Email).

## 4. Create the first admin

Admins can never be created through sign-up. Register a normal account, then in the SQL Editor:

```sql
update public.profiles set role = 'admin' where id = (select id from auth.users where email = 'you@example.com');
```

## 5. Deploy online (Vercel)

1. Push the project to GitHub and import it in Vercel.
2. Add the environment variables from section 3 (with your production URL).
3. Deploy, then update the Supabase Site URL / redirect URL to the Vercel domain.

## 6. How it works

- `src/app/[locale]/…` pages (`en`/`ar`), `middleware.ts` handles locale, session refresh and route protection.
- `src/actions/*` server actions (validated with Zod, role-checked); business rules live in the database (triggers + `SECURITY DEFINER` RPCs in `0002`).
- Patient medical details live in `case_private_details`, visible only to the owner, admins and the accepted nurse/agency. Public pages use safe views (`open_cases`, `nurse_reviews`, …).
- Certificates are in a private bucket (signed URLs); avatars in a public bucket. Uploads are checked by magic bytes and size.
- Dictionaries: `src/lib/i18n/dictionaries/en.ts` / `ar.ts`.

## 7. Business model — OFF by default

Commission, premium subscriptions, agency plans and featured listings exist in the schema (`platform_settings`, `plans`, `subscriptions`, `bookings.commission_*`) but are **disabled**; no payment processing exists. Enabling any of them needs new code and the owner's explicit approval. Admins can manually "feature" a case for 30 days (no payment).

## 8. Security notes

RLS on every table; column-protection triggers prevent role/verification escalation; security headers in `next.config.mjs`; honeypot on the contact form; redirect targets are validated; Lebanese phone numbers are normalised to E.164.

## Ownership and licence

NurseX is proprietary software owned by its founder. See `LICENSE` (all rights reserved; not open source).
Keep the repository **private** and under the owner's own GitHub/Cloudflare/Supabase accounts.

## Privacy features

* Users can download their data (Settings → Privacy & data) and delete their account (password + typed confirmation; blocked while bookings are pending/accepted).
* Deleting an account erases personal data but keeps other people's bookings and reviews intact (anonymised).
* Private patient details are never deleted at that moment: they are kept for the admin-set retention period (Admin → Settings, 30–3650 days, default 365) and then purged.
