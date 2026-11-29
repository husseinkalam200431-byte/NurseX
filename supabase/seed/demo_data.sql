-- =====================================================================
-- NurseX — DEMO DATA (optional, for testing only; never run in production)
-- Run in the Supabase SQL editor AFTER all migrations.
-- Creates demo accounts (password for all: Demo#12345) plus sample cases/bookings.
--   admin@nursex.demo   administrator
--   patient@nursex.demo patient          patient2@nursex.demo patient
--   nurse1..4@nursex.demo verified nurses
--   agency@nursex.demo  verified agency
-- Remove everything again with:  select public.remove_demo_data();
-- =====================================================================

create or replace function public._demo_user(p_id uuid, p_email text, p_meta jsonb)
returns void language plpgsql security definer set search_path = public, auth, extensions as $$
begin
  insert into auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
                          raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
                          confirmation_token, recovery_token, email_change_token_new, email_change)
  values (p_id, '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated', p_email,
          crypt('Demo#12345', gen_salt('bf')), now(),
          '{"provider":"email","providers":["email"]}', p_meta, now(), now(), '', '', '', '')
  on conflict (id) do nothing;
  insert into auth.identities (id, user_id, identity_data, provider, provider_id, last_sign_in_at, created_at, updated_at)
  values (gen_random_uuid(), p_id, jsonb_build_object('sub', p_id::text, 'email', p_email), 'email', p_id::text, now(), now(), now())
  on conflict do nothing;
end $$;

do $$
declare
  v_gov_beirut smallint := (select id from governorates where slug = 'beirut');
  v_gov_ml     smallint := (select id from governorates where slug = 'mount-lebanon');
  v_gov_north  smallint := (select id from governorates where slug = 'north');
  v_gov_south  smallint := (select id from governorates where slug = 'south');
  v_city       int;
  n1 uuid; n2 uuid; n3 uuid; n4 uuid; v_agency_nurse uuid;
  p1 uuid := 'd0000000-0000-0000-0000-000000000002';
  c1 uuid; c2 uuid; b1 uuid;
begin
  perform public._demo_user('d0000000-0000-0000-0000-000000000001', 'admin@nursex.demo',    '{"role":"patient","full_name":"NurseX Admin"}');
  perform public._demo_user(p1,                                     'patient@nursex.demo',  '{"role":"patient","full_name":"Rima Haddad","phone":"+96171000001","locale":"en"}');
  perform public._demo_user('d0000000-0000-0000-0000-000000000003', 'patient2@nursex.demo', '{"role":"patient","full_name":"Karim Nasr","phone":"+96170000002","locale":"ar"}');
  perform public._demo_user('d0000000-0000-0000-0000-000000000011', 'nurse1@nursex.demo',   '{"role":"nurse","full_name":"Maya Khoury","phone":"+96171000011"}');
  perform public._demo_user('d0000000-0000-0000-0000-000000000012', 'nurse2@nursex.demo',   '{"role":"nurse","full_name":"Georges Saab","phone":"+96171000012"}');
  perform public._demo_user('d0000000-0000-0000-0000-000000000013', 'nurse3@nursex.demo',   '{"role":"nurse","full_name":"Hiba Mansour","phone":"+96171000013"}');
  perform public._demo_user('d0000000-0000-0000-0000-000000000014', 'nurse4@nursex.demo',   '{"role":"nurse","full_name":"Rami Daher","phone":"+96171000014"}');
  perform public._demo_user('d0000000-0000-0000-0000-000000000021', 'agency@nursex.demo',   '{"role":"agency","full_name":"Nadine Fares","agency_name":"CareLink Lebanon","phone":"+96101000021"}');

  update profiles set role = 'admin', full_name = 'NurseX Admin' where id = 'd0000000-0000-0000-0000-000000000001';
  delete from patient_profiles where id = 'd0000000-0000-0000-0000-000000000001';

  select id into n1 from nurse_profiles where user_id = 'd0000000-0000-0000-0000-000000000011';
  select id into n2 from nurse_profiles where user_id = 'd0000000-0000-0000-0000-000000000012';
  select id into n3 from nurse_profiles where user_id = 'd0000000-0000-0000-0000-000000000013';
  select id into n4 from nurse_profiles where user_id = 'd0000000-0000-0000-0000-000000000014';

  select id into v_city from cities where governorate_id = v_gov_beirut and name_en = 'Achrafieh';
  update nurse_profiles set headline = 'Registered nurse · elderly & post-surgical care', gender = 'female', years_experience = 9,
    bio = 'Nine years of hospital and home-care experience in Beirut. Comfortable with wound care, injections and caring for elderly patients.',
    languages = '{Arabic,English,French}', governorate_id = v_gov_beirut, city_id = v_city,
    hourly_rate_usd = 12, shift_rate_usd = 45, daily_rate_usd = 70, verification_status = 'verified', verified_at = now(), is_published = true
  where id = n1;
  select id into v_city from cities where governorate_id = v_gov_ml and name_en = 'Jounieh';
  update nurse_profiles set headline = 'ICU-trained nurse · critical & respiratory care', gender = 'male', years_experience = 12,
    bio = 'Former ICU nurse offering home critical-care support, ventilator and oxygen management.',
    languages = '{Arabic,English}', governorate_id = v_gov_ml, city_id = v_city,
    hourly_rate_usd = 15, shift_rate_usd = 55, daily_rate_usd = 90, verification_status = 'verified', verified_at = now(), is_published = true
  where id = n2;
  select id into v_city from cities where governorate_id = v_gov_north and name_en = 'Tripoli';
  update nurse_profiles set headline = 'Pediatric & newborn nurse', gender = 'female', years_experience = 6,
    bio = 'Pediatric nurse with newborn-care and mother support experience.',
    languages = '{Arabic,English}', governorate_id = v_gov_north, city_id = v_city,
    hourly_rate_usd = 10, shift_rate_usd = 38, daily_rate_usd = 60, verification_status = 'verified', verified_at = now(), is_published = true
  where id = n3;
  select id into v_city from cities where governorate_id = v_gov_south and name_en = 'Sidon (Saida)';
  update nurse_profiles set headline = 'Diabetes & wound-care nurse', gender = 'male', years_experience = 4,
    languages = '{Arabic,English}', governorate_id = v_gov_south, city_id = v_city,
    hourly_rate_usd = 9, shift_rate_usd = 35, daily_rate_usd = 55, verification_status = 'verified', verified_at = now(), is_published = true
  where id = n4;

  insert into nurse_specializations (nurse_id, specialization_id)
  select n1, id from specializations where slug in ('elderly-care', 'post-surgical', 'wound-care', 'injections-iv');
  insert into nurse_specializations (nurse_id, specialization_id)
  select n2, id from specializations where slug in ('icu-critical', 'home-ventilation', 'cardiac');
  insert into nurse_specializations (nurse_id, specialization_id)
  select n3, id from specializations where slug in ('pediatric', 'neonatal', 'mother-baby');
  insert into nurse_specializations (nurse_id, specialization_id)
  select n4, id from specializations where slug in ('diabetes', 'wound-care', 'general-nursing');

  insert into nurse_availability (nurse_id, weekday, start_time, end_time)
  select n, d, '08:00', '20:00' from unnest(array[n1, n2, n3, n4]) n, generate_series(1, 5) d;

  insert into certificates (nurse_id, kind, title, issuer, file_path, status)
  select n, 'license', 'Order of Nurses in Lebanon registration', 'OSIL', n::text || '/demo-license.pdf', 'approved'
  from unnest(array[n1, n2, n3, n4]) n;

  update agency_profiles set description = 'Home-care nursing agency serving Beirut and Mount Lebanon.',
    governorate_id = v_gov_beirut, verification_status = 'verified', verified_at = now()
  where id = 'd0000000-0000-0000-0000-000000000021';
  insert into nurse_profiles (agency_id, display_name, headline, gender, years_experience, governorate_id,
                              daily_rate_usd, shift_rate_usd, verification_status, verified_at, is_published)
  values ('d0000000-0000-0000-0000-000000000021', 'Lina Aoun', 'Agency nurse · night shifts', 'female', 7, v_gov_beirut,
          65, 42, 'verified', now(), true)
  returning id into v_agency_nurse;

  -- open case (approved)
  insert into nursing_cases (owner_id, owner_role, title, care_summary, specialization_id, patient_age_group, patient_gender,
                             governorate_id, start_date, duration_days, shift, budget_min_usd, budget_max_usd, price_unit, status)
  values (p1, 'patient', 'Post-surgery care for an elderly parent',
          'Dressing changes, mobility support and medication reminders after hip surgery. Day shift preferred.',
          (select id from specializations where slug = 'post-surgical'), 'elderly', 'female',
          v_gov_beirut, current_date + 3, 14, 'day', 50, 75, 'day', 'open')
  returning id into c1;
  insert into case_private_details (case_id, patient_name, condition, address, contact_phone)
  values (c1, 'Demo Patient', 'Demo: hip surgery recovery', 'Demo address, Achrafieh', '+96171000001');

  -- pending case (waiting for admin approval)
  insert into nursing_cases (owner_id, owner_role, title, care_summary, specialization_id, patient_age_group,
                             governorate_id, start_date, duration_days, shift, price_unit, status)
  values (p1, 'patient', 'Overnight care for a newborn and mother',
          'Night support for the first two weeks after birth.',
          (select id from specializations where slug = 'neonatal'), 'infant',
          v_gov_ml, current_date + 7, 10, 'night', 'shift', 'pending_review')
  returning id into c2;
  insert into case_private_details (case_id, patient_name) values (c2, 'Demo Newborn');

  -- a completed booking with a review
  insert into bookings (patient_id, nurse_id, status, start_date, end_date, shift, rate_usd, rate_unit, total_usd, responded_at, completed_at)
  values (p1, n1, 'completed', current_date - 10, current_date - 8, 'day', 70, 'day', 210, now() - interval '12 days', now() - interval '7 days')
  returning id into b1;
  insert into reviews (booking_id, patient_id, nurse_id, rating, comment, reviewer_name)
  values (b1, p1, n1, 5, 'Professional, punctual and very caring with my mother.', 'Rima');
  update nurse_profiles set completed_bookings = 1 where id = n1;

  -- an incoming pending booking request for nurse 1
  insert into bookings (patient_id, nurse_id, status, start_date, end_date, shift, rate_usd, rate_unit, total_usd)
  values ('d0000000-0000-0000-0000-000000000003', n1, 'pending', current_date + 5, current_date + 6, 'day', 70, 'day', 140);
end $$;

create or replace function public.remove_demo_data()
returns void language plpgsql security definer set search_path = public, auth as $$
begin
  delete from bookings where patient_id in (select id from auth.users where email like '%@nursex.demo');
  delete from nursing_cases where owner_id in (select id from auth.users where email like '%@nursex.demo');
  delete from auth.users where email like '%@nursex.demo';
end $$;
