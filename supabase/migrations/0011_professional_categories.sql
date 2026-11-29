-- =====================================================================
-- NurseX — 0011 professional categories, document verification, supervision and scope rules
--
-- STATUS: written as a file only. NOT yet executed against any database (see docs/CATEGORIES.md).
--
-- Design rules (owner decisions):
--  * ADDITIVE ONLY. No table, column or row is dropped. The one constraint that is replaced
--    (certificates.kind) is replaced by a strictly wider list.
--  * Professional categories are a separate concept from clinical specializations.
--  * Independent home-care permissions start as UNSET for every category. An admin can only change a
--    rule away from UNSET by recording a written source (who confirmed it, when).
--  * "Verified" means NurseX reviewed the submitted documents. It is not a government licence and not a
--    guarantee of professional competence. NurseX is not a licensing or regulatory authority.
--  * Health aide (معاون صحي) exists but is DISABLED until its classification is officially confirmed.
--  * Non-Lebanese professionals stay pending and unavailable for booking until eligibility is verified.
--  * Existing profiles keep working. Profiles without a category are not touched automatically; an admin can
--    send them back to review in one action (admin_require_categories).
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Categories (Lebanese Law No. 221/2021) — a table, so the list is configurable and Lebanon-wide ready
-- ---------------------------------------------------------------------
create table public.professional_categories (
  id                   smallint primary key generated always as identity,
  code                 text not null unique check (code ~ '^[a-z][a-z0-9_]*$'),
  name_en              text not null,
  name_ar              text not null,
  description_en       text,
  description_ar       text,
  legal_basis          text,
  jurisdiction         text not null default 'LB',
  is_active            boolean not null default true,
  supervision_required boolean not null default false,
  supervisor_rule      text check (supervisor_rule in ('physician', 'nursing_professional')),
  sort_order           smallint not null default 0,
  created_at           timestamptz not null default now(),
  check (not supervision_required or supervisor_rule is not null)
);

insert into public.professional_categories
  (code, name_en, name_ar, legal_basis, is_active, supervision_required, supervisor_rule, sort_order) values
  ('specialized_nurse', 'Specialized nurse', 'ممرض متخصص', 'Law No. 221/2021, Art. 3-4', true,  false, null,                   1),
  ('nurse',             'Nurse',             'ممرض',        'Law No. 221/2021, Art. 5-7', true,  false, null,                   2),
  ('technical_nurse',   'Technical nurse',   'ممرض فني',    'Law No. 221/2021, Art. 8-10', true, true,  'physician',            3),
  ('nursing_assistant', 'Nursing assistant', 'مساعد الممرض', 'Law No. 221/2021, Art. 11-13', true, true, 'nursing_professional', 4),
  ('health_aide',       'Health aide',       'معاون صحي',   'Not defined in Law No. 221/2021 - classification NOT confirmed', false, false, null, 5);

-- ---------------------------------------------------------------------
-- 2. Documents: new kinds, document number, and a required-documents checklist per category
-- ---------------------------------------------------------------------
do $$
declare r record;
begin
  for r in select conname from pg_constraint
           where conrelid = 'public.certificates'::regclass and contype = 'c' and pg_get_constraintdef(oid) like '%kind%'
  loop
    execute format('alter table public.certificates drop constraint %I', r.conname);
  end loop;
end $$;
alter table public.certificates add constraint certificates_kind_check
  check (kind in ('license', 'degree', 'training', 'other', 'mph_permit', 'order_registration', 'id_document', 'work_authorization'));
alter table public.certificates add column if not exists document_number text check (char_length(document_number) <= 80);

create table public.category_required_documents (
  category_id smallint not null references public.professional_categories(id) on delete cascade,
  kind        text not null check (kind in ('mph_permit', 'order_registration', 'degree', 'id_document', 'license', 'training', 'other', 'work_authorization')),
  is_required boolean not null default true,
  primary key (category_id, kind)
);
-- Every active category: Ministry of Public Health practice permit + Order of Nurses registration + degree + ID.
insert into public.category_required_documents (category_id, kind)
select c.id, k.kind
from public.professional_categories c
cross join (values ('mph_permit'), ('order_registration'), ('degree'), ('id_document')) as k(kind)
where c.is_active;

-- ---------------------------------------------------------------------
-- 3. Profile columns (all nullable / defaulted: existing rows untouched)
-- ---------------------------------------------------------------------
alter table public.nurse_profiles
  add column if not exists category_id        smallint references public.professional_categories(id),
  add column if not exists suspended_at       timestamptz,
  add column if not exists suspension_reason  text check (char_length(suspension_reason) <= 500);
create index if not exists nurse_profiles_category_idx on public.nurse_profiles(category_id);

-- Nationality / eligibility are private (never exposed through the public nurse_profiles reads).
alter table public.nurse_private
  add column if not exists is_non_lebanese    boolean not null default false,
  add column if not exists eligibility_status text not null default 'not_required'
    check (eligibility_status in ('not_required', 'pending', 'verified', 'not_eligible')),
  add column if not exists eligibility_note   text check (char_length(eligibility_note) <= 500);

-- ---------------------------------------------------------------------
-- 4. Scope-of-practice rules (configurable; independent home care UNSET by default)
-- ---------------------------------------------------------------------
create table public.category_scope_rules (
  id                    bigint primary key generated always as identity,
  category_id           smallint not null references public.professional_categories(id) on delete cascade,
  specialization_id     smallint references public.specializations(id) on delete cascade,  -- null = the category's general rule
  independent_home_care text not null default 'unset'
    check (independent_home_care in ('unset', 'allowed', 'allowed_supervised', 'not_allowed')),
  source_note           text,
  confirmed_by          text,
  confirmed_on          date,
  updated_by            uuid references public.profiles(id) on delete set null,
  updated_at            timestamptz not null default now(),
  -- A rule can only leave UNSET with a written source and a confirmation date.
  check (independent_home_care = 'unset'
         or (char_length(trim(coalesce(source_note, ''))) >= 5 and confirmed_on is not null))
);
create unique index category_scope_rules_uq on public.category_scope_rules (category_id, coalesce(specialization_id, 0));

insert into public.category_scope_rules (category_id, specialization_id)
select c.id, null::smallint from public.professional_categories c where c.code <> 'health_aide'
union all
select c.id, s.id from public.professional_categories c cross join public.specializations s where c.code <> 'health_aide';

-- ---------------------------------------------------------------------
-- 5. Supervision arrangements and verification history
-- ---------------------------------------------------------------------
create table public.supervision_arrangements (
  id                   uuid primary key default gen_random_uuid(),
  nurse_id             uuid not null references public.nurse_profiles(id) on delete cascade,
  supervisor_type      text not null check (supervisor_type in ('physician', 'nurse')),
  supervisor_name      text not null check (char_length(supervisor_name) between 2 and 120),
  supervisor_license_ref text check (char_length(supervisor_license_ref) <= 80),
  starts_on            date,
  ends_on              date,
  status               text not null default 'pending' check (status in ('pending', 'approved', 'rejected', 'ended')),
  review_note          text check (char_length(review_note) <= 500),
  reviewed_by          uuid references public.profiles(id) on delete set null,
  reviewed_at          timestamptz,
  created_at           timestamptz not null default now(),
  check (ends_on is null or starts_on is null or ends_on >= starts_on)
);
create index supervision_nurse_idx on public.supervision_arrangements(nurse_id, status);

create table public.verification_events (
  id         bigint primary key generated always as identity,
  nurse_id   uuid not null references public.nurse_profiles(id) on delete cascade,
  actor_id   uuid references public.profiles(id) on delete set null,
  action     text not null check (action in ('submitted', 'approved', 'rejected', 'rereview', 'suspended', 'reinstated',
                                              'category_changed', 'eligibility_changed', 'documents_lapsed')),
  note       text,
  created_at timestamptz not null default now()
);
create index verification_events_nurse_idx on public.verification_events(nurse_id, created_at desc);

-- Platform settings (admin can change; existing settings untouched)
insert into public.platform_settings (key, value) values
  ('require_complete_documents', 'true'::jsonb),   -- an admin can only verify when category + required documents are approved
  ('enforce_supervision',        'true'::jsonb)    -- supervised categories need an approved supervision arrangement
on conflict (key) do nothing;

-- ---------------------------------------------------------------------
-- 6. Helper functions
-- ---------------------------------------------------------------------
create or replace function public.has_valid_document(p_nurse uuid, p_kind text)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.certificates c
    where c.nurse_id = p_nurse and c.kind = p_kind and c.status = 'approved'
      and (c.expires_on is null or c.expires_on >= public.today_beirut())
  )
$$;
revoke execute on function public.has_valid_document(uuid, text) from public, anon, authenticated;

create or replace function public.nurse_eligible(p_nurse uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select coalesce((select p.eligibility_status from public.nurse_private p where p.nurse_id = p_nurse), 'not_required')
         in ('not_required', 'verified')
$$;
revoke execute on function public.nurse_eligible(uuid) from public, anon;
grant execute on function public.nurse_eligible(uuid) to authenticated;

-- Public visibility now also excludes suspended profiles and profiles whose legal eligibility is not cleared.
create or replace function public.nurse_is_public(p_nurse uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.nurse_profiles n
    where n.id = p_nurse and n.verification_status = 'verified' and n.is_published and n.suspended_at is null
  ) and public.nurse_eligible(p_nurse)
$$;

-- List of reasons a profile cannot be verified yet: 'category', 'document:<kind>', 'eligibility', 'suspended'.
-- Callable by the owner/managing agency, by admins, or by a trusted server job (no signed-in user).
create or replace function public.nurse_verification_blockers(p_nurse uuid, p_category smallint default null)
returns text[] language plpgsql stable security definer set search_path = public as $$
declare v text[] := '{}'; k text; cat smallint; susp timestamptz; nonleb boolean;
begin
  if auth.uid() is not null and not (public.owns_nurse(p_nurse) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select n.category_id, n.suspended_at into cat, susp from public.nurse_profiles n where n.id = p_nurse;
  cat := coalesce(p_category, cat);
  if susp is not null then v := array_append(v, 'suspended'); end if;
  if cat is null or not exists (select 1 from public.professional_categories c where c.id = cat and c.is_active) then
    return array_append(v, 'category');
  end if;
  for k in select r.kind from public.category_required_documents r where r.category_id = cat and r.is_required order by r.kind loop
    if not public.has_valid_document(p_nurse, k) then v := array_append(v, 'document:' || k); end if;
  end loop;
  select coalesce(p.is_non_lebanese, false) into nonleb from public.nurse_private p where p.nurse_id = p_nurse;
  if coalesce(nonleb, false) and not public.has_valid_document(p_nurse, 'work_authorization') then
    v := array_append(v, 'document:work_authorization');
  end if;
  if not public.nurse_eligible(p_nurse) then v := array_append(v, 'eligibility'); end if;
  return v;
end $$;
revoke execute on function public.nurse_verification_blockers(uuid, smallint) from public, anon;
grant execute on function public.nurse_verification_blockers(uuid, smallint) to authenticated;

-- Checklist rows for the UI: each required document and where it stands.
create or replace function public.nurse_document_checklist(p_nurse uuid)
returns table (kind text, status text)
language plpgsql stable security definer set search_path = public as $$
declare cat smallint; nonleb boolean; k text;
begin
  if not (public.owns_nurse(p_nurse) or public.is_admin()) then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  select n.category_id into cat from public.nurse_profiles n where n.id = p_nurse;
  select coalesce(p.is_non_lebanese, false) into nonleb from public.nurse_private p where p.nurse_id = p_nurse;
  for k in
    select r.kind from public.category_required_documents r where r.category_id = cat and r.is_required
    union
    select 'work_authorization' where coalesce(nonleb, false)
  loop
    kind := k;
    status := case
      when public.has_valid_document(p_nurse, k) then 'approved'
      when exists (select 1 from public.certificates c where c.nurse_id = p_nurse and c.kind = k and c.status = 'pending') then 'pending'
      when exists (select 1 from public.certificates c where c.nurse_id = p_nurse and c.kind = k and c.status = 'approved'
                   and c.expires_on < public.today_beirut()) then 'expired'
      when exists (select 1 from public.certificates c where c.nurse_id = p_nurse and c.kind = k and c.status = 'rejected') then 'rejected'
      else 'missing' end;
    return next;
  end loop;
end $$;
revoke execute on function public.nurse_document_checklist(uuid) from public, anon;
grant execute on function public.nurse_document_checklist(uuid) to authenticated;

create or replace function public.has_approved_supervision(p_nurse uuid)
returns boolean language sql stable security definer set search_path = public as $$
  select exists (
    select 1
    from public.supervision_arrangements s
    join public.nurse_profiles n on n.id = s.nurse_id
    join public.professional_categories c on c.id = n.category_id
    where s.nurse_id = p_nurse and s.status = 'approved'
      and (s.starts_on is null or s.starts_on <= public.today_beirut())
      and (s.ends_on is null or s.ends_on >= public.today_beirut())
      and (c.supervisor_rule is null
           or (c.supervisor_rule = 'physician' and s.supervisor_type = 'physician')
           or (c.supervisor_rule = 'nursing_professional' and s.supervisor_type = 'nurse'))
  )
$$;
revoke execute on function public.has_approved_supervision(uuid) from public, anon, authenticated;

-- Most restrictive applicable rule: not_allowed > allowed_supervised > allowed > unset.
create or replace function public.category_scope(p_category smallint, p_spec smallint)
returns text language sql stable security definer set search_path = public as $$
  select coalesce((
    select r.independent_home_care
    from public.category_scope_rules r
    where r.category_id = p_category and (r.specialization_id = p_spec or r.specialization_id is null)
    order by case r.independent_home_care when 'not_allowed' then 1 when 'allowed_supervised' then 2 when 'allowed' then 3 else 4 end
    limit 1
  ), 'unset')
$$;
grant execute on function public.category_scope(smallint, smallint) to anon, authenticated;

create or replace function public.case_specialization(p_case uuid)
returns smallint language sql stable security definer set search_path = public as $$
  select c.specialization_id from public.nursing_cases c where c.id = p_case
$$;
revoke execute on function public.case_specialization(uuid) from public, anon;
grant execute on function public.case_specialization(uuid) to authenticated;

-- Returns null when the nurse may take the work, otherwise an error code. UNSET never blocks: it means "no determination".
create or replace function public.professional_scope_error(p_nurse uuid, p_spec smallint)
returns text language plpgsql stable security definer set search_path = public as $$
declare n public.nurse_profiles; sup boolean; scope text; enforce boolean;
begin
  select * into n from public.nurse_profiles where id = p_nurse;
  if n.id is null or n.category_id is null then return null; end if;      -- legacy profile without a category: not enforced
  select c.supervision_required into sup from public.professional_categories c where c.id = n.category_id;
  scope := public.category_scope(n.category_id, p_spec);
  if scope = 'not_allowed' then return 'scope_not_allowed'; end if;
  enforce := coalesce(public.get_setting('enforce_supervision') = 'true'::jsonb, true);
  if enforce and (coalesce(sup, false) or scope = 'allowed_supervised') and not public.has_approved_supervision(p_nurse) then
    return 'supervision_required';
  end if;
  return null;
end $$;
revoke execute on function public.professional_scope_error(uuid, smallint) from public, anon;
grant execute on function public.professional_scope_error(uuid, smallint) to authenticated;

-- ---------------------------------------------------------------------
-- 7. Triggers
-- ---------------------------------------------------------------------
-- 7a. nurse_profiles: category, suspension and publish rules. Runs AFTER trg_protect_nurse (name sorts later).
create or replace function public.protect_nurse_professional()
returns trigger language plpgsql as $$
declare blockers text[];
begin
  if public.is_privileged_context() then return new; end if;

  if public.is_admin() then
    if tg_op = 'UPDATE' and new.verification_status = 'verified' and old.verification_status <> 'verified'
       and coalesce(public.get_setting('require_complete_documents') = 'true'::jsonb, true) then
      blockers := public.nurse_verification_blockers(new.id, new.category_id);
      if coalesce(array_length(blockers, 1), 0) > 0 then
        raise exception 'verification_incomplete: %', array_to_string(blockers, ', ') using errcode = '23514';
      end if;
    end if;
    return new;
  end if;

  if new.category_id is not null
     and (tg_op = 'INSERT' or new.category_id is distinct from old.category_id)
     and not exists (select 1 from public.professional_categories c where c.id = new.category_id and c.is_active) then
    raise exception 'category_invalid: this professional category is not available' using errcode = '23514';
  end if;

  if tg_op = 'INSERT' then
    new.suspended_at := null; new.suspension_reason := null;
  else
    new.suspended_at := old.suspended_at; new.suspension_reason := old.suspension_reason;
    if new.category_id is distinct from old.category_id and old.verification_status = 'verified' then
      new.verification_status := 'pending';   -- a changed category must be reviewed again
      new.verified_at := null;
    end if;
  end if;

  if new.suspended_at is not null or not public.nurse_eligible(new.id) then
    new.is_published := false;
  end if;
  return new;
end $$;
create trigger trg_protect_nurse_professional before insert or update on public.nurse_profiles
  for each row execute function public.protect_nurse_professional();

-- 7b. nurse_profiles: history of what happened (who, what, when)
create or replace function public.nurse_profile_events()
returns trigger language plpgsql security definer set search_path = public as $$
declare v_override text := nullif(current_setting('nursex.event', true), '');
begin
  if new.verification_status is distinct from old.verification_status then
    insert into public.verification_events (nurse_id, actor_id, action, note)
    values (new.id, auth.uid(),
      coalesce(v_override, case
        when new.verification_status = 'verified' then 'approved'
        when new.verification_status = 'rejected' then 'rejected'
        when new.verification_status = 'pending' and old.verification_status in ('unverified', 'rejected') then 'submitted'
        else 'rereview' end),
      new.verification_note);
  end if;
  if new.suspended_at is distinct from old.suspended_at then
    insert into public.verification_events (nurse_id, actor_id, action, note)
    values (new.id, auth.uid(), case when new.suspended_at is not null then 'suspended' else 'reinstated' end,
            coalesce(new.suspension_reason, old.suspension_reason));
  end if;
  if new.category_id is distinct from old.category_id then
    insert into public.verification_events (nurse_id, actor_id, action, note)
    values (new.id, auth.uid(), 'category_changed', format('%s -> %s', old.category_id, new.category_id));
  end if;
  return new;
end $$;
create trigger trg_nurse_events after update on public.nurse_profiles
  for each row execute function public.nurse_profile_events();

-- 7c. nurse_private: only an admin can change eligibility; declaring "non-Lebanese" starts as pending.
create or replace function public.protect_nurse_private()
returns trigger language plpgsql as $$
begin
  if public.is_privileged_context() or public.is_admin() then return new; end if;
  if tg_op = 'INSERT' then
    new.eligibility_note := null;
    new.eligibility_status := case when new.is_non_lebanese then 'pending' else 'not_required' end;
  else
    new.eligibility_status := old.eligibility_status;
    new.eligibility_note := old.eligibility_note;
    if new.is_non_lebanese is distinct from old.is_non_lebanese then
      if old.is_non_lebanese then
        raise exception 'insufficient_privilege: only an administrator can change this' using errcode = '42501';
      end if;
      new.eligibility_status := 'pending';
    end if;
  end if;
  return new;
end $$;
create trigger trg_protect_nurse_private before insert or update on public.nurse_private
  for each row execute function public.protect_nurse_private();

create or replace function public.nurse_private_after()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.eligibility_status is distinct from old.eligibility_status then
    insert into public.verification_events (nurse_id, actor_id, action, note)
    values (new.nurse_id, auth.uid(), 'eligibility_changed', new.eligibility_status);
  end if;
  if new.eligibility_status not in ('not_required', 'verified') then
    update public.nurse_profiles set is_published = false where id = new.nurse_id and is_published;
  end if;
  return new;
end $$;
create trigger trg_nurse_private_after after insert or update on public.nurse_private
  for each row execute function public.nurse_private_after();

-- 7d. supervision arrangements: owners can only request or end; admins approve or reject
create or replace function public.protect_supervision_columns()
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
    if new.status is distinct from old.status and new.status <> 'ended' then
      raise exception 'insufficient_privilege: only an administrator can approve or reject' using errcode = '42501';
    end if;
    new.nurse_id := old.nurse_id; new.supervisor_type := old.supervisor_type; new.supervisor_name := old.supervisor_name;
    new.supervisor_license_ref := old.supervisor_license_ref; new.starts_on := old.starts_on; new.ends_on := old.ends_on;
    new.review_note := old.review_note; new.reviewed_by := old.reviewed_by; new.reviewed_at := old.reviewed_at;
  end if;
  return new;
end $$;
create trigger trg_protect_supervision before insert or update on public.supervision_arrangements
  for each row execute function public.protect_supervision_columns();

-- 7e. scope enforcement on applications and bookings (checked at request time)
create or replace function public.applications_scope_check()
returns trigger language plpgsql as $$
declare e text;
begin
  if public.is_privileged_context() then return new; end if;
  e := public.professional_scope_error(new.nurse_id, public.case_specialization(new.case_id));
  if e = 'scope_not_allowed' then
    raise exception 'scope_not_allowed: this professional category is not permitted to take this type of work' using errcode = '23514';
  elsif e = 'supervision_required' then
    raise exception 'supervision_required: an approved supervision arrangement is required' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger trg_applications_scope before insert on public.applications
  for each row execute function public.applications_scope_check();

create or replace function public.bookings_professional_check()
returns trigger language plpgsql as $$
declare e text;
begin
  if public.is_privileged_context() then return new; end if;
  if not public.nurse_eligible(new.nurse_id)
     or exists (select 1 from public.nurse_profiles n where n.id = new.nurse_id and n.suspended_at is not null) then
    raise exception 'nurse_unavailable: this nurse is not accepting bookings' using errcode = '23514';
  end if;
  e := public.professional_scope_error(new.nurse_id, null);
  if e = 'scope_not_allowed' then
    raise exception 'scope_not_allowed: this professional category is not permitted to take this type of work' using errcode = '23514';
  elsif e = 'supervision_required' then
    raise exception 'supervision_required: an approved supervision arrangement is required' using errcode = '23514';
  end if;
  return new;
end $$;
create trigger trg_bookings_professional before insert on public.bookings
  for each row execute function public.bookings_professional_check();

-- 7f. config tables: change history for admins
create or replace function public.audit_config_change()
returns trigger language plpgsql security definer set search_path = public as $$
declare j jsonb := case when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end;
begin
  if public.is_admin() then
    insert into public.audit_log (actor_id, action, target_type, target_id, details)
    values (auth.uid(), lower(tg_op), tg_table_name, coalesce(j ->> 'id', (j ->> 'category_id') || ':' || (j ->> 'kind')), j);
  end if;
  return case when tg_op = 'DELETE' then old else new end;
end $$;
create trigger trg_audit_categories after insert or update or delete on public.professional_categories
  for each row execute function public.audit_config_change();
create trigger trg_audit_scope_rules after insert or update or delete on public.category_scope_rules
  for each row execute function public.audit_config_change();
create trigger trg_audit_required_docs after insert or update or delete on public.category_required_documents
  for each row execute function public.audit_config_change();
create trigger trg_audit_supervision after update on public.supervision_arrangements
  for each row execute function public.audit_config_change();

create or replace function public.scope_rule_touch()
returns trigger language plpgsql as $$
begin new.updated_at := now(); new.updated_by := auth.uid(); return new; end $$;
create trigger trg_scope_rule_touch before update on public.category_scope_rules
  for each row execute function public.scope_rule_touch();

-- ---------------------------------------------------------------------
-- 8. Row level security
-- ---------------------------------------------------------------------
alter table public.professional_categories     enable row level security;
alter table public.category_required_documents enable row level security;
alter table public.category_scope_rules        enable row level security;
alter table public.supervision_arrangements    enable row level security;
alter table public.verification_events         enable row level security;

create policy pc_select on public.professional_categories for select using (true);
create policy pc_admin_ins on public.professional_categories for insert with check (public.is_admin());
create policy pc_admin_upd on public.professional_categories for update using (public.is_admin()) with check (public.is_admin());

create policy crd_select on public.category_required_documents for select using (true);
create policy crd_admin_ins on public.category_required_documents for insert with check (public.is_admin());
create policy crd_admin_upd on public.category_required_documents for update using (public.is_admin()) with check (public.is_admin());
create policy crd_admin_del on public.category_required_documents for delete using (public.is_admin());

create policy csr_select on public.category_scope_rules for select using (true);
create policy csr_admin_ins on public.category_scope_rules for insert with check (public.is_admin());
create policy csr_admin_upd on public.category_scope_rules for update using (public.is_admin()) with check (public.is_admin());

create policy sup_select on public.supervision_arrangements for select using (public.owns_nurse(nurse_id) or public.is_admin());
create policy sup_insert on public.supervision_arrangements for insert with check (public.owns_nurse(nurse_id));
create policy sup_update on public.supervision_arrangements for update
  using (public.owns_nurse(nurse_id) or public.is_admin()) with check (public.owns_nurse(nurse_id) or public.is_admin());
create policy sup_delete on public.supervision_arrangements for delete
  using ((public.owns_nurse(nurse_id) and status = 'pending') or public.is_admin());

create policy ve_select on public.verification_events for select using (public.owns_nurse(nurse_id) or public.is_admin());

-- ---------------------------------------------------------------------
-- 9. Admin actions (security definer; each checks is_admin() itself)
-- ---------------------------------------------------------------------
create or replace function public.admin_set_suspension(p_nurse uuid, p_suspend boolean, p_reason text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_suspend and char_length(trim(coalesce(p_reason, ''))) < 3 then
    raise exception 'validation: a reason is required' using errcode = '23514';
  end if;
  if p_suspend then
    update public.nurse_profiles set suspended_at = now(), suspension_reason = left(trim(p_reason), 500), is_published = false
    where id = p_nurse and suspended_at is null;
    perform public.notify_users(array(select public.nurse_owner_ids(p_nurse)), 'profile_suspended', jsonb_build_object('note', left(trim(p_reason), 500)));
  else
    update public.nurse_profiles set suspended_at = null where id = p_nurse and suspended_at is not null;
    perform public.notify_users(array(select public.nurse_owner_ids(p_nurse)), 'profile_reinstated', '{}'::jsonb);
  end if;
end $$;
revoke execute on function public.admin_set_suspension(uuid, boolean, text) from public, anon;
grant execute on function public.admin_set_suspension(uuid, boolean, text) to authenticated;

create or replace function public.admin_set_eligibility(p_nurse uuid, p_status text, p_note text default null)
returns void language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  if p_status not in ('not_required', 'pending', 'verified', 'not_eligible') then
    raise exception 'validation: invalid status' using errcode = '23514';
  end if;
  insert into public.nurse_private (nurse_id, eligibility_status, eligibility_note)
  values (p_nurse, p_status, left(p_note, 500))
  on conflict (nurse_id) do update set eligibility_status = excluded.eligibility_status, eligibility_note = excluded.eligibility_note;
end $$;
revoke execute on function public.admin_set_eligibility(uuid, text, text) from public, anon;
grant execute on function public.admin_set_eligibility(uuid, text, text) to authenticated;

-- One explicit admin action: send every verified profile that has no category back to review. Nothing is changed automatically.
create or replace function public.admin_require_categories()
returns integer language plpgsql security definer set search_path = public as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'forbidden' using errcode = '42501'; end if;
  perform set_config('nursex.event', 'rereview', true);
  with moved as (
    update public.nurse_profiles
       set verification_status = 'pending', verified_at = null,
           verification_note = 'Please choose your professional category and upload the required documents.'
     where verification_status = 'verified' and category_id is null
    returning id
  ) select count(*) into n from moved;
  perform set_config('nursex.event', '', true);
  return n;
end $$;
revoke execute on function public.admin_require_categories() from public, anon;
grant execute on function public.admin_require_categories() to authenticated;

-- Demote verified profiles whose required documents have expired or been removed. Admin or a trusted server job only.
create or replace function public.expire_professional_documents(p_dry_run boolean default true)
returns integer language plpgsql security definer set search_path = public as $$
declare r record; n integer := 0;
begin
  if not (public.is_admin() or auth.uid() is null) then raise exception 'forbidden' using errcode = '42501'; end if;
  for r in select id from public.nurse_profiles where verification_status = 'verified' and category_id is not null loop
    if exists (select 1 from unnest(public.nurse_verification_blockers(r.id)) b where b like 'document:%') then
      n := n + 1;
      if not p_dry_run then
        perform set_config('nursex.event', 'documents_lapsed', true);
        update public.nurse_profiles
           set verification_status = 'pending', verified_at = null,
               verification_note = 'A required document has expired or is missing. Please upload a valid document.'
         where id = r.id;
        perform set_config('nursex.event', '', true);
        perform public.notify_users(array(select public.nurse_owner_ids(r.id)), 'documents_lapsed', '{}'::jsonb);
      end if;
    end if;
  end loop;
  return n;
end $$;
revoke execute on function public.expire_professional_documents(boolean) from public, anon;
grant execute on function public.expire_professional_documents(boolean) to authenticated;
