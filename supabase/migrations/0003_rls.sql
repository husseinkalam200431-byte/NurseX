-- =====================================================================
-- NurseX — Row Level Security
-- Principles
--   • Every table has RLS enabled. No policy = no access.
--   • Public visitors only see verified providers and the *public-safe* view of open cases.
--   • Sensitive patient data lives in case_private_details and is released only to the
--     case owner, an administrator, or the nurse/agency with an accepted booking on that case.
--   • Cross-table checks use SECURITY DEFINER helpers to avoid recursive policies.
-- =====================================================================

alter table public.governorates          enable row level security;
alter table public.cities                enable row level security;
alter table public.specializations       enable row level security;
alter table public.profiles              enable row level security;
alter table public.patient_profiles      enable row level security;
alter table public.agency_profiles       enable row level security;
alter table public.agency_private        enable row level security;
alter table public.nurse_profiles        enable row level security;
alter table public.nurse_private         enable row level security;
alter table public.nurse_specializations enable row level security;
alter table public.nurse_availability    enable row level security;
alter table public.nursing_cases         enable row level security;
alter table public.case_private_details  enable row level security;
alter table public.applications          enable row level security;
alter table public.bookings              enable row level security;
alter table public.shifts                enable row level security;
alter table public.reviews               enable row level security;
alter table public.certificates          enable row level security;
alter table public.messages              enable row level security;
alter table public.notifications         enable row level security;
alter table public.reports               enable row level security;
alter table public.contact_messages      enable row level security;
alter table public.platform_settings     enable row level security;
alter table public.plans                 enable row level security;
alter table public.subscriptions         enable row level security;
alter table public.audit_log             enable row level security;

-- Helper: is the signed-in user an applicant/assignee on this case? (RLS-free to avoid recursion)
create or replace function public.is_case_participant(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active_user() and (
    exists (select 1 from public.applications a join public.nurse_profiles n on n.id = a.nurse_id
            where a.case_id = p_case and auth.uid() in (n.user_id, n.agency_id))
    or exists (select 1 from public.bookings b join public.nurse_profiles n on n.id = b.nurse_id
               where b.case_id = p_case and auth.uid() in (n.user_id, n.agency_id))
  )
$$;

create or replace function public.is_booking_patient(p_booking uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.bookings b where b.id = p_booking and b.patient_id = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Reference data: public read, admin write
-- ---------------------------------------------------------------------
create policy gov_read   on public.governorates    for select using (true);
create policy gov_admin  on public.governorates    for all    using (public.is_admin()) with check (public.is_admin());
create policy city_read  on public.cities          for select using (true);
create policy city_admin on public.cities          for all    using (public.is_admin()) with check (public.is_admin());
create policy spec_read  on public.specializations for select using (true);
create policy spec_admin on public.specializations for all    using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- profiles (private: own row or admin)
-- ---------------------------------------------------------------------
create policy profiles_select on public.profiles for select using (id = auth.uid() or public.is_admin());
create policy profiles_update on public.profiles for update using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

create policy patient_select on public.patient_profiles for select using (id = auth.uid() or public.is_admin());
create policy patient_insert on public.patient_profiles for insert with check (id = auth.uid());
create policy patient_update on public.patient_profiles for update using (id = auth.uid()) with check (id = auth.uid());

-- ---------------------------------------------------------------------
-- agencies
-- ---------------------------------------------------------------------
create policy agency_select on public.agency_profiles for select
  using (verification_status = 'verified' or id = auth.uid() or public.is_admin());
create policy agency_update on public.agency_profiles for update
  using (id = auth.uid() or public.is_admin()) with check (id = auth.uid() or public.is_admin());
create policy agency_private_all on public.agency_private for all
  using (agency_id = auth.uid() or public.is_admin()) with check (agency_id = auth.uid() or public.is_admin());

-- ---------------------------------------------------------------------
-- nurses
-- ---------------------------------------------------------------------
create policy nurse_select on public.nurse_profiles for select using (
  (verification_status = 'verified' and is_published)
  or user_id = auth.uid() or agency_id = auth.uid() or public.is_admin());
create policy nurse_insert_agency on public.nurse_profiles for insert with check (
  public.auth_role() = 'agency' and agency_id = auth.uid() and user_id is null);
create policy nurse_update on public.nurse_profiles for update
  using (user_id = auth.uid() or agency_id = auth.uid() or public.is_admin())
  with check (user_id = auth.uid() or agency_id = auth.uid() or public.is_admin());
create policy nurse_delete on public.nurse_profiles for delete using (
  (agency_id = auth.uid() and user_id is null and public.is_active_user()) or public.is_admin());

create policy nurse_private_all on public.nurse_private for all
  using (public.owns_nurse(nurse_id) or public.is_admin())
  with check (public.owns_nurse(nurse_id) or public.is_admin());

create policy nspec_select on public.nurse_specializations for select
  using (public.nurse_is_public(nurse_id) or public.owns_nurse(nurse_id) or public.is_admin());
create policy nspec_write on public.nurse_specializations for all
  using (public.owns_nurse(nurse_id)) with check (public.owns_nurse(nurse_id));

create policy navail_select on public.nurse_availability for select
  using (public.nurse_is_public(nurse_id) or public.owns_nurse(nurse_id) or public.is_admin());
create policy navail_write on public.nurse_availability for all
  using (public.owns_nurse(nurse_id)) with check (public.owns_nurse(nurse_id));

-- ---------------------------------------------------------------------
-- nursing cases: base table is NOT public. The public marketplace uses the open_cases view.
-- ---------------------------------------------------------------------
create policy cases_select on public.nursing_cases for select
  using (owner_id = auth.uid() or public.is_admin() or public.is_case_participant(id));
create policy cases_insert on public.nursing_cases for insert
  with check (owner_id = auth.uid() and public.is_active_user());
create policy cases_update on public.nursing_cases for update
  using ((owner_id = auth.uid() and public.is_active_user()) or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

create policy cpd_select on public.case_private_details for select using (public.can_view_case_private(case_id));
create policy cpd_insert on public.case_private_details for insert with check (public.owns_case(case_id));
create policy cpd_update on public.case_private_details for update
  using (public.owns_case(case_id) or public.is_admin()) with check (public.owns_case(case_id) or public.is_admin());

-- Public-safe projection of open cases: no owner id, no admin notes, no private details.
create or replace view public.open_cases as
select c.id, c.title, c.care_summary, c.specialization_id, c.patient_age_group, c.patient_gender,
       c.governorate_id, c.city_id, c.start_date, c.duration_days, c.shift, c.hours_per_day,
       c.budget_min_usd, c.budget_max_usd, c.price_unit, c.preferred_gender,
       c.owner_role, c.featured_until, c.created_at,
       case when c.owner_role = 'agency' then a.agency_name end as agency_name,
       case when c.owner_role = 'agency' then (a.verification_status = 'verified') end as agency_verified
from public.nursing_cases c
left join public.agency_profiles a on a.id = c.owner_id
where c.status = 'open';
grant select on public.open_cases to anon, authenticated;

-- ---------------------------------------------------------------------
-- applications / bookings / shifts
-- ---------------------------------------------------------------------
create policy app_select on public.applications for select
  using (public.owns_nurse(nurse_id) or public.owns_case(case_id) or public.is_admin());
create policy app_insert on public.applications for insert with check (public.owns_nurse(nurse_id));

create policy booking_select on public.bookings for select
  using (patient_id = auth.uid() or agency_id = auth.uid() or public.owns_nurse(nurse_id) or public.is_admin());
create policy booking_insert on public.bookings for insert
  with check (patient_id = auth.uid() and public.is_active_user());
create policy booking_admin_update on public.bookings for update using (public.is_admin()) with check (public.is_admin());

create policy shift_select on public.shifts for select
  using (public.owns_nurse(nurse_id) or public.is_booking_patient(booking_id) or public.is_admin());
create policy shift_admin on public.shifts for all using (public.is_admin()) with check (public.is_admin());

-- ---------------------------------------------------------------------
-- reviews: raw table is private; the public reads the nurse_reviews view (no patient ids)
-- ---------------------------------------------------------------------
create policy review_select on public.reviews for select
  using (patient_id = auth.uid() or public.owns_nurse(nurse_id) or public.is_admin());
create policy review_insert on public.reviews for insert
  with check (patient_id = auth.uid() and public.is_active_user());
create policy review_admin_delete on public.reviews for delete using (public.is_admin());

create or replace view public.nurse_reviews as
select r.id, r.nurse_id, r.reviewer_name, r.rating, r.comment, r.created_at
from public.reviews r
where public.nurse_is_public(r.nurse_id);
grant select on public.nurse_reviews to anon, authenticated;

-- ---------------------------------------------------------------------
-- certificates (private; files in a private bucket)
-- ---------------------------------------------------------------------
create policy cert_select on public.certificates for select using (public.owns_nurse(nurse_id) or public.is_admin());
create policy cert_insert on public.certificates for insert with check (public.owns_nurse(nurse_id));
create policy cert_update on public.certificates for update
  using (public.owns_nurse(nurse_id) or public.is_admin()) with check (public.owns_nurse(nurse_id) or public.is_admin());
create policy cert_delete on public.certificates for delete
  using ((public.owns_nurse(nurse_id) and status <> 'approved') or public.is_admin());

-- Public trust signal without exposing documents: number of approved certificates per public nurse.
create or replace view public.nurse_certificate_counts as
select c.nurse_id, count(*)::int as approved_count
from public.certificates c
where c.status = 'approved' and public.nurse_is_public(c.nurse_id)
group by c.nurse_id;
grant select on public.nurse_certificate_counts to anon, authenticated;

-- ---------------------------------------------------------------------
-- messages / notifications
-- ---------------------------------------------------------------------
create policy msg_select on public.messages for select using (sender_id = auth.uid() or recipient_id = auth.uid());
create policy msg_insert on public.messages for insert with check (sender_id = auth.uid() and public.is_active_user());
create policy msg_mark_read on public.messages for update using (recipient_id = auth.uid()) with check (recipient_id = auth.uid());

create policy notif_select on public.notifications for select using (user_id = auth.uid());
create policy notif_update on public.notifications for update using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy notif_delete on public.notifications for delete using (user_id = auth.uid());

-- Names of people you have a legitimate relationship with (no phone, no email, no ids beyond the user id)
create or replace view public.contacts as
select p.id, p.role,
  case p.role
    when 'nurse'  then coalesce((select n.display_name from public.nurse_profiles n where n.user_id = p.id), public.first_name(p.full_name))
    when 'agency' then coalesce((select a.agency_name from public.agency_profiles a where a.id = p.id), public.first_name(p.full_name))
    else public.first_name(p.full_name)
  end as display_name
from public.profiles p
where p.id = auth.uid() or public.can_message(auth.uid(), p.id) or public.is_admin();
grant select on public.contacts to authenticated;

-- ---------------------------------------------------------------------
-- reports, contact form, settings, billing architecture, audit
-- ---------------------------------------------------------------------
create policy report_insert on public.reports for insert with check (reporter_id = auth.uid() and public.is_active_user());
create policy report_select on public.reports for select using (reporter_id = auth.uid() or public.is_admin());
create policy report_admin_update on public.reports for update using (public.is_admin()) with check (public.is_admin());

create policy contact_insert on public.contact_messages for insert to anon, authenticated with check (true);
create policy contact_admin_select on public.contact_messages for select using (public.is_admin());
create policy contact_admin_update on public.contact_messages for update using (public.is_admin()) with check (public.is_admin());

create policy settings_admin on public.platform_settings for all using (public.is_admin()) with check (public.is_admin());

create policy plans_read on public.plans for select using (active or public.is_admin());
create policy plans_admin on public.plans for all using (public.is_admin()) with check (public.is_admin());

create policy subs_select on public.subscriptions for select using (user_id = auth.uid() or public.is_admin());
create policy subs_admin on public.subscriptions for all using (public.is_admin()) with check (public.is_admin());

create policy audit_admin_select on public.audit_log for select using (public.is_admin());

-- ---------------------------------------------------------------------
-- Defence in depth: anonymous visitors never write anything except the contact form.
-- ---------------------------------------------------------------------
revoke insert, update, delete, truncate on all tables in schema public from anon;
grant insert on public.contact_messages to anon;

-- ---------------------------------------------------------------------
-- Atomic case creation (SECURITY INVOKER → RLS and triggers still apply to the caller)
-- ---------------------------------------------------------------------
create or replace function public.create_nursing_case(p_case jsonb, p_private jsonb default '{}'::jsonb)
returns uuid language plpgsql security invoker set search_path = public as $$
declare v_id uuid;
begin
  insert into public.nursing_cases (
    owner_id, owner_role, title, care_summary, specialization_id, patient_age_group, patient_gender,
    governorate_id, city_id, start_date, duration_days, shift, hours_per_day,
    budget_min_usd, budget_max_usd, price_unit, preferred_gender)
  values (
    auth.uid(), 'patient', p_case ->> 'title', p_case ->> 'care_summary',
    nullif(p_case ->> 'specialization_id', '')::smallint, nullif(p_case ->> 'patient_age_group', ''), nullif(p_case ->> 'patient_gender', ''),
    (p_case ->> 'governorate_id')::smallint, nullif(p_case ->> 'city_id', '')::int,
    (p_case ->> 'start_date')::date, coalesce(nullif(p_case ->> 'duration_days', '')::smallint, 1),
    coalesce(nullif(p_case ->> 'shift', '')::public.shift_type, 'day'), nullif(p_case ->> 'hours_per_day', '')::smallint,
    nullif(p_case ->> 'budget_min_usd', '')::numeric, nullif(p_case ->> 'budget_max_usd', '')::numeric,
    coalesce(nullif(p_case ->> 'price_unit', '')::public.price_unit, 'day'),
    coalesce(nullif(p_case ->> 'preferred_gender', '')::public.gender_pref, 'any'))
  returning id into v_id;

  insert into public.case_private_details (case_id, patient_name, patient_age, condition, care_needs, medical_notes, address, contact_phone)
  values (v_id, nullif(p_private ->> 'patient_name', ''), nullif(p_private ->> 'patient_age', '')::smallint,
          nullif(p_private ->> 'condition', ''), nullif(p_private ->> 'care_needs', ''),
          nullif(p_private ->> 'medical_notes', ''), nullif(p_private ->> 'address', ''),
          nullif(p_private ->> 'contact_phone', ''));
  return v_id;
end $$;
revoke execute on function public.create_nursing_case(jsonb, jsonb) from public, anon;
grant execute on function public.create_nursing_case(jsonb, jsonb) to authenticated;
