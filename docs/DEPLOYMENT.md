# Deploying NurseX (Vercel + Supabase)

> The demo will be hosted on **Cloudflare** — see `docs/CLOUDFLARE_DEMO.md`. This Vercel guide is kept as an alternative.

Nothing here publishes the site publicly by itself. The site is **noindex** until you set `NEXT_PUBLIC_ALLOW_INDEXING=true`. For a private preview, enable Vercel *Deployment Protection* (Project → Settings → Deployment Protection → Vercel Authentication) so only you can open it.

## A. Supabase (free plan is enough to start)
1. supabase.com → New project (region closest to Lebanon: an EU region, e.g. Frankfurt). Save the database password in a password manager.
2. SQL Editor → run, in order: `0001` … `0010` from `supabase/migrations/`. (Do **not** run the demo seed or `supabase/tests` on production.)
3. Project Settings → API: copy **Project URL** and the **anon public** key. The `service_role` key is never needed — never put it in the app or in chat.
4. Authentication → URL Configuration: Site URL = your Vercel/production URL; add `<URL>/auth/callback` to Redirect URLs.
5. Authentication → Providers → Email: keep "Confirm email" ON for production.
6. Authentication → SMTP: configure a real SMTP provider before launch (built-in sender is for testing only).
7. Create the first admin: register normally, then run `update public.profiles set role='admin' where id=(select id from auth.users where email='YOU@EXAMPLE.COM');`
8. Check Storage shows buckets `certificates` (private) and `avatars` (public).

## B. Vercel
1. Push the project to a **private** GitHub repository (never commit `.env.local`).
2. vercel.com → Add New Project → import the repo. Framework: Next.js (auto-detected). Root directory: the folder containing `package.json`.
3. Environment variables (Project → Settings → Environment Variables; enter them yourself, do not paste them to anyone):
   * `NEXT_PUBLIC_SUPABASE_URL`
   * `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   * `NEXT_PUBLIC_SITE_URL` (e.g. `https://nursex.example`)
   * `NEXT_PUBLIC_ALLOW_INDEXING` = `false` (until launch)
   * optional `NEXT_PUBLIC_CONTACT_EMAIL`
4. Deploy. Open the preview URL, register the admin account, test the flows.
5. Update Supabase Site URL / redirect URLs to the final domain.

## C. Launch day (only after your explicit approval)
1. Add your custom domain in Vercel and update `NEXT_PUBLIC_SITE_URL` + Supabase URLs.
2. Set `NEXT_PUBLIC_ALLOW_INDEXING=true`, redeploy, turn off Deployment Protection for Production.
3. Remove demo data if it was ever loaded: `select public.remove_demo_data();`

## D. Before every database change
Run `supabase/tests/run.sh` against a throwaway local PostgreSQL, then apply the migration to Supabase.
