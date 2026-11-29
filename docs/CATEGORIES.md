# Professional categories, document verification, supervision and scope rules

**Status: migration `0011` passed 43 new + 130 earlier checks on a disposable local PostgreSQL (synthetic data). It has not been run on Supabase, and none of the app screens below have been built or opened.**
See "What still requires testing" at the end.

## Legal basis and limits
Categories follow Lebanese Law No. 221/2021 (regulating the nursing profession): specialized nurse (ممرض متخصص), nurse (ممرض),
technical nurse (ممرض فني), nursing assistant (مساعد الممرض). The text was read from the Order of Nurses' published copy (OCR); a Lebanese
lawyer must confirm the exact wording. The law does **not** say which services each category may perform independently at home, so NurseX does not assume it.

* NurseX is **not** a licensing or regulatory authority. "Verified" means NurseX reviewed the submitted documents. It is not a government
  licence and not a guarantee of professional competence. This sentence is shown on profiles and in the nurse dashboard (`prof.disclaimer`).
* Independent home-care permissions are **UNSET** for every category (and every specialty) until confirmed in writing by a Lebanese lawyer,
  the Ministry of Public Health or the Order of Nurses. The database refuses to move a rule away from UNSET without a written source and a date.
* **Health aide (معاون صحي)** exists as a disabled category (`is_active = false`). It cannot be chosen, and no profile can use it.
* Professional categories are separate from clinical specializations (wound care, ICU, ...). They use different tables and different UI.

## What migration 0011 adds (additive only; nothing dropped)
| Object | Purpose |
|---|---|
| `professional_categories` | the four categories + disabled health aide; names (AR/EN), legal reference, jurisdiction, supervision rule |
| `nurse_profiles.category_id`, `suspended_at`, `suspension_reason` | category and suspension |
| `nurse_private.is_non_lebanese`, `eligibility_status`, `eligibility_note` | private nationality/eligibility state (never in public reads) |
| `certificates.kind` (wider list) + `document_number` | adds `mph_permit`, `order_registration`, `id_document`, `work_authorization` |
| `category_required_documents` | checklist per category: permit + Order registration + degree + ID (all four active categories) |
| `category_scope_rules` | category x specialty rule: unset / allowed / allowed_supervised / not_allowed, with source note and date |
| `supervision_arrangements` | supervised nurse -> supervisor (physician or nurse); admin approves |
| `verification_events` | history of submissions, approvals, rejections, suspensions, category/eligibility changes, lapsed documents |
| `platform_settings` | `require_complete_documents` (true), `enforce_supervision` (true) |

Rules enforced in the database:
* Admin can only set a profile to *verified* when it has an active category and every required document is approved and unexpired
  (and non-Lebanese eligibility is verified). Error code `verification_incomplete`.
* Changing category on a verified profile sends it back to review. Suspended profiles are forced offline and the owner cannot republish.
* Non-Lebanese: the user can declare it (cannot undo); eligibility starts *pending*; the profile is forced offline and cannot be booked until an admin verifies it.
* Applications and bookings: an explicit `not_allowed` rule blocks (`scope_not_allowed`); technical nurses and nursing assistants (or `allowed_supervised`)
  need an approved, in-date supervision arrangement of the right type (`supervision_required`). UNSET never blocks. Profiles with no category are not affected.
* Expired or removed required documents: `expire_professional_documents()` (admin or trusted server job) sends the profile back to review.
  It is not scheduled yet.
* Existing verified profiles without a category are NOT changed automatically. An admin can press one button
  (`admin_require_categories`) to send them back to review.

## App changes
Nurse dashboard: category chooser, required-documents checklist, blockers list, non-Lebanese declaration, supervision manager, suspension notice.
Certificates form: new document kinds and document number. Public: category shown on cards and profiles, category filter in search, profile shows the
review date and the disclaimer. Admin: Professionals tab (supervision queue, suspend/reinstate, eligibility, scope-rule editor, maintenance buttons);
verification cards show the category and what is still missing. Arabic and English texts: `prof` block, new error codes and notification types.

## Deliberately not built yet
* Enabling the health aide category or editing categories from the admin UI (change `is_active` in SQL once officially confirmed).
* Scheduling the document-expiry job (run it from the admin button, or schedule it at launch).
* Case-side "eligible categories" display (the database already enforces rules on applications and bookings).
* Email notifications about suspension/expiry (in-app notifications only).

## What still requires testing
1. Run the migration on the **test** Supabase project (after a backup/export). The local suite (`supabase/tests/run.sh`, 173 checks) passes; the real project has not been tried.
2. Build and type-check the app (`npm install`, `npx tsc --noEmit`, `next build`).
3. Open every new screen in Arabic and English at phone, tablet and desktop widths.
4. Legal review of: document list, wording of the disclaimer, supervision rules, the non-Lebanese pathway (Law 221 Art. 16).
