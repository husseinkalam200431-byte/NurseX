-- =====================================================================
-- NurseX — core schema
-- Run order: 0001_schema → 0002_functions_triggers → 0003_rls → 0004_storage
--            → 0005_lebanon_locations → 0006_reference_data
-- Target: Supabase (PostgreSQL 15+)
-- =====================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------
-- Enumerations
-- ---------------------------------------------------------------------
create type public.user_role        as enum ('patient', 'nurse', 'agency', 'admin');
create type public.account_status   as enum ('active', 'suspended');
create type public.verification     as enum ('unverified', 'pending', 'verified', 'rejected');
create type public.case_status      as enum ('pending_review', 'open', 'assigned', 'completed', 'cancelled', 'rejected');
create type public.shift_type       as enum ('day', 'night', 'full_day', 'flexible');
create type public.price_unit       as enum ('hour', 'shift', 'day', 'total');
create type public.application_status as enum ('pending', 'accepted', 'rejected', 'withdrawn');
create type public.booking_status   as enum ('pending', 'accepted', 'rejected', 'cancelled', 'completed');
create type public.shift_status     as enum ('scheduled', 'completed', 'cancelled', 'missed');
create type public.certificate_status as enum ('pending', 'approved', 'rejected');
create type public.report_status    as enum ('open', 'investigating', 'resolved', 'dismissed');
create type public.gender_pref      as enum ('any', 'female', 'male');
create type public.subscription_status as enum ('inactive', 'active', 'past_due', 'cancelled');

-- ---------------------------------------------------------------------
-- Reference data: locations and specializations
-- ---------------------------------------------------------------------
create table public.governorates (
  id        smallint primary key generated always as identity,
  slug      text not null unique,
  name_en   text not null,
  name_ar   text not null,
  active    boolean not null default true
);

create table public.cities (
  id             integer primary key generated always as identity,
  governorate_id smallint not null references public.governorates(id) on delete restrict,
  name_en        text not null,
  name_ar        text not null,
  active         boolean not null default true,
  unique (governorate_id, name_en)
);
create index cities_governorate_idx on public.cities(governorate_id);

create table public.specializations (
  id       smallint primary key generated always as identity,
  slug     text not null unique,
  name_en  text not null,
  name_ar  text not null,
  active   boolean not null default true
);

-- ---------------------------------------------------------------------
-- Users: one profile row per auth user (private by default)
-- ---------------------------------------------------------------------
create table public.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  role        public.user_role not null,
  full_name   text not null check (char_length(full_name) between 2 and 120),
  phone       text check (phone is null or phone ~ '^\+?[0-9]{7,15}$'),
  locale      text not null default 'en' check (locale in ('en', 'ar')),
  status      public.account_status not null default 'active',
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index profiles_role_idx on public.profiles(role);

-- Patient / family profile (private)
create table public.patient_profiles (
  id             uuid primary key references public.profiles(id) on delete cascade,
  governorate_id smallint references public.governorates(id),
  city_id        integer references public.cities(id),
  relationship   text check (relationship in ('self', 'family', 'caregiver') or relationship is null),
  created_at     timestamptz not null default now()
);

-- Agency profile (public once verified)
create table public.agency_profiles (
  id                  uuid primary key references public.profiles(id) on delete cascade,
  agency_name         text not null check (char_length(agency_name) between 2 and 150),
  description         text check (char_length(description) <= 2000),
  governorate_id      smallint references public.governorates(id),
  city_id             integer references public.cities(id),
  logo_url            text,
  verification_status public.verification not null default 'unverified',
  verification_note   text,
  verified_at         timestamptz,
  featured_until      timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- Nurse profile. user_id is NULL for nurses created and managed by an agency.
create table public.nurse_profiles (
  id                  uuid primary key default gen_random_uuid(),
  user_id             uuid unique references public.profiles(id) on delete cascade,
  agency_id           uuid references public.agency_profiles(id) on delete cascade,
  display_name        text not null check (char_length(display_name) between 2 and 120),
  headline            text check (char_length(headline) <= 160),
  bio                 text check (char_length(bio) <= 3000),
  gender              text check (gender in ('female', 'male') or gender is null),
  years_experience    smallint not null default 0 check (years_experience between 0 and 60),
  education           text check (char_length(education) <= 500),
  languages           text[] not null default '{}',
  governorate_id      smallint references public.governorates(id),
  city_id             integer references public.cities(id),
  hourly_rate_usd     numeric(8,2) check (hourly_rate_usd is null or hourly_rate_usd >= 0),
  shift_rate_usd      numeric(8,2) check (shift_rate_usd is null or shift_rate_usd >= 0),
  daily_rate_usd      numeric(8,2) check (daily_rate_usd is null or daily_rate_usd >= 0),
  accepting_bookings  boolean not null default true,
  is_published        boolean not null default false,
  verification_status public.verification not null default 'unverified',
  verification_note   text,
  verified_at         timestamptz,
  featured_until      timestamptz,
  rating_avg          numeric(3,2) not null default 0,
  rating_count        integer not null default 0,
  completed_bookings  integer not null default 0,
  avatar_url          text,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now(),
  check (user_id is not null or agency_id is not null)
);
create index nurse_profiles_gov_idx on public.nurse_profiles(governorate_id, city_id);
create index nurse_profiles_agency_idx on public.nurse_profiles(agency_id);
create index nurse_profiles_public_idx on public.nurse_profiles(verification_status, is_published, accepting_bookings);

-- Private licensing details live in their own tables so they can never leak through public reads.
create table public.nurse_private (
  nurse_id       uuid primary key references public.nurse_profiles(id) on delete cascade,
  license_number text check (char_length(license_number) <= 60)
);
create table public.agency_private (
  agency_id      uuid primary key references public.agency_profiles(id) on delete cascade,
  license_number text check (char_length(license_number) <= 60)
);

create table public.nurse_specializations (
  nurse_id          uuid not null references public.nurse_profiles(id) on delete cascade,
  specialization_id smallint not null references public.specializations(id) on delete restrict,
  primary key (nurse_id, specialization_id)
);

-- Weekly availability windows. weekday: 0 = Sunday … 6 = Saturday
create table public.nurse_availability (
  id         uuid primary key default gen_random_uuid(),
  nurse_id   uuid not null references public.nurse_profiles(id) on delete cascade,
  weekday    smallint not null check (weekday between 0 and 6),
  start_time time not null,
  end_time   time not null,
  check (start_time <> end_time),
  unique (nurse_id, weekday, start_time, end_time)
);
create index nurse_availability_nurse_idx on public.nurse_availability(nurse_id);

-- ---------------------------------------------------------------------
-- Nursing cases.
--  • nursing_cases        → PUBLIC-SAFE marketplace listing (no identity, no address)
--  • case_private_details → sensitive patient information (owner / assigned nurse / admin)
-- ---------------------------------------------------------------------
create table public.nursing_cases (
  id                   uuid primary key default gen_random_uuid(),
  owner_id             uuid not null references public.profiles(id) on delete cascade,
  owner_role           public.user_role not null check (owner_role in ('patient', 'agency')),
  title                text not null check (char_length(title) between 5 and 140),
  care_summary         text not null check (char_length(care_summary) between 10 and 1200),
  specialization_id    smallint references public.specializations(id),
  patient_age_group    text check (patient_age_group in ('infant', 'child', 'adult', 'elderly')),
  patient_gender       text check (patient_gender in ('female', 'male')),
  governorate_id       smallint not null references public.governorates(id),
  city_id              integer references public.cities(id),
  start_date           date not null,
  duration_days        smallint not null default 1 check (duration_days between 1 and 365),
  shift                public.shift_type not null default 'day',
  hours_per_day        smallint check (hours_per_day between 1 and 24),
  budget_min_usd       numeric(8,2) check (budget_min_usd is null or budget_min_usd >= 0),
  budget_max_usd       numeric(8,2) check (budget_max_usd is null or budget_max_usd >= 0),
  price_unit           public.price_unit not null default 'day',
  preferred_gender     public.gender_pref not null default 'any',
  status               public.case_status not null default 'pending_review',
  admin_note           text,
  featured_until       timestamptz,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  check (budget_max_usd is null or budget_min_usd is null or budget_max_usd >= budget_min_usd)
);
create index nursing_cases_status_idx on public.nursing_cases(status, created_at desc);
create index nursing_cases_owner_idx on public.nursing_cases(owner_id);
create index nursing_cases_loc_idx on public.nursing_cases(governorate_id, city_id);

create table public.case_private_details (
  case_id         uuid primary key references public.nursing_cases(id) on delete cascade,
  patient_name    text check (char_length(patient_name) <= 120),
  patient_age     smallint check (patient_age between 0 and 120),
  condition       text check (char_length(condition) <= 2000),
  care_needs      text check (char_length(care_needs) <= 2000),
  medical_notes   text check (char_length(medical_notes) <= 4000),
  address         text check (char_length(address) <= 500),
  contact_phone   text check (contact_phone is null or contact_phone ~ '^\+?[0-9]{7,15}$'),
  updated_at      timestamptz not null default now()
);

-- Nurse applications to open cases
create table public.applications (
  id             uuid primary key default gen_random_uuid(),
  case_id        uuid not null references public.nursing_cases(id) on delete cascade,
  nurse_id       uuid not null references public.nurse_profiles(id) on delete cascade,
  message        text check (char_length(message) <= 1500),
  proposed_rate_usd numeric(8,2) check (proposed_rate_usd is null or proposed_rate_usd >= 0),
  proposed_unit  public.price_unit,
  status         public.application_status not null default 'pending',
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now(),
  unique (case_id, nurse_id)
);
create index applications_nurse_idx on public.applications(nurse_id);
create index applications_case_idx on public.applications(case_id);

-- Bookings: direct requests OR the result of an accepted application / agency assignment
create table public.bookings (
  id              uuid primary key default gen_random_uuid(),
  patient_id      uuid not null references public.profiles(id) on delete restrict,
  nurse_id        uuid not null references public.nurse_profiles(id) on delete restrict,
  agency_id       uuid references public.agency_profiles(id) on delete set null,
  case_id         uuid references public.nursing_cases(id) on delete set null,
  status          public.booking_status not null default 'pending',
  start_date      date not null,
  end_date        date not null,
  shift           public.shift_type not null default 'day',
  start_time      time,
  end_time        time,
  rate_usd        numeric(8,2) check (rate_usd is null or rate_usd >= 0),
  rate_unit       public.price_unit not null default 'day',
  total_usd       numeric(10,2) check (total_usd is null or total_usd >= 0),
  commission_rate numeric(5,4) not null default 0 check (commission_rate between 0 and 1),
  commission_usd  numeric(10,2) not null default 0,   -- recorded only; no payments are processed
  note            text check (char_length(note) <= 1500),
  responded_at    timestamptz,
  completed_at    timestamptz,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now(),
  check (end_date >= start_date)
);
create index bookings_patient_idx on public.bookings(patient_id, status);
create index bookings_nurse_idx on public.bookings(nurse_id, status);
create index bookings_agency_idx on public.bookings(agency_id);

create table public.shifts (
  id         uuid primary key default gen_random_uuid(),
  booking_id uuid not null references public.bookings(id) on delete cascade,
  nurse_id   uuid not null references public.nurse_profiles(id) on delete cascade,
  starts_at  timestamptz not null,
  ends_at    timestamptz not null,
  status     public.shift_status not null default 'scheduled',
  check (ends_at > starts_at)
);
create index shifts_nurse_idx on public.shifts(nurse_id, starts_at);
create index shifts_booking_idx on public.shifts(booking_id);

create table public.reviews (
  id            uuid primary key default gen_random_uuid(),
  booking_id    uuid not null unique references public.bookings(id) on delete cascade,
  patient_id    uuid not null references public.profiles(id) on delete cascade,
  nurse_id      uuid not null references public.nurse_profiles(id) on delete cascade,
  reviewer_name text not null,              -- first name only, set by trigger
  rating        smallint not null check (rating between 1 and 5),
  comment       text check (char_length(comment) <= 1500),
  created_at    timestamptz not null default now()
);
create index reviews_nurse_idx on public.reviews(nurse_id, created_at desc);

create table public.certificates (
  id            uuid primary key default gen_random_uuid(),
  nurse_id      uuid not null references public.nurse_profiles(id) on delete cascade,
  kind          text not null check (kind in ('license', 'degree', 'training', 'other')),
  title         text not null check (char_length(title) between 2 and 160),
  issuer        text check (char_length(issuer) <= 160),
  issued_on     date,
  expires_on    date,
  file_path     text not null,              -- path inside the private "certificates" bucket
  status        public.certificate_status not null default 'pending',
  review_note   text,
  reviewed_by   uuid references public.profiles(id),
  reviewed_at   timestamptz,
  created_at    timestamptz not null default now()
);
create index certificates_nurse_idx on public.certificates(nurse_id);
create index certificates_status_idx on public.certificates(status);

create table public.messages (
  id           uuid primary key default gen_random_uuid(),
  sender_id    uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  booking_id   uuid references public.bookings(id) on delete set null,
  case_id      uuid references public.nursing_cases(id) on delete set null,
  body         text not null check (char_length(body) between 1 and 2000),
  read_at      timestamptz,
  created_at   timestamptz not null default now(),
  check (sender_id <> recipient_id)
);
create index messages_recipient_idx on public.messages(recipient_id, created_at desc);
create index messages_sender_idx on public.messages(sender_id, created_at desc);

-- Notifications are localised in the UI from (type, data); no free text stored here.
create table public.notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles(id) on delete cascade,
  type       text not null,
  data       jsonb not null default '{}'::jsonb,
  link       text,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on public.notifications(user_id, created_at desc);

create table public.reports (
  id            uuid primary key default gen_random_uuid(),
  reporter_id   uuid not null references public.profiles(id) on delete cascade,
  target_type   text not null check (target_type in ('nurse', 'agency', 'case', 'booking', 'user', 'review')),
  target_id     uuid not null,
  reason        text not null check (reason in ('fraud', 'misconduct', 'fake_credentials', 'inappropriate', 'safety', 'other')),
  details       text check (char_length(details) <= 2000),
  status        public.report_status not null default 'open',
  admin_note    text,
  resolved_by   uuid references public.profiles(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);
create index reports_status_idx on public.reports(status, created_at desc);

create table public.contact_messages (
  id         uuid primary key default gen_random_uuid(),
  name       text not null check (char_length(name) between 2 and 120),
  email      text not null check (email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$' and char_length(email) <= 200),
  subject    text check (char_length(subject) <= 160),
  message    text not null check (char_length(message) between 10 and 3000),
  handled    boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------
-- Business-model architecture (DISABLED until the owner approves)
-- ---------------------------------------------------------------------
create table public.platform_settings (
  key        text primary key,
  value      jsonb not null,
  updated_at timestamptz not null default now()
);

create table public.plans (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique,
  audience      text not null check (audience in ('nurse', 'agency')),
  name_en       text not null,
  name_ar       text not null,
  price_usd     numeric(8,2) not null check (price_usd >= 0),
  interval      text not null default 'month' check (interval in ('month', 'year')),
  features      jsonb not null default '[]'::jsonb,
  active        boolean not null default false     -- stays false until approved
);

create table public.subscriptions (
  id                uuid primary key default gen_random_uuid(),
  user_id           uuid not null references public.profiles(id) on delete cascade,
  plan_id           uuid not null references public.plans(id),
  status            public.subscription_status not null default 'inactive',
  current_period_end timestamptz,
  external_ref      text,          -- payment-provider reference, added later
  created_at        timestamptz not null default now()
);
create index subscriptions_user_idx on public.subscriptions(user_id);

-- Audit trail for admin actions
create table public.audit_log (
  id         bigint primary key generated always as identity,
  actor_id   uuid references public.profiles(id) on delete set null,
  action     text not null,
  target_type text,
  target_id  text,
  details    jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
