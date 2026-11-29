-- =====================================================================
-- NurseX — helper functions, business-rule triggers, RPCs
-- =====================================================================

-- ---------------------------------------------------------------------
-- Helpers
-- ---------------------------------------------------------------------
create or replace function public.auth_role()
returns public.user_role language sql stable security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid() and status = 'active'
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select role = 'admin' from public.profiles where id = auth.uid() and status = 'active'), false)
$$;

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;

-- True when running as the database owner / service role / inside a SECURITY DEFINER RPC.
create or replace function public.is_privileged_context()
returns boolean language sql stable as $$
  select current_user not in ('authenticated', 'anon')
$$;

create or replace function public.owns_nurse(p_nurse uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (
    select 1 from public.nurse_profiles n
    where n.id = p_nurse and (n.user_id = auth.uid() or n.agency_id = auth.uid())
  )
$$;

create or replace function public.nurse_owner_ids(p_nurse uuid)
returns setof uuid language sql stable security definer set search_path = public as $$
  select u from public.nurse_profiles n, unnest(array[n.user_id, n.agency_id]) as u
  where n.id = p_nurse and u is not null
$$;

create or replace function public.nurse_is_public(p_nurse uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.nurse_profiles n where n.id = p_nurse and n.verification_status = 'verified' and n.is_published)
$$;

create or replace function public.get_setting(p_key text)
returns jsonb language sql stable security definer set search_path = public as $$
  select value from public.platform_settings where key = p_key
$$;

create or replace function public.first_name(p_name text)
returns text language sql immutable as $$
  select split_part(trim(p_name), ' ', 1)
$$;

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------
-- Notifications (written only by triggers / definer functions)
-- ---------------------------------------------------------------------
create or replace function public.notify_users(p_users uuid[], p_type text, p_data jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare u uuid;
begin
  foreach u in array (select coalesce(array_agg(distinct x), '{}') from unnest(p_users) x where x is not null) loop
    if auth.uid() is not null and u = auth.uid() then continue; end if;
    insert into public.notifications (user_id, type, data) values (u, p_type, coalesce(p_data, '{}'::jsonb));
  end loop;
end $$;
revoke execute on function public.notify_users(uuid[], text, jsonb) from public, anon, authenticated;

-- ---------------------------------------------------------------------
-- Sign-up: create the profile + role-specific rows.
-- The role comes from client metadata, so it is whitelisted: 'admin' can never be self-assigned.
-- ---------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_role   public.user_role;
  v_name   text;
  v_phone  text;
  v_locale text;
  v_agency text;
begin
  v_role := case new.raw_user_meta_data ->> 'role'
              when 'nurse'  then 'nurse'::public.user_role
              when 'agency' then 'agency'::public.user_role
              else 'patient'::public.user_role end;
  v_name := left(trim(coalesce(nullif(new.raw_user_meta_data ->> 'full_name', ''), split_part(coalesce(new.email, 'user'), '@', 1))), 120);
  if char_length(v_name) < 2 then v_name := v_name || ' '; v_name := rpad(v_name, 2, 'x'); end if;
  v_phone := regexp_replace(coalesce(new.raw_user_meta_data ->> 'phone', ''), '[^0-9+]', '', 'g');
  if v_phone !~ '^\+?[0-9]{7,15}$' then v_phone := null; end if;
  v_locale := case when new.raw_user_meta_data ->> 'locale' = 'ar' then 'ar' else 'en' end;

  insert into public.profiles (id, role, full_name, phone, locale)
  values (new.id, v_role, v_name, v_phone, v_locale);

  if v_role = 'patient' then
    insert into public.patient_profiles (id) values (new.id);
  elsif v_role = 'agency' then
    v_agency := left(trim(coalesce(nullif(new.raw_user_meta_data ->> 'agency_name', ''), v_name)), 150);
    insert into public.agency_profiles (id, agency_name) values (new.id, v_agency);
    insert into public.agency_private (agency_id) values (new.id);
  elsif v_role = 'nurse' then
    insert into public.nurse_profiles (user_id, display_name) values (new.id, v_name);
  end if;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- nurse_private row follows every nurse profile
create or replace function public.nurse_private_row()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.nurse_private (nurse_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger trg_nurse_private_row after insert on public.nurse_profiles
  for each row execute function public.nurse_private_row();

-- updated_at
create trigger trg_profiles_touch before update on public.profiles for each row execute function public.touch_updated_at();
create trigger trg_agency_touch   before update on public.agency_profiles for each row execute function public.touch_updated_at();
create trigger trg_nurse_touch    before update on public.nurse_profiles for each row execute function public.touch_updated_at();
create trigger trg_cases_touch    before update on public.nursing_cases for each row execute function public.touch_updated_at();
create trigger trg_apps_touch     before update on public.applications for each row execute function public.touch_updated_at();
create trigger trg_bookings_touch before update on public.bookings for each row execute function public.touch_updated_at();
create trigger trg_reports_touch  before update on public.reports for each row execute function public.touch_updated_at();
create trigger trg_private_touch  before update on public.case_private_details for each row execute function public.touch_updated_at();

-- ---------------------------------------------------------------------
-- Column protection: privilege-sensitive fields cannot be changed by their owners
-- ---------------------------------------------------------------------
create or replace function public.protect_profile_columns()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() or public.is_admin() then return new; end if;
  if new.id <> old.id or new.role <> old.role or new.status <> old.status then
    raise exception 'insufficient_privilege: role and status can only be changed by an administrator' using errcode = '42501';
  end if;
  return new;
end $$;
create trigger trg_protect_profile before update on public.profiles
  for each row execute function public.protect_profile_columns();

create or replace function public.protect_nurse_columns()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() then return new; end if;
  if public.is_admin() then
    if tg_op = 'UPDATE' and new.verification_status = 'verified' and old.verification_status <> 'verified' then
      new.verified_at := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.verification_status := 'unverified'; new.verification_note := null; new.verified_at := null;
    new.featured_until := null; new.rating_avg := 0; new.rating_count := 0; new.completed_bookings := 0;
    new.is_published := false; new.user_id := null; new.agency_id := auth.uid();
  else
    new.user_id := old.user_id; new.agency_id := old.agency_id;
    new.featured_until := old.featured_until; new.verified_at := old.verified_at;
    new.verification_note := old.verification_note;
    new.rating_avg := old.rating_avg; new.rating_count := old.rating_count;
    new.completed_bookings := old.completed_bookings;
    if new.verification_status is distinct from old.verification_status then
      if old.verification_status in ('unverified', 'rejected') and new.verification_status = 'pending' then
        if not exists (select 1 from public.certificates c where c.nurse_id = new.id) then
          raise exception 'certificate_required: upload at least one certificate before requesting verification' using errcode = '23514';
        end if;
      else
        raise exception 'insufficient_privilege: verification status can only be changed by an administrator' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end $$;
create trigger trg_protect_nurse before insert or update on public.nurse_profiles
  for each row execute function public.protect_nurse_columns();

create or replace function public.protect_agency_columns()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() then return new; end if;
  if public.is_admin() then
    if tg_op = 'UPDATE' and new.verification_status = 'verified' and old.verification_status <> 'verified' then
      new.verified_at := now();
    end if;
    return new;
  end if;
  if tg_op = 'UPDATE' then
    new.id := old.id; new.featured_until := old.featured_until; new.verified_at := old.verified_at;
    new.verification_note := old.verification_note;
    if new.verification_status is distinct from old.verification_status then
      if old.verification_status in ('unverified', 'rejected') and new.verification_status = 'pending' then
        null;
      else
        raise exception 'insufficient_privilege: verification status can only be changed by an administrator' using errcode = '42501';
      end if;
    end if;
  else
    new.verification_status := 'unverified'; new.verified_at := null; new.featured_until := null; new.verification_note := null;
  end if;
  return new;
end $$;
create trigger trg_protect_agency before insert or update on public.agency_profiles
  for each row execute function public.protect_agency_columns();

-- Suspending an account takes its public presence offline.
create or replace function public.on_profile_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'suspended' and old.status <> 'suspended' then
    update public.nurse_profiles set is_published = false, accepting_bookings = false
      where user_id = new.id or agency_id = new.id;
    update public.nursing_cases set status = 'cancelled'
      where owner_id = new.id and status in ('pending_review', 'open');
  end if;
  return new;
end $$;
create trigger trg_profile_status after update of status on public.profiles
  for each row execute function public.on_profile_status_change();

-- ---------------------------------------------------------------------
-- Nursing cases
-- ---------------------------------------------------------------------
create or replace function public.protect_case_columns()
returns trigger language plpgsql as $$
declare v_role public.user_role; v_approval boolean;
begin
  if public.is_privileged_context() or public.is_admin() then return new; end if;
  v_approval := coalesce((public.get_setting('cases_require_approval'))::boolean, true);

  if tg_op = 'INSERT' then
    v_role := public.auth_role();
    if v_role not in ('patient', 'agency') then
      raise exception 'insufficient_privilege: only patients and agencies can publish cases' using errcode = '42501';
    end if;
    if new.start_date < current_date then
      raise exception 'start_in_past: start date cannot be in the past' using errcode = '23514';
    end if;
    new.owner_id := auth.uid(); new.owner_role := v_role;
    new.status := case when v_approval then 'pending_review' else 'open' end;
    new.admin_note := null; new.featured_until := null;
  else
    new.owner_id := old.owner_id; new.owner_role := old.owner_role;
    new.featured_until := old.featured_until; new.admin_note := old.admin_note;
    if new.status is distinct from old.status then
      if not (old.status in ('pending_review', 'open') and new.status = 'cancelled') then
        raise exception 'insufficient_privilege: this status change is not allowed' using errcode = '42501';
      end if;
    elsif old.status not in ('pending_review', 'open') then
      raise exception 'case_locked: this case can no longer be edited' using errcode = '42501';
    elsif old.status = 'open' and v_approval and
          (new.title, new.care_summary, new.governorate_id, new.city_id) is distinct from
          (old.title, old.care_summary, old.governorate_id, old.city_id) then
      new.status := 'pending_review';   -- material edits to a live case are re-reviewed
    end if;
  end if;
  return new;
end $$;
create trigger trg_protect_case before insert or update on public.nursing_cases
  for each row execute function public.protect_case_columns();

create or replace function public.notify_case_review()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if old.status = 'pending_review' and new.status in ('open', 'rejected') and public.is_admin() then
    perform public.notify_users(array[new.owner_id],
      case new.status when 'open' then 'case_approved' else 'case_rejected' end,
      jsonb_build_object('case_id', new.id, 'case_title', new.title, 'note', new.admin_note));
  end if;
  return new;
end $$;
create trigger trg_case_review after update of status on public.nursing_cases
  for each row execute function public.notify_case_review();

-- ---------------------------------------------------------------------
-- Pricing helpers
-- ---------------------------------------------------------------------
create or replace function public.calc_total(p_rate numeric, p_unit public.price_unit, p_days int, p_hours numeric)
returns numeric language sql immutable as $$
  select case
    when p_rate is null then null
    when p_unit = 'hour'  then round(p_rate * coalesce(p_hours, 12) * p_days, 2)
    when p_unit = 'total' then round(p_rate, 2)
    else round(p_rate * p_days, 2)    -- shift / day: one per calendar day
  end
$$;

create or replace function public.shift_hours(p_shift public.shift_type, p_start time, p_end time)
returns numeric language sql immutable as $$
  select case
    when p_start is not null and p_end is not null then
      case when p_end > p_start then extract(epoch from (p_end - p_start)) / 3600
           else extract(epoch from (p_end - p_start)) / 3600 + 24 end
    when p_shift = 'full_day' then 24
    else 12 end
$$;

-- ---------------------------------------------------------------------
-- Applications
-- ---------------------------------------------------------------------
-- RLS-free lookups so validation triggers see the real state, not only what the caller may read.
create or replace function public.case_is_open(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.nursing_cases where id = p_case and status = 'open')
$$;
create or replace function public.case_owner(p_case uuid)
returns uuid language sql stable security definer set search_path = public as $$
  select owner_id from public.nursing_cases where id = p_case
$$;

create or replace function public.applications_before_insert()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() then return new; end if;
  if not public.case_is_open(new.case_id) then
    raise exception 'case_closed: this case is not open for applications' using errcode = '23514';
  end if;
  if not public.nurse_is_public(new.nurse_id) then
    raise exception 'nurse_not_verified: only verified, published nurse profiles can apply' using errcode = '23514';
  end if;
  if public.case_owner(new.case_id) = auth.uid() then
    raise exception 'forbidden: you cannot apply to your own case' using errcode = '42501';
  end if;
  new.status := 'pending';
  return new;
end $$;
create trigger trg_applications_before_insert before insert on public.applications
  for each row execute function public.applications_before_insert();

create or replace function public.applications_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.nursing_cases; n public.nurse_profiles;
begin
  select * into c from public.nursing_cases where id = new.case_id;
  select * into n from public.nurse_profiles where id = new.nurse_id;
  perform public.notify_users(array[c.owner_id], 'application_received',
    jsonb_build_object('case_id', c.id, 'case_title', c.title, 'nurse_name', n.display_name));
  return new;
end $$;
create trigger trg_applications_after_insert after insert on public.applications
  for each row execute function public.applications_after_insert();

create or replace function public.applications_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare c public.nursing_cases;
begin
  if new.status is distinct from old.status and new.status in ('accepted', 'rejected') then
    select * into c from public.nursing_cases where id = new.case_id;
    perform public.notify_users(array(select public.nurse_owner_ids(new.nurse_id)),
      'application_' || new.status::text,
      jsonb_build_object('case_id', c.id, 'case_title', c.title));
  end if;
  return new;
end $$;
create trigger trg_applications_after_update after update on public.applications
  for each row execute function public.applications_after_update();

-- ---------------------------------------------------------------------
-- Bookings
-- ---------------------------------------------------------------------
create or replace function public.bookings_before_insert()
returns trigger language plpgsql as $$
declare n public.nurse_profiles; v_role public.user_role; v_days int;
begin
  select * into n from public.nurse_profiles where id = new.nurse_id;
  new.agency_id := n.agency_id;
  if not public.is_privileged_context() then
    v_role := public.auth_role();
    if v_role not in ('patient', 'agency') then
      raise exception 'insufficient_privilege: only patients and agencies can request bookings' using errcode = '42501';
    end if;
    if new.patient_id <> auth.uid() then
      raise exception 'forbidden' using errcode = '42501';
    end if;
    if n.id is null or n.verification_status <> 'verified' or not n.is_published or not n.accepting_bookings then
      raise exception 'nurse_unavailable: this nurse is not accepting bookings' using errcode = '23514';
    end if;
    if auth.uid() in (n.user_id, n.agency_id) then
      raise exception 'forbidden: you cannot book your own nurse' using errcode = '42501';
    end if;
    if new.start_date < current_date then
      raise exception 'start_in_past: start date cannot be in the past' using errcode = '23514';
    end if;
    new.status := 'pending'; new.responded_at := null; new.completed_at := null;
    new.commission_rate := 0; new.commission_usd := 0; new.case_id := null;
  end if;
  if new.rate_usd is null then
    new.rate_usd := case new.rate_unit when 'hour' then n.hourly_rate_usd when 'shift' then n.shift_rate_usd else n.daily_rate_usd end;
  end if;
  v_days := (new.end_date - new.start_date) + 1;
  new.total_usd := public.calc_total(new.rate_usd, new.rate_unit, v_days, public.shift_hours(new.shift, new.start_time, new.end_time));
  return new;
end $$;
create trigger trg_bookings_before_insert before insert on public.bookings
  for each row execute function public.bookings_before_insert();

create or replace function public.bookings_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'pending' then
    perform public.notify_users(array(select public.nurse_owner_ids(new.nurse_id)), 'booking_requested',
      jsonb_build_object('booking_id', new.id, 'start_date', new.start_date, 'end_date', new.end_date));
  end if;
  return new;
end $$;
create trigger trg_bookings_after_insert after insert on public.bookings
  for each row execute function public.bookings_after_insert();

create or replace function public.bookings_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_recipients uuid[];
begin
  if new.status is distinct from old.status then
    v_recipients := array[new.patient_id] || array(select public.nurse_owner_ids(new.nurse_id));
    perform public.notify_users(v_recipients, 'booking_' || new.status::text,
      jsonb_build_object('booking_id', new.id, 'start_date', new.start_date, 'end_date', new.end_date));
  end if;
  return new;
end $$;
create trigger trg_bookings_after_update after update on public.bookings
  for each row execute function public.bookings_after_update();

create or replace function public.nurse_has_conflict(p_nurse uuid, p_start date, p_end date, p_shift public.shift_type, p_exclude uuid default null)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.bookings b
    where b.nurse_id = p_nurse and b.status = 'accepted'
      and (p_exclude is null or b.id <> p_exclude)
      and b.start_date <= p_end and b.end_date >= p_start
      and (b.shift = p_shift or b.shift in ('full_day', 'flexible') or p_shift in ('full_day', 'flexible'))
  )
$$;

create or replace function public.generate_shifts(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings; d date; st time; et time; s timestamptz; e timestamptz;
begin
  select * into b from public.bookings where id = p_booking;
  delete from public.shifts where booking_id = p_booking and status = 'scheduled';
  for d in select g::date from generate_series(b.start_date, b.end_date, interval '1 day') g loop
    if b.start_time is not null and b.end_time is not null then st := b.start_time; et := b.end_time;
    elsif b.shift = 'night' then st := '20:00'; et := '08:00';
    elsif b.shift = 'full_day' then st := '00:00'; et := '00:00';
    else st := '08:00'; et := '20:00'; end if;
    s := (d + st) at time zone 'Asia/Beirut';
    e := (d + et) at time zone 'Asia/Beirut';
    if e <= s then e := e + interval '1 day'; end if;
    insert into public.shifts (booking_id, nurse_id, starts_at, ends_at) values (p_booking, b.nurse_id, s, e);
  end loop;
end $$;
revoke execute on function public.generate_shifts(uuid) from public, anon, authenticated;

-- Nurse (or their agency) answers a booking request
create or replace function public.respond_to_booking(p_booking uuid, p_accept boolean)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or not public.owns_nurse(b.nurse_id) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if b.status <> 'pending' then
    raise exception 'invalid_state: this booking has already been answered' using errcode = '23514';
  end if;
  if p_accept then
    if public.nurse_has_conflict(b.nurse_id, b.start_date, b.end_date, b.shift, b.id) then
      raise exception 'schedule_conflict: you already have an accepted booking in this period' using errcode = '23P01';
    end if;
    update public.bookings set status = 'accepted', responded_at = now() where id = b.id;
    perform public.generate_shifts(b.id);
  else
    update public.bookings set status = 'rejected', responded_at = now() where id = b.id;
  end if;
end $$;

create or replace function public.cancel_booking(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or not (b.patient_id = auth.uid() or public.owns_nurse(b.nurse_id)) or not public.is_active_user() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if b.status not in ('pending', 'accepted') then
    raise exception 'invalid_state: this booking can no longer be cancelled' using errcode = '23514';
  end if;
  update public.bookings set status = 'cancelled' where id = b.id;
  update public.shifts set status = 'cancelled' where booking_id = b.id and status = 'scheduled';
  if b.case_id is not null then
    update public.applications set status = 'withdrawn' where case_id = b.case_id and nurse_id = b.nurse_id;
    update public.nursing_cases set status = 'open' where id = b.case_id and status = 'assigned';
  end if;
end $$;

create or replace function public.complete_booking(p_booking uuid)
returns void language plpgsql security definer set search_path = public as $$
declare b public.bookings; v_rate numeric := 0;
begin
  select * into b from public.bookings where id = p_booking for update;
  if b.id is null or not (b.patient_id = auth.uid() or public.owns_nurse(b.nurse_id)) or not public.is_active_user() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if b.status <> 'accepted' then
    raise exception 'invalid_state: only accepted bookings can be completed' using errcode = '23514';
  end if;
  if b.start_date > current_date then
    raise exception 'too_early: the booking has not started yet' using errcode = '23514';
  end if;
  if coalesce((public.get_setting('commission_enabled'))::boolean, false) then
    v_rate := coalesce((public.get_setting('commission_rate'))::numeric, 0);
  end if;
  update public.bookings set status = 'completed', completed_at = now(),
    commission_rate = v_rate, commission_usd = round(coalesce(total_usd, 0) * v_rate, 2)
    where id = b.id;
  update public.shifts set status = case when starts_at <= now() then 'completed'::public.shift_status else 'cancelled'::public.shift_status end
    where booking_id = b.id and status = 'scheduled';
  update public.nurse_profiles set completed_bookings = completed_bookings + 1 where id = b.nurse_id;
  if b.case_id is not null then
    update public.nursing_cases set status = 'completed' where id = b.case_id and status = 'assigned';
  end if;
end $$;

-- ---------------------------------------------------------------------
-- Application decisions
-- ---------------------------------------------------------------------
create or replace function public.withdraw_application(p_application uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.applications;
begin
  select * into a from public.applications where id = p_application for update;
  if a.id is null or not public.owns_nurse(a.nurse_id) then raise exception 'forbidden' using errcode = '42501'; end if;
  if a.status <> 'pending' then raise exception 'invalid_state' using errcode = '23514'; end if;
  update public.applications set status = 'withdrawn' where id = a.id;
end $$;

create or replace function public.reject_application(p_application uuid)
returns void language plpgsql security definer set search_path = public as $$
declare a public.applications; c public.nursing_cases;
begin
  select * into a from public.applications where id = p_application for update;
  select * into c from public.nursing_cases where id = a.case_id;
  if a.id is null or c.owner_id <> auth.uid() or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  if a.status <> 'pending' then raise exception 'invalid_state' using errcode = '23514'; end if;
  update public.applications set status = 'rejected' where id = a.id;
end $$;

create or replace function public.make_booking_from_case(p_case public.nursing_cases, p_nurse uuid, p_rate numeric, p_unit public.price_unit)
returns uuid language plpgsql security definer set search_path = public as $$
declare n public.nurse_profiles; v_end date; v_id uuid; v_rate numeric; v_unit public.price_unit;
begin
  select * into n from public.nurse_profiles where id = p_nurse;
  v_end := p_case.start_date + (p_case.duration_days - 1);
  if public.nurse_has_conflict(p_nurse, p_case.start_date, v_end, p_case.shift) then
    raise exception 'schedule_conflict: this nurse already has an accepted booking in that period' using errcode = '23P01';
  end if;
  v_unit := coalesce(p_unit, p_case.price_unit);
  v_rate := coalesce(p_rate, case v_unit when 'hour' then n.hourly_rate_usd when 'shift' then n.shift_rate_usd else n.daily_rate_usd end);
  insert into public.bookings (patient_id, nurse_id, agency_id, case_id, status, start_date, end_date, shift, rate_usd, rate_unit, responded_at)
  values (p_case.owner_id, p_nurse, n.agency_id, p_case.id, 'accepted', p_case.start_date, v_end, p_case.shift, v_rate, v_unit, now())
  returning id into v_id;
  perform public.generate_shifts(v_id);
  update public.nursing_cases set status = 'assigned' where id = p_case.id;
  return v_id;
end $$;
revoke execute on function public.make_booking_from_case(public.nursing_cases, uuid, numeric, public.price_unit) from public, anon, authenticated;

create or replace function public.accept_application(p_application uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare a public.applications; c public.nursing_cases; v_booking uuid;
begin
  select * into a from public.applications where id = p_application for update;
  select * into c from public.nursing_cases where id = a.case_id for update;
  if a.id is null or c.owner_id <> auth.uid() or not public.is_active_user() then raise exception 'forbidden' using errcode = '42501'; end if;
  if a.status <> 'pending' or c.status <> 'open' then raise exception 'invalid_state: this application can no longer be accepted' using errcode = '23514'; end if;
  v_booking := public.make_booking_from_case(c, a.nurse_id, a.proposed_rate_usd, a.proposed_unit);
  update public.applications set status = 'accepted' where id = a.id;
  update public.applications set status = 'rejected' where case_id = c.id and id <> a.id and status = 'pending';
  return v_booking;
end $$;

-- Agency assigns one of its own nurses to a case it published
create or replace function public.assign_nurse_to_case(p_case uuid, p_nurse uuid)
returns uuid language plpgsql security definer set search_path = public as $$
declare c public.nursing_cases; n public.nurse_profiles; v_booking uuid;
begin
  select * into c from public.nursing_cases where id = p_case for update;
  select * into n from public.nurse_profiles where id = p_nurse;
  if c.id is null or c.owner_id <> auth.uid() or c.owner_role <> 'agency' or not public.is_active_user() then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  if n.id is null or n.agency_id is distinct from auth.uid() then
    raise exception 'forbidden: you can only assign nurses managed by your agency' using errcode = '42501';
  end if;
  if n.verification_status <> 'verified' then
    raise exception 'nurse_not_verified: the nurse must be verified before being assigned' using errcode = '23514';
  end if;
  if c.status <> 'open' then raise exception 'invalid_state: the case must be open' using errcode = '23514'; end if;
  v_booking := public.make_booking_from_case(c, p_nurse, null, null);
  update public.applications set status = 'rejected' where case_id = c.id and status = 'pending';
  return v_booking;
end $$;

-- ---------------------------------------------------------------------
-- Reviews
-- ---------------------------------------------------------------------
create or replace function public.recalc_nurse_rating(p_nurse uuid)
returns void language sql security definer set search_path = public as $$
  update public.nurse_profiles n set
    rating_count = coalesce(r.cnt, 0),
    rating_avg   = coalesce(round(r.avg_rating, 2), 0)
  from (select count(*) cnt, avg(rating) avg_rating from public.reviews where nurse_id = p_nurse) r
  where n.id = p_nurse
$$;
revoke execute on function public.recalc_nurse_rating(uuid) from public, anon, authenticated;

create or replace function public.reviews_before_insert()
returns trigger language plpgsql as $$
declare b public.bookings; v_name text;
begin
  select * into b from public.bookings where id = new.booking_id;
  if not public.is_privileged_context() then
    if b.id is null or b.patient_id <> auth.uid() or b.status <> 'completed' then
      raise exception 'forbidden: you can only review your own completed bookings' using errcode = '42501';
    end if;
  end if;
  new.patient_id := b.patient_id; new.nurse_id := b.nurse_id;
  select public.first_name(full_name) into v_name from public.profiles where id = b.patient_id;
  new.reviewer_name := coalesce(nullif(v_name, ''), 'Client');
  return new;
end $$;
create trigger trg_reviews_before_insert before insert on public.reviews
  for each row execute function public.reviews_before_insert();

create or replace function public.reviews_after_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'DELETE' then
    perform public.recalc_nurse_rating(old.nurse_id);
    return old;
  end if;
  perform public.recalc_nurse_rating(new.nurse_id);
  if tg_op = 'INSERT' then
    perform public.notify_users(array(select public.nurse_owner_ids(new.nurse_id)), 'review_received',
      jsonb_build_object('rating', new.rating));
  end if;
  return new;
end $$;
create trigger trg_reviews_after after insert or update or delete on public.reviews
  for each row execute function public.reviews_after_change();

-- ---------------------------------------------------------------------
-- Certificates & verification notifications
-- ---------------------------------------------------------------------
create or replace function public.protect_certificate_columns()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() then return new; end if;
  if public.is_admin() then
    if tg_op = 'UPDATE' then new.reviewed_by := auth.uid(); new.reviewed_at := now(); end if;
    return new;
  end if;
  if tg_op = 'INSERT' then
    new.status := 'pending'; new.review_note := null; new.reviewed_by := null; new.reviewed_at := null;
  else
    new.status := old.status; new.review_note := old.review_note; new.reviewed_by := old.reviewed_by;
    new.reviewed_at := old.reviewed_at; new.file_path := old.file_path; new.nurse_id := old.nurse_id;
  end if;
  return new;
end $$;
create trigger trg_protect_certificate before insert or update on public.certificates
  for each row execute function public.protect_certificate_columns();

create or replace function public.certificates_after_update()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status and new.status in ('approved', 'rejected') then
    perform public.notify_users(array(select public.nurse_owner_ids(new.nurse_id)),
      'certificate_' || new.status::text, jsonb_build_object('title', new.title, 'note', new.review_note));
  end if;
  return new;
end $$;
create trigger trg_certificates_after_update after update on public.certificates
  for each row execute function public.certificates_after_update();

create or replace function public.verification_notify()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.verification_status is distinct from old.verification_status
     and new.verification_status in ('verified', 'rejected') and public.is_admin() then
    perform public.notify_users(
      case tg_table_name when 'nurse_profiles' then array(select public.nurse_owner_ids(new.id)) else array[new.id] end,
      'profile_' || new.verification_status::text,
      jsonb_build_object('note', new.verification_note));
  end if;
  return new;
end $$;
create trigger trg_nurse_verification after update of verification_status on public.nurse_profiles
  for each row execute function public.verification_notify();
create trigger trg_agency_verification after update of verification_status on public.agency_profiles
  for each row execute function public.verification_notify();

-- ---------------------------------------------------------------------
-- Messaging
-- ---------------------------------------------------------------------
create or replace function public.can_message(a uuid, b uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select
    -- an existing booking between the two accounts
    exists (select 1 from public.bookings bk join public.nurse_profiles n on n.id = bk.nurse_id
            where (bk.patient_id = a and b in (n.user_id, n.agency_id)) or (bk.patient_id = b and a in (n.user_id, n.agency_id)))
    -- an application on a case owned by one of them
    or exists (select 1 from public.applications ap join public.nursing_cases c on c.id = ap.case_id
               join public.nurse_profiles n on n.id = ap.nurse_id
               where (c.owner_id = a and b in (n.user_id, n.agency_id)) or (c.owner_id = b and a in (n.user_id, n.agency_id)))
    -- a reply to someone who already wrote to you
    or exists (select 1 from public.messages m where m.sender_id = b and m.recipient_id = a)
    -- a patient / agency enquiring with a verified, published nurse
    or (exists (select 1 from public.profiles p where p.id = a and p.role in ('patient', 'agency') and p.status = 'active')
        and exists (select 1 from public.nurse_profiles n
                    where n.verification_status = 'verified' and n.is_published and b in (n.user_id, n.agency_id)))
$$;

create or replace function public.messages_before_insert()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() then return new; end if;
  if not public.can_message(new.sender_id, new.recipient_id) then
    raise exception 'forbidden: you cannot message this user' using errcode = '42501';
  end if;
  if (select count(*) from public.messages where sender_id = new.sender_id and created_at > now() - interval '1 day') >= 100 then
    raise exception 'rate_limited: daily message limit reached' using errcode = '54000';
  end if;
  new.read_at := null;
  return new;
end $$;
create trigger trg_messages_before_insert before insert on public.messages
  for each row execute function public.messages_before_insert();

create or replace function public.messages_after_insert()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_name text;
begin
  select public.first_name(full_name) into v_name from public.profiles where id = new.sender_id;
  -- collapse bursts: skip if there is already an unread message notification from this sender
  if not exists (select 1 from public.notifications
                 where user_id = new.recipient_id and type = 'new_message' and read_at is null
                   and data ->> 'sender_id' = new.sender_id::text) then
    insert into public.notifications (user_id, type, data)
    values (new.recipient_id, 'new_message', jsonb_build_object('sender_id', new.sender_id, 'sender_name', v_name));
  end if;
  return new;
end $$;
create trigger trg_messages_after_insert after insert on public.messages
  for each row execute function public.messages_after_insert();

-- Only read_at may change on messages and notifications
create or replace function public.only_read_at_changes()
returns trigger language plpgsql as $$
declare o jsonb := to_jsonb(old) - 'read_at'; n jsonb := to_jsonb(new) - 'read_at';
begin
  if public.is_privileged_context() then return new; end if;
  if o <> n then raise exception 'insufficient_privilege: only read status can be changed' using errcode = '42501'; end if;
  return new;
end $$;
create trigger trg_messages_readonly before update on public.messages
  for each row execute function public.only_read_at_changes();
create trigger trg_notifications_readonly before update on public.notifications
  for each row execute function public.only_read_at_changes();

-- ---------------------------------------------------------------------
-- Access to private case details
-- ---------------------------------------------------------------------
create or replace function public.can_view_case_private(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_admin()
      or exists (select 1 from public.nursing_cases c where c.id = p_case and c.owner_id = auth.uid())
      or exists (select 1 from public.bookings b join public.nurse_profiles n on n.id = b.nurse_id
                 where b.case_id = p_case and b.status in ('accepted', 'completed')
                   and auth.uid() in (n.user_id, n.agency_id))
$$;

create or replace function public.owns_case(p_case uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select public.is_active_user() and exists (select 1 from public.nursing_cases c where c.id = p_case and c.owner_id = auth.uid())
$$;

-- ---------------------------------------------------------------------
-- Smart matching
-- ---------------------------------------------------------------------
create or replace function public.match_nurses_for_case(p_case uuid, p_limit int default 12)
returns table (
  nurse_id uuid, display_name text, headline text, avatar_url text,
  rating_avg numeric, rating_count int, governorate_id smallint, city_id int,
  years_experience smallint, hourly_rate_usd numeric, shift_rate_usd numeric, daily_rate_usd numeric,
  score int, reasons text[]
) language plpgsql stable security definer set search_path = public as $$
declare c public.nursing_cases; v_end date;
begin
  select * into c from public.nursing_cases where id = p_case;
  if c.id is null or not (c.owner_id = auth.uid() or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  v_end := c.start_date + (c.duration_days - 1);

  return query
  with scored as (
    select n.*,
      (case when n.governorate_id = c.governorate_id then 30 else 0 end) as s_gov,
      (case when c.city_id is not null and n.city_id = c.city_id then 20 else 0 end) as s_city,
      (case when c.specialization_id is not null and exists (
          select 1 from public.nurse_specializations ns where ns.nurse_id = n.id and ns.specialization_id = c.specialization_id) then 25 else 0 end) as s_spec,
      (case when c.budget_max_usd is not null and (
          (c.price_unit = 'hour'  and n.hourly_rate_usd <= c.budget_max_usd) or
          (c.price_unit = 'shift' and n.shift_rate_usd  <= c.budget_max_usd) or
          (c.price_unit = 'day'   and n.daily_rate_usd  <= c.budget_max_usd)) then 10 else 0 end) as s_budget,
      round(n.rating_avg / 5 * 10)::int as s_rating,
      least(n.years_experience, 10) as s_exp
    from public.nurse_profiles n
    where n.verification_status = 'verified' and n.is_published and n.accepting_bookings
      and (c.preferred_gender = 'any' or n.gender = c.preferred_gender::text)
      and not public.nurse_has_conflict(n.id, c.start_date, v_end, c.shift)
  )
  select s.id, s.display_name, s.headline, s.avatar_url, s.rating_avg, s.rating_count, s.governorate_id, s.city_id,
         s.years_experience, s.hourly_rate_usd, s.shift_rate_usd, s.daily_rate_usd,
         (s.s_gov + s.s_city + s.s_spec + s.s_budget + s.s_rating + s.s_exp)::int as score,
         array_remove(array[
           case when s.s_city > 0 then 'same_city' end,
           case when s.s_gov > 0 and s.s_city = 0 then 'same_governorate' end,
           case when s.s_spec > 0 then 'specialization' end,
           case when s.s_budget > 0 then 'within_budget' end,
           case when s.rating_avg >= 4.5 and s.rating_count >= 3 then 'top_rated' end,
           case when s.years_experience >= 5 then 'experienced' end
         ], null) as reasons
  from scored s
  order by score desc, s.rating_avg desc, s.completed_bookings desc
  limit greatest(1, least(p_limit, 50));
end $$;

create or replace function public.recommended_cases_for_nurse(p_nurse uuid, p_limit int default 12)
returns table (case_id uuid, score int, reasons text[])
language plpgsql stable security definer set search_path = public as $$
declare n public.nurse_profiles;
begin
  select * into n from public.nurse_profiles where id = p_nurse;
  if n.id is null or not public.owns_nurse(p_nurse) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  return query
  select c.id,
    ((case when c.governorate_id = n.governorate_id then 30 else 0 end)
     + (case when c.city_id is not null and c.city_id = n.city_id then 20 else 0 end)
     + (case when c.specialization_id is not null and exists (select 1 from public.nurse_specializations ns where ns.nurse_id = n.id and ns.specialization_id = c.specialization_id) then 25 else 0 end)
     + (case when c.featured_until > now() then 5 else 0 end))::int as score,
    array_remove(array[
      case when c.city_id is not null and c.city_id = n.city_id then 'same_city'
           when c.governorate_id = n.governorate_id then 'same_governorate' end,
      case when c.specialization_id is not null and exists (select 1 from public.nurse_specializations ns where ns.nurse_id = n.id and ns.specialization_id = c.specialization_id) then 'specialization' end
    ], null)
  from public.nursing_cases c
  where c.status = 'open'
    and (c.preferred_gender = 'any' or c.preferred_gender::text = n.gender)
    and not exists (select 1 from public.applications a where a.case_id = c.id and a.nurse_id = n.id)
    and not public.nurse_has_conflict(n.id, c.start_date, c.start_date + (c.duration_days - 1), c.shift)
  order by 2 desc, c.created_at desc
  limit greatest(1, least(p_limit, 50));
end $$;

-- ---------------------------------------------------------------------
-- Admin audit trail
-- ---------------------------------------------------------------------
create or replace function public.audit_admin_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare j_old jsonb := to_jsonb(old); j_new jsonb := to_jsonb(new);
begin
  if public.is_admin() then
    insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), 'update', tg_table_name, j_new ->> 'id',
            jsonb_build_object('from', coalesce(j_old ->> 'verification_status', j_old ->> 'status'),
                               'to',   coalesce(j_new ->> 'verification_status', j_new ->> 'status')));
  end if;
  return new;
end $$;
create trigger trg_audit_nurse   after update on public.nurse_profiles   for each row execute function public.audit_admin_change();
create trigger trg_audit_agency  after update on public.agency_profiles  for each row execute function public.audit_admin_change();
create trigger trg_audit_cases   after update on public.nursing_cases    for each row execute function public.audit_admin_change();
create trigger trg_audit_certs   after update on public.certificates     for each row execute function public.audit_admin_change();
create trigger trg_audit_reports after update on public.reports         for each row execute function public.audit_admin_change();
create trigger trg_audit_profile after update on public.profiles         for each row execute function public.audit_admin_change();

-- ---------------------------------------------------------------------
-- Execute permissions on RPCs: signed-in users only
-- ---------------------------------------------------------------------
do $$
declare f text;
begin
  foreach f in array array[
    'respond_to_booking(uuid, boolean)', 'cancel_booking(uuid)', 'complete_booking(uuid)',
    'withdraw_application(uuid)', 'reject_application(uuid)', 'accept_application(uuid)',
    'assign_nurse_to_case(uuid, uuid)', 'match_nurses_for_case(uuid, int)', 'recommended_cases_for_nurse(uuid, int)'
  ] loop
    execute format('revoke execute on function public.%s from public, anon', f);
    execute format('grant execute on function public.%s to authenticated', f);
  end loop;
end $$;
