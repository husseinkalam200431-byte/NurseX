-- =====================================================================
-- NurseX — 0008 re-review of verified profiles
-- Owner decision: a verified nurse or agency that changes its name, bio/description or service rates
-- is NOT automatically trusted: the profile returns to "pending" (hidden from public search, no new
-- applications/bookings) until an administrator approves it again. Existing accepted bookings are unaffected.
-- Only real changes count: saving the form without editing these fields does not trigger a review.
-- =====================================================================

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
    elsif old.verification_status = 'verified'
      and (new.display_name, new.bio, new.hourly_rate_usd, new.shift_rate_usd, new.daily_rate_usd)
          is distinct from (old.display_name, old.bio, old.hourly_rate_usd, old.shift_rate_usd, old.daily_rate_usd) then
      new.verification_status := 'pending';   -- sensitive public content changed: needs a new admin review
      new.verified_at := null;
    end if;
  end if;
  return new;
end $$;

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
    elsif old.verification_status = 'verified'
      and (new.agency_name, new.description) is distinct from (old.agency_name, old.description) then
      new.verification_status := 'pending';   -- name/description changed: needs a new admin review
      new.verified_at := null;
    end if;
  else
    new.verification_status := 'unverified'; new.verified_at := null; new.featured_until := null; new.verification_note := null;
  end if;
  return new;
end $$;
