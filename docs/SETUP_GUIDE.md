# Setup guide — enabling the next test stage

## Part 1 — Allow package installs (so Claude can build and run the site)
Claude's workspace blocks outbound network access by default. Only these two hosts are needed:

| Host | Why |
|---|---|
| `registry.npmjs.org` | download the project's dependencies (Next.js, React, Supabase client, …) |
| `<your-test-project-ref>.supabase.co` | let the running test site talk to your **test** Supabase project |

Steps: open your Claude account's **Settings → network / code-execution access** (on a Team/Enterprise plan an organization owner must do this), choose the *allow package managers* option or add the hosts above as allowed domains, save, then **start a new chat** (a running chat may keep the old setting) and attach `nursex-stage1.zip` (or the latest zip) again.
Safety: allow only these hosts, not "all domains". Dependencies are mainstream, well-known packages; Claude will commit the lockfile so every install is reproducible. Nothing is deployed by this step.

## Part 2 — Create the separate TEST Supabase project (free)
1. Go to supabase.com → sign in → **New project**. Name: `nursex-test`. Region: an EU region (e.g. Frankfurt). Choose the **Free** plan. Set a database password and store it in a password manager (do not share it).
2. Wait ~2 minutes until the project is ready.
3. **SQL Editor → New query**: paste and run, one by one and in order, the files in `supabase/migrations/`: `0001` → `0010`. Each should end with "Success". Then run `supabase/seed/demo_data.sql` (test project only — it creates demo accounts, password `Demo#12345`).
4. **Project Settings → API**: you will see *Project URL* and the *anon / public* key. (Ignore the `service_role` key; never copy it anywhere.)
5. **Authentication → Sign In / Providers → Email**: turn **Confirm email OFF for this test project only** so test registrations work without e-mail delivery. (Production keeps it ON.)
6. **Authentication → URL Configuration**: Site URL `http://localhost:3000`; add Redirect URL `http://localhost:3000/auth/callback`.
7. **Storage**: confirm the buckets `certificates` (private) and `avatars` (public) exist.
8. Create `.env.local` in the project root yourself (never paste it in chat):
```
NEXT_PUBLIC_SUPABASE_URL=<Project URL>
NEXT_PUBLIC_SUPABASE_ANON_KEY=<anon public key>
NEXT_PUBLIC_SITE_URL=http://localhost:3000
NEXT_PUBLIC_ALLOW_INDEXING=false
```
When Claude runs the site in its workspace, tell Claude in the new chat that the test project is ready; the URL and anon key are public-by-design values, but the safest way is to add them in the chat's environment/secrets settings if available rather than typing them in a message. If you prefer, run the site on your own computer with `npm install && npm run dev` and send screenshots/error messages instead.
