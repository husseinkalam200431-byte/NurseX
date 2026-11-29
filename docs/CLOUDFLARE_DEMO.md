# NurseX demo on Cloudflare + Supabase (private, not public)

Goal: a private demo you can open on your phone and show to chosen people. **Nothing is deployed yet.** Nothing will be deployed, made public or paid for without your explicit approval.

## Which Cloudflare option
Cloudflare now promotes a beta tool called *vinext* for Next.js. For a medical marketplace I recommend the more established **OpenNext adapter for Cloudflare Workers**. We can revisit vinext once it is stable.

## Plan (next chat, after package installs are allowed)
1. Install `@opennextjs/cloudflare` and `wrangler` (the only two additions), pin exact versions, commit the lockfile.
2. Activate the templates in `deploy/cloudflare/` (`wrangler.jsonc`, `open-next.config.ts`) and add the scripts `preview` and `deploy`.
3. Build and run locally with `opennextjs-cloudflare preview`; test every page and role against the **test** Supabase project.
4. Fix Workers-specific issues (middleware, server actions, image handling, file uploads, the data-export route).
5. **You** create the Cloudflare account/project and connect it; you enter the environment variables in Cloudflare's dashboard yourself.
6. Make the demo private (below), then you approve the first deployment.

## Keeping the demo private
* Recommended: **Cloudflare Access** (Zero Trust). Only e-mail addresses you list can open the site (one-time code by e-mail). Cloudflare's free Zero Trust plan covers up to 50 users, but it may ask for a payment method at sign-up. If it does, stop and tell me; do not enter a card unless you decide to.
* The site is also marked "noindex", so search engines ignore it. That hides it from Google, but anyone who has the link can still open it, so Access is the real protection.
* The demo uses **demo data only** (`supabase/seed/demo_data.sql`), never real patients.

## Things that may cost money (your decision; nothing is activated)
* Workers **free plan** limits the compressed app size (about 3 MiB) and CPU time. A Next.js app can exceed this. If the build is too big, the options are to slim the app or use the Workers Paid plan (about $5/month). I will report the result; you decide.
* Supabase free plan is enough for a demo (free projects pause after a week of inactivity).
* Custom domain and e-mail provider are postponed until launch.

## Values to set in Cloudflare (build and runtime), entered by you
`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `NEXT_PUBLIC_SITE_URL` (the demo address), `NEXT_PUBLIC_ALLOW_INDEXING=false`.
`NEXT_PUBLIC_*` values are baked in when the app is built, so they must exist in the build environment.
Once the demo address is known, add `<address>/auth/callback` to Supabase → Authentication → URL Configuration.
Never use the `service_role` key anywhere.

## Status
Written, **not tested**: nothing here has been run because packages cannot be installed in the current chat. Version numbers and settings must be re-checked against the official Cloudflare/OpenNext docs when installed.
