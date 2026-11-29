-- =====================================================================
-- NurseX — 0009 privacy controls, account deletion/export, case editing
--   1. Admin-configurable retention for patient private (medical) details.
--   2. export_my_data()           — everything the signed-in user has provided, as JSON.
--   3. account_deletion_blockers() / delete_my_account()
--        • refused while bookings are pending/accepted (other people depend on them)
--        • personal data is erased/anonymised; bookings, reviews and counterpart records stay intact
--        • patient private details are NEVER deleted at that moment: the case is cancelled, access is
--          restricted to admins, and the details are purged only when the admin-set retention period ends
--        • if the account has no shared history at all it is removed completely
--   4. purge_case_private_details() — admin/scheduled job applying the retention period.
--   5. update_nursing_case()      — case owners can edit their case and its private details.
-- =====================================================================

alter table public.profiles add column if not exists deleted_at timestamptz;

insert into public.platform_settings (key, value) values
  ('retention_case_private_days', '365')   -- days a closed case's private details are kept before purge (admin-editable, 30–3650)
on conflict (key) do nothing;

create or replace function public.retention_days()
returns int language sql stable security definer set search_path = public as $$
  select least(3650, greatest(30, coalesce((select (value)::int from public.platform_settings where key = 'retention_case_private_days'), 365)))
$$;

-- Admin-only setter (validated, audited)
create or replace function public.set_retention_days(p_days int)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_days is null or p_days < 30 or p_days > 3650 then
    raise exception 'invalid_retention: must be between 30 and 3650 days' using errcode = '22023';
  end if;
  insert into public.platform_settings (key, value, updated_at) values ('retention_case_private_days', to_jsonb(p_days), now())
    on conflict (key) do update set value = excluded.value, updated_at = now();
  insert into public.audit_log (actor_id, action, target_type, details)
    values (auth.uid(), 'retention_days_changed', 'setting', jsonb_build_object('days', p_days));
end $$;

-- Nurses/agencies lose access to a case's private details once its owner account is deleted (admin keeps access for the retention period)
create or replace function public.can_view_case_private(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.nursing_cases c where c.id = p_case and c.owner_id = auth.uid())
      or exists (select 1 from public.bookings b
                 join public.nurse_profiles n on n.id = b.nurse_id
                 join public.nursing_cases c on c.id = b.case_id
                 join public.profiles o on o.id = c.owner_id
                 where b.case_id = p_case and b.status in ('accepted', 'completed')
                   and o.deleted_at is null
                   and auth.uid() in (n.user_id, n.agency_id))
$$;

-- ---------------------------------------------------------------------
-- 2. Data export
-- ---------------------------------------------------------------------
create or replace function public.export_my_data()
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  u uuid := auth.uid();
  v_nurses uuid[];
  v jsonb;
begin
  if u is null or not exists (select 1 from public.profiles where id = u and deleted_at is null) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select coalesce(array_agg(id), '{}') into v_nurses from public.nurse_profiles where user_id = u or agency_id = u;

  v := jsonb_build_object(
    'exported_at', now(),
    'notice', 'Personal data held by NurseX for this account. Other people''s personal data is not included; they appear only as anonymous ids.',
    'account', (select to_jsonb(p) from public.profiles p where p.id = u),
    'patient_profile', (select to_jsonb(x) from public.patient_profiles x where x.id = u),
    'agency_profile', (select to_jsonb(x) from public.agency_profiles x where x.id = u),
    'agency_private', (select to_jsonb(x) from public.agency_private x where x.agency_id = u),
    'nurse_profiles', coalesce((select jsonb_agg(to_jsonb(n)) from public.nurse_profiles n where n.id = any (v_nurses)), '[]'),
    'nurse_private', coalesce((select jsonb_agg(to_jsonb(x)) from public.nurse_private x where x.nurse_id = any (v_nurses)), '[]'),
    'certificates', coalesce((select jsonb_agg(to_jsonb(x)) from public.certificates x where x.nurse_id = any (v_nurses)), '[]'),
    'availability', coalesce((select jsonb_agg(to_jsonb(x)) from public.nurse_availability x where x.nurse_id = any (v_nurses)), '[]'),
    'cases', coalesce((select jsonb_agg(to_jsonb(c)) from public.nursing_cases c where c.owner_id = u), '[]'),
    'case_private_details', coalesce((select jsonb_agg(to_jsonb(d)) from public.case_private_details d join public.nursing_cases c on c.id = d.case_id where c.owner_id = u), '[]'),
    'applications', coalesce((select jsonb_agg(to_jsonb(a)) from public.applications a where a.nurse_id = any (v_nurses)), '[]'),
    'bookings', coalesce((select jsonb_agg(to_jsonb(b)) from public.bookings b where b.patient_id = u or b.nurse_id = any (v_nurses)), '[]'),
    'reviews', coalesce((select jsonb_agg(to_jsonb(r)) from public.reviews r where r.patient_id = u or r.nurse_id = any (v_nurses)), '[]'),
    'messages', coalesce((select jsonb_agg(to_jsonb(m) order by m.created_at) from public.messages m where m.sender_id = u or m.recipient_id = u), '[]'),
    'notifications', coalesce((select jsonb_agg(to_jsonb(n) order by n.created_at) from public.notifications n where n.user_id = u), '[]'),
    'reports_submitted', coalesce((select jsonb_agg(to_jsonb(r)) from public.reports r where r.reporter_id = u), '[]')
  );
  insert into public.audit_log (actor_id, action, target_type, target_id) values (u, 'data_exported', 'user', u::text);
  return v;
end $$;
revoke execute on function public.export_my_data() from public, anon;
grant  execute on function public.export_my_data() to authenticated;

-- ---------------------------------------------------------------------
-- 3. Account deletion
-- ---------------------------------------------------------------------
create or replace function public.account_deletion_blockers()
returns text[] language plpgsql stable security definer set search_path = public as $$
declare u uuid := auth.uid(); v text[] := '{}'; v_nurses uuid[];
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if exists (select 1 from public.profiles where id = u and role = 'admin') then v := v || 'admin_account'::text; end if;
  select coalesce(array_agg(id), '{}') into v_nurses from public.nurse_profiles where user_id = u or agency_id = u;
  if exists (select 1 from public.bookings b where b.status in ('pending', 'accepted') and (b.patient_id = u or b.nurse_id = any (v_nurses))) then
    v := v || 'active_bookings'::text;
  end if;
  return v;
end $$;
revoke execute on function public.account_deletion_blockers() from public, anon;
grant  execute on function public.account_deletion_blockers() to authenticated;

-- Returns {"mode": "removed" | "anonymised"}. Uploaded files (certificates, avatar) must be removed by the app beforehand.
create or replace function public.delete_my_account(p_confirm text)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  u uuid := auth.uid();
  v_nurses uuid[];
  v_history boolean;
  v_private boolean;
begin
  if u is null then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_confirm is distinct from 'DELETE' then raise exception 'confirmation_required' using errcode = '22023'; end if;
  if array_length(public.account_deletion_blockers(), 1) is not null then
    raise exception 'deletion_blocked: %', array_to_string(public.account_deletion_blockers(), ',') using errcode = '23514';
  end if;

  select coalesce(array_agg(id), '{}') into v_nurses from public.nurse_profiles where user_id = u or agency_id = u;
  v_history := exists (select 1 from public.bookings b where b.patient_id = u or b.nurse_id = any (v_nurses))
            or exists (select 1 from public.reviews r where r.patient_id = u or r.nurse_id = any (v_nurses));
  v_private := exists (select 1 from public.case_private_details d join public.nursing_cases c on c.id = d.case_id where c.owner_id = u);

  if not v_history and not v_private then
    -- Nothing shared with anyone else: remove the account and everything attached to it.
    insert into public.audit_log (actor_id, action, target_type, details) values (null, 'account_deleted', 'user', jsonb_build_object('mode', 'removed'));
    delete from auth.users where id = u;
    return jsonb_build_object('mode', 'removed');
  end if;

  -- Close what is still open (starts the retention clock for any private patient details)
  update public.nursing_cases set status = 'cancelled' where owner_id = u and status in ('pending_review', 'open');
  update public.applications set status = 'withdrawn' where nurse_id = any (v_nurses) and status = 'pending';
  update public.nurse_profiles set is_published = false, accepting_bookings = false where id = any (v_nurses);

  -- Erase personal data; keep the structural rows other users' records depend on
  update public.messages set body = '[message removed]' where sender_id = u;
  delete from public.notifications where user_id = u;
  delete from public.certificates where nurse_id = any (v_nurses);
  delete from public.nurse_private where nurse_id = any (v_nurses);
  delete from public.agency_private where agency_id = u;
  delete from public.nurse_availability where nurse_id = any (v_nurses);
  delete from public.patient_profiles where id = u;
  update public.nurse_profiles set display_name = 'Deleted nurse', headline = null, bio = null, education = null,
    avatar_url = null, gender = null, languages = '{}', hourly_rate_usd = null, shift_rate_usd = null, daily_rate_usd = null,
    verification_status = 'unverified', verification_note = null, verified_at = null, featured_until = null
    where id = any (v_nurses);
  update public.agency_profiles set agency_name = 'Deleted agency', description = null, logo_url = null,
    verification_status = 'unverified', verification_note = null, verified_at = null, featured_until = null
    where id = u;
  update public.reports set details = null where reporter_id = u;
  update public.profiles set full_name = 'Deleted user', phone = null, status = 'suspended', deleted_at = now() where id = u;

  -- Make the login unusable and free the e-mail address
  update auth.users set email = 'deleted-' || u::text || '@deleted.invalid', encrypted_password = '',
    raw_user_meta_data = '{}'::jsonb, updated_at = now() where id = u;
  delete from auth.identities where user_id = u;
  if to_regclass('auth.sessions') is not null then execute 'delete from auth.sessions where user_id = $1' using u; end if;
  if to_regclass('auth.refresh_tokens') is not null then execute 'delete from auth.refresh_tokens where user_id::text = $1::text' using u; end if;

  insert into public.audit_log (actor_id, action, target_type, details)
    values (null, 'account_deleted', 'user', jsonb_build_object('mode', 'anonymised', 'private_details_retained', v_private));
  return jsonb_build_object('mode', 'anonymised');
end $$;
revoke execute on function public.delete_my_account(text) from public, anon;
grant  execute on function public.delete_my_account(text) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Retention purge (admin button, or a scheduled job later: select public.purge_case_private_details();)
-- ---------------------------------------------------------------------
create or replace function public.purge_case_private_details(p_dry_run boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare
  v_days int := public.retention_days();
  v_cut timestamptz := now() - make_interval(days => public.retention_days());
  v_details int; v_shells int := 0; r record;
begin
  -- inside SECURITY DEFINER code current_user is the owner, so is_privileged_context() would always be true here.
  -- Signed-in users always have auth.uid(); only trusted server-side callers (scheduled job / service role) have none.
  if not (public.is_admin() or auth.uid() is null) then raise exception 'forbidden' using errcode = '42501'; end if;

  select count(*) into v_details from public.case_private_details d join public.nursing_cases c on c.id = d.case_id
    where c.status in ('completed', 'cancelled', 'rejected') and c.updated_at < v_cut;
  if not p_dry_run then
    delete from public.case_private_details d using public.nursing_cases c
      where c.id = d.case_id and c.status in ('completed', 'cancelled', 'rejected') and c.updated_at < v_cut;
    -- fully remove deleted-account shells that no longer hold any shared or private record
    for r in select p.id from public.profiles p
      where p.deleted_at is not null and p.deleted_at < v_cut
        and not exists (select 1 from public.bookings b where b.patient_id = p.id
                        or b.nurse_id in (select id from public.nurse_profiles where user_id = p.id or agency_id = p.id))
        and not exists (select 1 from public.case_private_details d join public.nursing_cases c on c.id = d.case_id where c.owner_id = p.id)
    loop
      delete from auth.users where id = r.id; v_shells := v_shells + 1;
    end loop;
    insert into public.audit_log (actor_id, action, target_type, details)
      values (auth.uid(), 'retention_purge', 'case_private_details', jsonb_build_object('retention_days', v_days, 'details_purged', v_details, 'shells_removed', v_shells));
  end if;
  return jsonb_build_object('retention_days', v_days, 'dry_run', p_dry_run, 'details_purged', v_details, 'shells_removed', v_shells);
end $$;
revoke execute on function public.purge_case_private_details(boolean) from public, anon;
grant  execute on function public.purge_case_private_details(boolean) to authenticated;

-- ---------------------------------------------------------------------
-- 5. Case editing (owner). Status rules and re-review of material edits are enforced by protect_case_columns().
-- ---------------------------------------------------------------------
create or replace function public.update_nursing_case(p_id uuid, p_case jsonb, p_private jsonb default '{}'::jsonb)
returns void language plpgsql security invoker set search_path = public as $$
declare v_old date; v_new date := (p_case ->> 'start_date')::date; n int;
begin
  select start_date into v_old from public.nursing_cases where id = p_id and owner_id = auth.uid();
  if not found then raise exception 'not_found' using errcode = 'P0002'; end if;
  if v_new is distinct from v_old and v_new < public.today_beirut() then
    raise exception 'start_in_past: start date cannot be in the past' using errcode = '23514';
  end if;

  update public.nursing_cases set
    title = p_case ->> 'title', care_summary = p_case ->> 'care_summary',
    specialization_id = nullif(p_case ->> 'specialization_id', '')::smallint,
    patient_age_group = nullif(p_case ->> 'patient_age_group', ''), patient_gender = nullif(p_case ->> 'patient_gender', ''),
    governorate_id = (p_case ->> 'governorate_id')::smallint, city_id = nullif(p_case ->> 'city_id', '')::int,
    start_date = v_new, duration_days = coalesce(nullif(p_case ->> 'duration_days', '')::smallint, 1),
    shift = coalesce(nullif(p_case ->> 'shift', '')::public.shift_type, 'day'), hours_per_day = nullif(p_case ->> 'hours_per_day', '')::smallint,
    budget_min_usd = nullif(p_case ->> 'budget_min_usd', '')::numeric, budget_max_usd = nullif(p_case ->> 'budget_max_usd', '')::numeric,
    price_unit = coalesce(nullif(p_case ->> 'price_unit', '')::public.price_unit, 'day'),
    preferred_gender = coalesce(nullif(p_case ->> 'preferred_gender', '')::public.gender_pref, 'any')
  where id = p_id and owner_id = auth.uid();
  get diagnostics n = row_count;
  if n = 0 then raise exception 'not_found' using errcode = 'P0002'; end if;

  insert into public.case_private_details (case_id, patient_name, patient_age, condition, care_needs, medical_notes, address, contact_phone)
  values (p_id, nullif(p_private ->> 'patient_name', ''), nullif(p_private ->> 'patient_age', '')::smallint,
          nullif(p_private ->> 'condition', ''), nullif(p_private ->> 'care_needs', ''),
          nullif(p_private ->> 'medical_notes', ''), nullif(p_private ->> 'address', ''), nullif(p_private ->> 'contact_phone', ''))
  on conflict (case_id) do update set patient_name = excluded.patient_name, patient_age = excluded.patient_age,
    condition = excluded.condition, care_needs = excluded.care_needs, medical_notes = excluded.medical_notes,
    address = excluded.address, contact_phone = excluded.contact_phone;
end $$;
revoke execute on function public.update_nursing_case(uuid, jsonb, jsonb) from public, anon;
grant  execute on function public.update_nursing_case(uuid, jsonb, jsonb) to authenticated;
