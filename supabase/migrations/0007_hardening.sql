-- =====================================================================
-- NurseX — 0007 hardening (security audit, stage 1)
--   1. Direct bookings: the price always comes from the nurse's profile (clients could set their own).
--   2. Business dates use Lebanon time (Asia/Beirut) instead of the database server's UTC date.
--   3. Internal helper functions are no longer callable by anonymous visitors / ordinary users.
--   4. Database-level rate limit on the public contact form (the honeypot alone can be bypassed via the REST API).
--   5. Availability search helper: ids of public nurses who cannot take a given period.
-- Safe to run once, after 0001–0006.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 2. Lebanon "today"
-- ---------------------------------------------------------------------
create or replace function public.today_beirut()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Beirut')::date
$$;

-- ---------------------------------------------------------------------
-- 1 + 2. Bookings: server-side price, Beirut date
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
    if new.start_date < public.today_beirut() then
      raise exception 'start_in_past: start date cannot be in the past' using errcode = '23514';
    end if;
    new.status := 'pending'; new.responded_at := null; new.completed_at := null;
    new.commission_rate := 0; new.commission_usd := 0; new.case_id := null;
    new.rate_usd := null;            -- clients can never choose the price: it is taken from the nurse profile below
  end if;
  if new.rate_usd is null then
    new.rate_usd := case new.rate_unit when 'hour' then n.hourly_rate_usd when 'shift' then n.shift_rate_usd else n.daily_rate_usd end;
  end if;
  v_days := (new.end_date - new.start_date) + 1;
  new.total_usd := public.calc_total(new.rate_usd, new.rate_unit, v_days, public.shift_hours(new.shift, new.start_time, new.end_time));
  return new;
end $$;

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
    if new.start_date < public.today_beirut() then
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
  if b.start_date > public.today_beirut() then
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
-- 3. Lock down internal helpers.
--    Supabase grants EXECUTE on new functions to anon/authenticated by default.
--    Functions below are only needed inside triggers / SECURITY DEFINER code.
-- ---------------------------------------------------------------------
-- Only ever called from SECURITY DEFINER code → nobody needs direct access.
revoke execute on function public.nurse_owner_ids(uuid)                                       from public, anon, authenticated;
revoke execute on function public.nurse_has_conflict(uuid, date, date, public.shift_type, uuid) from public, anon, authenticated;
-- Called from invoker-rights triggers (run as the signed-in user) → authenticated only.
revoke execute on function public.case_owner(uuid)            from public, anon;
revoke execute on function public.case_is_open(uuid)          from public, anon;
revoke execute on function public.get_setting(text)           from public, anon;
revoke execute on function public.can_message(uuid, uuid)     from public, anon;
grant  execute on function public.case_owner(uuid), public.case_is_open(uuid),
                           public.get_setting(text), public.can_message(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------
-- 4. Contact form: DB-level throttle (works even if someone calls the REST API directly)
-- ---------------------------------------------------------------------
create or replace function public.contact_messages_throttle()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if (select count(*) from public.contact_messages where lower(email) = lower(new.email) and created_at > now() - interval '1 hour') >= 3 then
    raise exception 'rate_limited: too many messages from this address' using errcode = '54000';
  end if;
  if (select count(*) from public.contact_messages where created_at > now() - interval '1 minute') >= 30 then
    raise exception 'rate_limited: the contact form is busy, try again shortly' using errcode = '54000';
  end if;
  return new;
end $$;
drop trigger if exists trg_contact_throttle on public.contact_messages;
create trigger trg_contact_throttle before insert on public.contact_messages
  for each row execute function public.contact_messages_throttle();
create index if not exists contact_messages_created_idx on public.contact_messages(created_at desc);

-- ---------------------------------------------------------------------
-- 5. Availability search: ids of public nurses who cannot take the requested period
--    (not accepting bookings, or already holding an accepted booking that overlaps).
--    Returns ids only; the nurses page excludes them from its results.
-- ---------------------------------------------------------------------
create or replace function public.unavailable_nurse_ids(p_start date, p_end date, p_shift public.shift_type default 'flexible')
returns setof uuid language sql stable security definer set search_path = public as $$
  select n.id from public.nurse_profiles n
  where n.verification_status = 'verified' and n.is_published
    and (not n.accepting_bookings or public.nurse_has_conflict(n.id, p_start, coalesce(p_end, p_start), p_shift))
$$;
revoke execute on function public.unavailable_nurse_ids(date, date, public.shift_type) from public;
grant  execute on function public.unavailable_nurse_ids(date, date, public.shift_type) to anon, authenticated;
