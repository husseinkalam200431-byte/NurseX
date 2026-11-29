-- =====================================================================
-- NurseX — database security & workflow test-suite
-- Requires: shim + migrations 0001-0007 + supabase/seed/demo_data.sql, on a THROWAWAY database.
-- Every check prints PASS or aborts the run with FAIL. Everything is rolled back at the end.
-- =====================================================================
\set ON_ERROR_STOP on
\set QUIET on
begin;

create schema t;
grant usage on schema t to public;
create function t.login(p uuid) returns void language plpgsql as $$
begin
  perform set_config('request.jwt.claim.sub', coalesce(p::text, ''), true);
  execute case when p is null then 'set local role anon' else 'set local role authenticated' end;
end $$;
create function t.logout() returns void language plpgsql as $$ begin execute 'reset role'; end $$;
create function t.pass(l text) returns void language plpgsql as $$ begin raise notice 'PASS  %', l; end $$;
create function t.fail(l text, why text) returns void language plpgsql as $$ begin raise exception 'FAIL  % -- %', l, why; end $$;
-- statement must raise an error whose message contains `pattern`
create function t.err(sql text, pattern text, l text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then
    if sqlerrm ilike '%' || pattern || '%' then perform t.pass(l); return; end if;
    perform t.fail(l, 'wrong error: ' || sqlerrm);
  end;
  perform t.fail(l, 'expected an error containing "' || pattern || '" but the statement succeeded');
end $$;
-- scalar query must equal expected (text compare)
create function t.eq(sql text, expected text, l text) returns void language plpgsql as $$
declare v text;
begin
  execute sql into v;
  if v is not distinct from expected then perform t.pass(l); else perform t.fail(l, format('expected %L got %L', expected, v)); end if;
end $$;
create function t.ok(sql text, l text) returns void language plpgsql as $$
begin
  begin execute sql; exception when others then perform t.fail(l, sqlerrm); end;
  perform t.pass(l);
end $$;

-- fixtures (ids from the demo seed)
create table t.ids as select
  'd0000000-0000-0000-0000-000000000001'::uuid admin, 'd0000000-0000-0000-0000-000000000002'::uuid p1,
  'd0000000-0000-0000-0000-000000000003'::uuid p2,    'd0000000-0000-0000-0000-000000000011'::uuid n1,
  'd0000000-0000-0000-0000-000000000012'::uuid n2,    'd0000000-0000-0000-0000-000000000021'::uuid ag,
  (select id from public.nurse_profiles where user_id = 'd0000000-0000-0000-0000-000000000011') n1p,
  (select id from public.nurse_profiles where user_id = 'd0000000-0000-0000-0000-000000000012') n2p,
  (select id from public.nursing_cases where title like 'Post-surgery care%') case1;
grant select on t.ids to public;
\set A '(select admin from t.ids)'
\set P1 '(select p1 from t.ids)'
\set P2 '(select p2 from t.ids)'
\set N1 '(select n1 from t.ids)'
\set N2 '(select n2 from t.ids)'
\set AG '(select ag from t.ids)'
\set N1P '(select n1p from t.ids)'
\set N2P '(select n2p from t.ids)'
\set CASE1 '(select case1 from t.ids)'

-- ---------------------------------------------------------------- sign-up
insert into auth.users(id,aud,role,email,raw_user_meta_data,created_at,updated_at)
  values ('e0000000-0000-0000-0000-000000000001','authenticated','authenticated','new.nurse@test.local','{"role":"nurse","full_name":"New Nurse"}',now(),now()),
         ('e0000000-0000-0000-0000-000000000002','authenticated','authenticated','sneaky@test.local','{"role":"admin","full_name":"Sneaky User"}',now(),now());
select t.eq($$select role::text from profiles where id='e0000000-0000-0000-0000-000000000002'$$, 'patient', 'sign-up with role=admin in metadata becomes a plain patient');
select t.eq($$select count(*)::text from nurse_profiles where user_id='e0000000-0000-0000-0000-000000000001'$$, '1', 'nurse sign-up creates a nurse profile');

-- ---------------------------------------------------------------- anonymous visitors
select t.login(null);
select t.eq('select count(*)::text from profiles', '0', 'anon cannot read profiles');
select t.eq('select count(*)::text from nursing_cases', '0', 'anon cannot read the cases base table');
select t.eq('select count(*)::text from case_private_details', '0', 'anon cannot read private medical details');
select t.eq('select count(*)::text from nurse_private', '0', 'anon cannot read licence numbers');
select t.eq('select count(*)::text from messages', '0', 'anon cannot read messages');
select t.eq('select count(*)::text from notifications', '0', 'anon cannot read notifications');
select t.eq('select (count(*) > 0)::text from open_cases', 'true', 'anon can browse open cases (public-safe view)');
select t.eq('select count(*)::text from nurse_profiles where verification_status <> ''verified''', '0', 'anon sees only verified nurses');
select t.err($$insert into profiles(id,role,full_name) values (gen_random_uuid(),'admin','x')$$, 'permission denied', 'anon cannot insert profiles');
select t.err($$select public.case_owner((select case1 from t.ids))$$, 'permission denied', 'anon cannot call case_owner()');
select t.err($$select * from public.nurse_owner_ids((select n1p from t.ids))$$, 'permission denied', 'anon cannot call nurse_owner_ids()');
select t.err($$select public.get_setting('commission_rate')$$, 'permission denied', 'anon cannot call get_setting()');
select t.err($$select public.can_message((select p1 from t.ids),(select n1 from t.ids))$$, 'permission denied', 'anon cannot call can_message()');
select t.err($$select public.create_nursing_case('{}'::jsonb)$$, 'permission denied', 'anon cannot create cases');
select t.ok($$select count(*) from public.unavailable_nurse_ids(current_date, current_date + 3, 'day')$$, 'anon can call the availability helper');
select t.logout();

-- ---------------------------------------------------------------- privilege escalation
select t.login(:P1);
select t.err($$update profiles set role='admin' where id=(select p1 from t.ids)$$, 'insufficient_privilege', 'patient cannot promote self to admin');
select t.err($$update profiles set status='suspended' where id=(select p1 from t.ids)$$, 'insufficient_privilege', 'user cannot change own account status');
select t.err($$insert into audit_log(action) values ('forged')$$, 'row-level security', 'user cannot write the audit log');
select t.err($$insert into notifications(user_id,type) values ((select p2 from t.ids),'forged')$$, 'row-level security', 'user cannot forge notifications');
select t.err($$select public.notify_users(array[(select p2 from t.ids)],'x','{}')$$, 'permission denied', 'user cannot call notify_users()');
select t.logout();

select t.login('e0000000-0000-0000-0000-000000000001');
select t.err($$update nurse_profiles set verification_status='verified' where user_id='e0000000-0000-0000-0000-000000000001'$$, 'insufficient_privilege', 'nurse cannot self-verify');
select t.err($$update nurse_profiles set verification_status='pending' where user_id='e0000000-0000-0000-0000-000000000001'$$, 'certificate_required', 'verification request needs a certificate first');
select t.err($$insert into applications(case_id,nurse_id) select (select case1 from t.ids), id from nurse_profiles where user_id='e0000000-0000-0000-0000-000000000001'$$, 'nurse_not_verified', 'unverified nurse cannot apply to cases');
select t.logout();

select t.login(:N2);
update nurse_profiles set rating_avg=5, rating_count=99, featured_until=now()+interval '1 year', agency_id=(select ag from t.ids), headline='tamper' where id=(select n2p from t.ids);
select t.eq($$select rating_count::text from nurse_profiles where id=(select n2p from t.ids)$$, '0', 'nurse cannot fake ratings');
select t.eq($$select (featured_until is null)::text from nurse_profiles where id=(select n2p from t.ids)$$, 'true', 'nurse cannot self-feature');
select t.eq($$select (agency_id is null)::text from nurse_profiles where id=(select n2p from t.ids)$$, 'true', 'nurse cannot attach themselves to an agency');
select t.eq($$select count(*)::text from certificates where nurse_id=(select n1p from t.ids)$$, '0', 'nurse cannot read other nurses'' certificates');
select t.eq($$select count(*)::text from case_private_details where case_id=(select case1 from t.ids)$$, '0', 'unrelated nurse cannot read patient details');
select t.logout();

select t.login(:P2);
select t.eq($$select count(*)::text from case_private_details where case_id=(select case1 from t.ids)$$, '0', 'another patient cannot read patient details');
select t.logout();

-- ---------------------------------------------------------------- cases
select t.login(:P1);
select t.err($$insert into nursing_cases(owner_id,owner_role,title,care_summary,governorate_id,start_date) values ((select p1 from t.ids),'patient','Past case','care summary text',1,current_date-2)$$, 'start_in_past', 'cases cannot start in the past');
select t.ok($$select public.create_nursing_case(jsonb_build_object('title','Test case title','care_summary','Need care for my father','governorate_id','1','start_date',(current_date+3)::text),'{"address":"X street","contact_phone":"+96171123456"}'::jsonb)$$, 'patient can create a case with private details');
select t.eq($$select status::text from nursing_cases where title='Test case title'$$, 'pending_review', 'new cases wait for admin approval');
insert into nursing_cases(owner_id,owner_role,title,care_summary,governorate_id,start_date,status) values ((select p2 from t.ids),'agency','Forged owner','care summary text',1,current_date+1,'open');
select t.eq($$select owner_id::text||status::text from nursing_cases where title='Forged owner'$$, (select p1::text from t.ids)||'pending_review', 'forged owner / role / status are overwritten by the server');
select t.logout();
select t.login(:AG);
select t.ok($$select public.create_nursing_case(jsonb_build_object('title','Agency case title','care_summary','Overnight nurse needed','governorate_id','1','start_date',(current_date+3)::text))$$, 'agency can publish a case');
select t.eq($$select owner_role::text from nursing_cases where title='Agency case title'$$, 'agency', 'agency case is flagged as agency-owned');
select t.logout();
select t.login(:N1);
select t.err($$select public.create_nursing_case(jsonb_build_object('title','Nurse case','care_summary','x x x x x x','governorate_id','1','start_date',(current_date+3)::text))$$, 'insufficient_privilege', 'nurses cannot publish cases');
select t.logout();

-- admin approves
select t.login(:A);
select t.ok($$update nursing_cases set status='open' where title='Test case title'$$, 'admin can approve a case');
select t.logout();

create table t.done as select id, nurse_id from public.bookings where status = 'completed';
grant select on t.done to public;
create table t.c as select id from public.nursing_cases where title = 'Test case title';
grant select on t.c to public;

-- ---------------------------------------------------------------- direct bookings
select t.login(:P1);
insert into bookings(patient_id,nurse_id,start_date,end_date,shift,rate_usd,rate_unit,status)
  values ((select p1 from t.ids),(select n1p from t.ids),current_date+15,current_date+17,'day',0.01,'day','accepted');
select t.eq($$select rate_usd::text||'/'||status::text from bookings where patient_id=(select p1 from t.ids) and start_date=current_date+15$$, '70.00/pending', 'FIX 0007: client-supplied price and status are ignored (price comes from nurse profile)');
select t.eq($$select total_usd::text from bookings where patient_id=(select p1 from t.ids) and start_date=current_date+15$$, '210.00', 'booking total = nurse daily rate x 3 days');
select t.err($$insert into bookings(patient_id,nurse_id,start_date,end_date) values ((select p2 from t.ids),(select n1p from t.ids),current_date+15,current_date+17)$$, 'forbidden', 'cannot book on behalf of another patient');
select t.err($$insert into bookings(patient_id,nurse_id,start_date,end_date) values ((select p1 from t.ids),(select n1p from t.ids),current_date-1,current_date+1)$$, 'start_in_past', 'bookings cannot start in the past');
update bookings set status='completed' where patient_id=(select p1 from t.ids) and start_date=current_date+15;
select t.eq($$select status::text from bookings where patient_id=(select p1 from t.ids) and start_date=current_date+15$$, 'pending', 'patients cannot change booking status directly');
select t.err($$insert into messages(sender_id,recipient_id,body) values ((select p1 from t.ids),(select p2 from t.ids),'hi')$$, 'forbidden', 'patient cannot message an unrelated patient');
select t.ok($$insert into messages(sender_id,recipient_id,body) values ((select p1 from t.ids),(select n1 from t.ids),'Hello nurse')$$, 'patient can enquire with a verified nurse');
select t.err($$insert into messages(sender_id,recipient_id,body) values ((select p2 from t.ids),(select n1 from t.ids),'spoof')$$, 'row-level security', 'cannot spoof the sender of a message');
select t.logout();

select t.login(:N1);
select t.err($$insert into bookings(patient_id,nurse_id,start_date,end_date) values ((select n1 from t.ids),(select n1p from t.ids),current_date+15,current_date+17)$$, 'insufficient_privilege', 'nurses cannot create bookings');
select t.eq($$select count(*)::text from notifications where type='booking_requested' and data->>'start_date' = (current_date+15)::text$$, '1', 'nurse is notified about the booking request');
select t.ok($$select public.respond_to_booking((select id from bookings where nurse_id=(select n1p from t.ids) and start_date=current_date+15), true)$$, 'nurse can accept a booking');
select t.eq($$select count(*)::text from shifts where booking_id=(select id from bookings where nurse_id=(select n1p from t.ids) and start_date=current_date+15)$$, '3', 'accepting generates one shift per day');
select t.logout();

-- conflicting second request for the same nurse / period
select t.login(:P2);
insert into bookings(patient_id,nurse_id,start_date,end_date,shift) values ((select p2 from t.ids),(select n1p from t.ids),current_date+16,current_date+18,'day');
select t.logout();
select t.login(:N1);
select t.err($$select public.respond_to_booking((select id from bookings where nurse_id=(select n1p from t.ids) and start_date=current_date+16), true)$$, 'schedule_conflict', 'double-booking is rejected');
select t.err($$select public.complete_booking((select id from bookings where nurse_id=(select n1p from t.ids) and start_date=current_date+15))$$, 'too_early', 'a future booking cannot be completed');
select t.logout();
select t.login(null);
select t.ok($$select 1 from public.unavailable_nurse_ids(current_date+16, current_date+17, 'day') u where u = (select n1p from t.ids) having count(*)=1$$, 'availability helper reports the busy nurse');
select t.eq($$select count(*)::text from public.unavailable_nurse_ids(current_date+16, current_date+17, 'day') u where u = (select n2p from t.ids)$$, '0', 'availability helper does not report a free nurse');
select t.logout();

-- ---------------------------------------------------------------- applications
select t.login(:N1);
select t.ok($$insert into applications(case_id,nurse_id,message,proposed_rate_usd,proposed_unit,status) select id,(select n1p from t.ids),'I can help',75,'day','accepted' from t.c$$, 'verified nurse can apply to an open case');
select t.eq($$select status::text from applications where nurse_id=(select n1p from t.ids)$$, 'pending', 'forged application status is reset to pending');
select t.logout();
select t.login(:N2);
select t.ok($$insert into applications(case_id,nurse_id) select id,(select n2p from t.ids) from t.c$$, 'second nurse applies');
select t.logout();
select t.login(:P1);
select t.eq($$select count(*)::text from applications$$, '2', 'case owner sees both applications');
select t.ok($$select public.accept_application((select id from applications where nurse_id=(select n1p from t.ids)))$$, 'owner accepts an application');
select t.eq($$select status::text from nursing_cases where title='Test case title'$$, 'assigned', 'case becomes assigned');
select t.eq($$select status::text from applications where nurse_id=(select n2p from t.ids)$$, 'rejected', 'other applicants are rejected automatically');
select t.logout();
select t.login(:N1);
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.c)$$, '1', 'accepted nurse can read patient details');
select t.logout();
select t.login(:N2);
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.c)$$, '0', 'rejected nurse cannot read patient details');
select t.logout();

-- ---------------------------------------------------------------- reviews (seeded completed booking)
select t.login(:P2);
select t.err($$insert into reviews(booking_id,patient_id,nurse_id,rating) select id,(select p2 from t.ids),nurse_id,1 from t.done$$, 'forbidden', 'another patient cannot review someone else''s booking');
select t.logout();

-- ---------------------------------------------------------------- contact form throttle
select t.login(null);
select t.ok($$insert into contact_messages(name,email,message) values ('Bob','spam@test.local','message one is long enough')$$, 'contact form accepts a message');
select t.ok($$insert into contact_messages(name,email,message) values ('Bob','spam@test.local','message two is long enough')$$, 'contact form accepts a second message');
select t.ok($$insert into contact_messages(name,email,message) values ('Bob','spam@test.local','message three is long enough')$$, 'contact form accepts a third message');
select t.err($$insert into contact_messages(name,email,message) values ('Bob','SPAM@test.local','message four is long enough')$$, 'rate_limited', 'FIX 0007: fourth message from one address within an hour is throttled');
select t.logout();


-- ---------------------------------------------------------------- re-review on sensitive edits (0008)
-- 0011 added a rule (admin can only verify with a category + approved documents). It is switched off for this older section and back on in the 0011 section.
update platform_settings set value='false'::jsonb where key='require_complete_documents';
select t.login(:N2);
update nurse_profiles set headline='New headline only' where id=(select n2p from t.ids);
select t.eq($$select verification_status::text from nurse_profiles where id=(select n2p from t.ids)$$, 'verified', '0008: editing the headline keeps the nurse verified');
update nurse_profiles set daily_rate_usd = daily_rate_usd where id=(select n2p from t.ids);
select t.eq($$select verification_status::text from nurse_profiles where id=(select n2p from t.ids)$$, 'verified', '0008: saving without changing anything keeps the nurse verified');
update nurse_profiles set daily_rate_usd = daily_rate_usd + 5 where id=(select n2p from t.ids);
select t.eq($$select verification_status::text from nurse_profiles where id=(select n2p from t.ids)$$, 'pending', '0008: changing a rate sends the nurse back to review');
select t.logout();
select t.login(null);
select t.eq($$select count(*)::text from nurse_profiles where id=(select n2p from t.ids)$$, '0', '0008: nurse under re-review is hidden from the public');
select t.logout();
select t.login(:P1);
select t.err($$insert into bookings(patient_id,nurse_id,start_date,end_date) values ((select p1 from t.ids),(select n2p from t.ids),current_date+30,current_date+31)$$, 'nurse_unavailable', '0008: nurse under re-review cannot be booked');
select t.logout();
select t.login(:N1);
update nurse_profiles set bio='A rewritten biography' where id=(select n1p from t.ids);
select t.eq($$select verification_status::text from nurse_profiles where id=(select n1p from t.ids)$$, 'pending', '0008: changing the bio sends the nurse back to review');
update nurse_profiles set display_name='Renamed Nurse' where id=(select n1p from t.ids);
select t.err($$update nurse_profiles set verification_status='verified' where id=(select n1p from t.ids)$$, 'insufficient_privilege', '0008: nurse cannot re-approve themselves');
select t.logout();
select t.login(:A);
select t.ok($$update nurse_profiles set verification_status='verified' where id=(select n1p from t.ids)$$, '0008: admin can approve the changes');
select t.logout();
select t.login(:AG);
update agency_profiles set description='Updated agency description' where id=(select ag from t.ids);
select t.eq($$select verification_status::text from agency_profiles where id=(select ag from t.ids)$$, 'pending', '0008: changing the agency description sends the agency back to review');
select t.logout();
select t.login(:A);
select t.eq($$select count(*)::text from notifications where type like 'profile_%'$$, '0', 'admin has no stray notifications');
select t.ok($$update agency_profiles set verification_status='verified' where id=(select ag from t.ids)$$, 'admin can re-approve the agency');
select t.logout();


-- ---------------------------------------------------------------- 0009: export, deletion, retention, case editing
-- (all accounts below are synthetic test accounts — no real personal data)
insert into auth.users(id,aud,role,email,raw_user_meta_data,created_at,updated_at) values
  ('f0000000-0000-0000-0000-000000000001','authenticated','authenticated','empty@test.local','{"role":"patient","full_name":"Empty Account"}',now(),now()),
  ('f0000000-0000-0000-0000-000000000002','authenticated','authenticated','history@test.local','{"role":"patient","full_name":"History Patient"}',now(),now()),
  ('f0000000-0000-0000-0000-000000000003','authenticated','authenticated','busy@test.local','{"role":"patient","full_name":"Busy Patient"}',now(),now()),
  ('f0000000-0000-0000-0000-000000000004','authenticated','authenticated','editor@test.local','{"role":"patient","full_name":"Editing Patient"}',now(),now());

-- export
select t.login(null);
select t.err($$select public.export_my_data()$$, 'permission denied', '0009: anonymous visitors cannot export data');
select t.logout();
select t.login(:P1);
select t.eq($$select (public.export_my_data()->'account'->>'id')::text$$, (select p1::text from t.ids), '0009: export contains the caller''s own account');
select t.eq($$select jsonb_array_length(public.export_my_data()->'cases')::text$$, (select count(*)::text from public.nursing_cases where owner_id=(select p1 from t.ids)), '0009: export lists exactly the caller''s own cases');
select t.eq($$select (public.export_my_data()::text like '%'||(select p2::text from t.ids)||'%')::text$$, 'false', '0009: export does not leak another user''s account');
select t.logout();

-- account with nothing shared is removed completely
select t.login('f0000000-0000-0000-0000-000000000001');
select t.err($$select public.delete_my_account('yes')$$, 'confirmation_required', '0009: deletion needs the confirmation word');
select t.eq($$select public.delete_my_account('DELETE')->>'mode'$$, 'removed', '0009: empty account is removed completely');
select t.logout();
select t.eq($$select count(*)::text from auth.users where id='f0000000-0000-0000-0000-000000000001'$$, '0', '0009: removed account no longer exists');

-- admins cannot delete themselves; users with active bookings are blocked
select t.login(:A);
select t.err($$select public.delete_my_account('DELETE')$$, 'deletion_blocked', '0009: admin account cannot be deleted from the app');
select t.logout();
select t.login('f0000000-0000-0000-0000-000000000003');
insert into bookings(patient_id,nurse_id,start_date,end_date,shift) values ('f0000000-0000-0000-0000-000000000003',(select n1p from t.ids),current_date+80,current_date+81,'day');
select t.err($$select public.delete_my_account('DELETE')$$, 'active_bookings', '0009: pending booking blocks account deletion');
select t.eq($$select array_to_string(public.account_deletion_blockers(),',')$$, 'active_bookings', '0009: blockers are reported');
select t.logout();

-- patient with a case, an assigned nurse and a completed booking
select t.login('f0000000-0000-0000-0000-000000000002');
select t.ok($$select public.create_nursing_case(jsonb_build_object('title','Synthetic history case','care_summary','Synthetic test case only','governorate_id','1','start_date',(current_date+60)::text,'duration_days','2'),'{"patient_name":"Synthetic Person","medical_notes":"synthetic note","address":"Test street 1"}'::jsonb)$$, '0009: patient creates a case with synthetic private details');
select t.logout();
create table t.hc as select id from public.nursing_cases where title='Synthetic history case'; grant select on t.hc to public;
select t.login(:A); update nursing_cases set status='open' where id=(select id from t.hc); select t.logout();
select t.login(:N1);
insert into applications(case_id,nurse_id) select id,(select n1p from t.ids) from t.hc;
select t.logout();
select t.login('f0000000-0000-0000-0000-000000000002');
select t.ok($$select public.accept_application((select id from applications where case_id=(select id from t.hc)))$$, '0009: patient accepts the nurse');
select t.err($$select public.delete_my_account('DELETE')$$, 'active_bookings', '0009: accepted booking blocks deletion');
select t.logout();
select t.login(:N1);
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.hc)$$, '1', '0009: assigned nurse can read private details before deletion');
select t.logout();
update bookings set status='completed', completed_at=now() where case_id=(select id from t.hc);   -- simulate the finished job (superuser)
update nursing_cases set status='completed' where id=(select id from t.hc);

select t.login('f0000000-0000-0000-0000-000000000002');
select t.eq($$select public.delete_my_account('DELETE')->>'mode'$$, 'anonymised', '0009: account with history is anonymised, not removed');
select t.logout();
select t.eq($$select full_name||'/'||status::text||'/'||(phone is null)::text from profiles where id='f0000000-0000-0000-0000-000000000002'$$, 'Deleted user/suspended/true', '0009: personal data erased and login disabled');
select t.eq($$select (email like 'deleted-%@deleted.invalid')::text from auth.users where id='f0000000-0000-0000-0000-000000000002'$$, 'true', '0009: e-mail address released');
select t.eq($$select count(*)::text from bookings where case_id=(select id from t.hc) and status='completed'$$, '1', '0009: the booking record is preserved for the nurse');
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.hc)$$, '1', '0009: medical details are NOT deleted at account deletion (retention applies)');
select t.eq($$select status::text from nursing_cases where id=(select id from t.hc)$$, 'completed', '0009: finished case stays as it was');
select t.login(:N1);
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.hc)$$, '0', '0009: nurse loses access to private details after the owner deleted the account');
select t.logout();
select t.login(:A);
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.hc)$$, '1', '0009: admin can still access retained details');
select t.logout();

-- retention policy (admin-controlled)
select t.login(:P1);
select t.err($$select public.set_retention_days(90)$$, 'forbidden', '0009: only admin can change the retention period');
select t.err($$select public.purge_case_private_details()$$, 'forbidden', '0009: only admin can run the purge');
select t.logout();
select t.login(:A);
select t.err($$select public.set_retention_days(5)$$, 'invalid_retention', '0009: retention below 30 days is refused');
select t.ok($$select public.set_retention_days(365)$$, '0009: admin can set the retention period');
select t.eq($$select (public.purge_case_private_details(true)->>'details_purged')$$, '0', '0009: nothing is purged inside the retention period');
select t.logout();
alter table nursing_cases disable trigger trg_cases_touch;
update nursing_cases set updated_at = now() - interval '400 days' where id=(select id from t.hc);
alter table nursing_cases enable trigger trg_cases_touch;
update profiles set deleted_at = now() - interval '400 days' where id='f0000000-0000-0000-0000-000000000002';
select t.login(:A);
select t.eq($$select (public.purge_case_private_details(true)->>'details_purged')$$, '1', '0009: dry run counts expired details without deleting');
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.hc)$$, '1', '0009: dry run deleted nothing');
select t.eq($$select (public.purge_case_private_details()->>'details_purged')$$, '1', '0009: purge removes expired private details');
select t.eq($$select count(*)::text from case_private_details where case_id=(select id from t.hc)$$, '0', '0009: expired details are gone');
select t.eq($$select count(*)::text from bookings where case_id=(select id from t.hc)$$, '1', '0009: purge does not touch booking records');
select t.eq($$select count(*)::text from audit_log where action in ('retention_purge','retention_days_changed','account_deleted')$$, '4', '0009: privacy actions are audit-logged');
select t.logout();

-- case editing
select t.login('f0000000-0000-0000-0000-000000000004');
select t.ok($$select public.create_nursing_case(jsonb_build_object('title','Editable case title','care_summary','Original summary text','governorate_id','1','start_date',(current_date+20)::text),'{"address":"Old address"}'::jsonb)$$, '0009: owner creates a case to edit');
select t.logout();
create table t.ec as select id from public.nursing_cases where title='Editable case title'; grant select on t.ec to public;
select t.login(:A); update nursing_cases set status='open' where id=(select id from t.ec); select t.logout();
select t.login('f0000000-0000-0000-0000-000000000004');
select t.ok($$select public.update_nursing_case((select id from t.ec), jsonb_build_object('title','Editable case title','care_summary','Original summary text','governorate_id','1','start_date',(current_date+21)::text,'budget_max_usd','90'), '{"address":"New address"}'::jsonb)$$, '0009: owner can edit a live case');
select t.eq($$select status::text from nursing_cases where id=(select id from t.ec)$$, 'open', '0009: minor edit keeps the case live');
select t.eq($$select address from case_private_details where case_id=(select id from t.ec)$$, 'New address', '0009: private details are updated');
select t.ok($$select public.update_nursing_case((select id from t.ec), jsonb_build_object('title','Editable case, new title','care_summary','Original summary text','governorate_id','1','start_date',(current_date+21)::text), '{"address":"New address"}'::jsonb)$$, '0009: owner can change the title');
select t.eq($$select status::text from nursing_cases where id=(select id from t.ec)$$, 'pending_review', '0009: changing the title sends the case back to admin review');
select t.err($$select public.update_nursing_case((select id from t.ec), jsonb_build_object('title','Editable case, new title','care_summary','Original summary text','governorate_id','1','start_date',(current_date-3)::text), '{}'::jsonb)$$, 'start_in_past', '0009: edited start date cannot be in the past');
select t.logout();
select t.login(:P2);
select t.err($$select public.update_nursing_case((select id from t.ec), jsonb_build_object('title','Hijacked title here','care_summary','Hijacked summary text','governorate_id','1','start_date',(current_date+21)::text), '{}'::jsonb)$$, 'not_found', '0009: another user cannot edit someone else''s case');
select t.logout();
select t.login('f0000000-0000-0000-0000-000000000004');
select t.err($$select public.update_nursing_case((select id from t.hc), '{}'::jsonb)$$, 'not_found', '0009: cannot edit a case you do not own');
select t.logout();

-- ---------------------------------------------------------------- suspension
select t.login(:A);
select t.ok($$update profiles set status='suspended' where id=(select n2 from t.ids)$$, 'admin can suspend an account');
select t.logout();
select t.eq($$select count(*)::text from nurse_profiles where id=(select n2p from t.ids) and is_published$$, '0', 'suspended nurse is taken offline');
select t.login(:N2);
select t.err($$insert into messages(sender_id,recipient_id,body) values ((select n2 from t.ids),(select p1 from t.ids),'hi')$$, 'row-level security', 'suspended user cannot send messages');
select t.logout();

-- ---------------------------------------------------------------- 0010 applicant privacy
select t.login(:N1);
select t.eq($$select count(*)::text from nursing_cases where owner_id <> auth.uid()$$, '0', '0010: a nurse cannot read base case rows she does not own');
select t.eq($$select (count(*) >= 1)::text from participant_cases$$, 'true', '0010: nurse who applied can read the case via the participant view');
select t.eq($$select count(*)::text from information_schema.columns where table_name='participant_cases' and column_name in ('owner_id','admin_note')$$, '0', '0010: participant view hides owner_id and admin_note');
select t.logout();
select t.login('f0000000-0000-0000-0000-000000000004');
select t.eq($$select count(*)::text from participant_cases$$, '0', '0010: user with no applications sees no participant cases');
select t.logout();
set role anon;
select t.err($$select count(*) from participant_cases$$, 'permission denied', '0010: anon cannot read participant view');
reset role;


-- ---------------------------------------------------------------- 0011 professional categories (WRITTEN, NOT YET EXECUTED)
select t.logout();
update platform_settings set value='true'::jsonb where key='require_complete_documents';
-- the older suspension section left nurse 2's account suspended; reactivate it so this section tests the new rules, not the old suspension
update profiles set status='active' where id=(select n2 from t.ids);
select t.eq($$select count(*)::text from professional_categories$$, '5', '0011: five categories exist');
select t.eq($$select count(*)::text from professional_categories where is_active$$, '4', '0011: four categories are active');
select t.eq($$select is_active::text from professional_categories where code='health_aide'$$, 'false', '0011: health aide is disabled');
select t.eq($$select count(*)::text from category_scope_rules where independent_home_care <> 'unset'$$, '0', '0011: every independent home-care rule starts UNSET');
select t.err($$update category_scope_rules set independent_home_care='allowed' where id=(select min(id) from category_scope_rules)$$, 'check', '0011: a rule cannot leave UNSET without a written source');
select t.ok($$update category_scope_rules set independent_home_care='allowed', source_note='Written confirmation ref 1', confirmed_by='test', confirmed_on=current_date where id=(select min(id) from category_scope_rules)$$, '0011: with a source note a rule can change (superuser)');
update category_scope_rules set independent_home_care='unset', source_note=null, confirmed_by=null, confirmed_on=null;

select t.login(:N1);
select t.eq($$with u as (update category_scope_rules set independent_home_care='not_allowed', source_note='hack attempt', confirmed_on=current_date returning 1) select count(*)::text from u$$, '0', '0011: a nurse cannot edit scope rules');
select t.err($$update nurse_profiles set category_id=(select id from professional_categories where code='health_aide') where id=(select n1p from t.ids)$$, 'category_invalid', '0011: disabled category cannot be chosen');
select t.ok($$update nurse_profiles set category_id=(select id from professional_categories where code='technical_nurse') where id=(select n1p from t.ids)$$, '0011: nurse can choose an active category');
select t.eq($$select count(*)::text from nurse_document_checklist((select n1p from t.ids))$$, '4', '0011: technical nurse checklist has four required documents');
select t.logout();

-- verified nurse changing category goes back to review
update nurse_profiles set verification_status='verified', verified_at=now(), is_published=true, category_id=null, suspended_at=null where id=(select n2p from t.ids);
select t.login(:N2);
select t.ok($$update nurse_profiles set category_id=(select id from professional_categories where code='nurse') where id=(select n2p from t.ids)$$, '0011: verified nurse can change category');
select t.logout();
select t.eq($$select verification_status::text from nurse_profiles where id=(select n2p from t.ids)$$, 'pending', '0011: category change sends a verified nurse back to review');

-- admin cannot verify without required documents; can once they are approved
select t.login(:A);
select t.err($$update nurse_profiles set verification_status='verified' where id=(select n2p from t.ids)$$, 'verification_incomplete', '0011: admin cannot verify without approved documents');
select t.logout();
insert into certificates (nurse_id, kind, title, file_path, status)
select (select n2p from t.ids), k, 'test ' || k, 'test/' || k, 'approved' from unnest(array['mph_permit','order_registration','degree','id_document']) k;
select t.login(:A);
select t.ok($$update nurse_profiles set verification_status='verified' where id=(select n2p from t.ids)$$, '0011: admin can verify once all required documents are approved');
select t.logout();
select t.eq($$select verification_status::text from nurse_profiles where id=(select n2p from t.ids)$$, 'verified', '0011: the profile really is verified after admin approval');
update nurse_profiles set is_published=true where id=(select n2p from t.ids);

-- suspension
select t.login(:A);
select t.err($$select admin_set_suspension((select n2p from t.ids), true, '')$$, 'reason', '0011: suspension needs a reason');
select t.ok($$select admin_set_suspension((select n2p from t.ids), true, 'Document under review')$$, '0011: admin can suspend a professional');
select t.logout();
select t.eq($$select count(*)::text from nurse_profiles where id=(select n2p from t.ids) and is_published$$, '0', '0011: suspension takes the profile offline');
select t.login(:N2);
select t.ok($$update nurse_profiles set is_published=true where id=(select n2p from t.ids)$$, '0011: owner update runs');
select t.eq($$select is_published::text from nurse_profiles where id=(select n2p from t.ids)$$, 'false', '0011: owner cannot republish while suspended');
select t.err($$select admin_set_suspension((select n2p from t.ids), false)$$, 'forbidden', '0011: owner cannot lift a suspension');
select t.logout();
select t.login(:A);
select t.ok($$select admin_set_suspension((select n2p from t.ids), false)$$, '0011: admin can reinstate');
select t.logout();
select t.eq($$select (suspended_at is null)::text from nurse_profiles where id=(select n2p from t.ids)$$, 'true', '0011: suspension is really lifted after reinstating');
select t.eq($$select (count(*) >= 2)::text from verification_events where nurse_id=(select n2p from t.ids)$$, 'true', '0011: history records the actions');

-- non-Lebanese professionals stay unavailable until eligibility is verified
update nurse_profiles set is_published=true where id=(select n2p from t.ids);
select t.login(:N2);
select t.ok($$update nurse_private set is_non_lebanese=true where nurse_id=(select n2p from t.ids)$$, '0011: nurse can declare non-Lebanese status');
select t.eq($$select eligibility_status from nurse_private where nurse_id=(select n2p from t.ids)$$, 'pending', '0011: declared non-Lebanese starts as pending');
select t.eq($$select is_published::text from nurse_profiles where id=(select n2p from t.ids)$$, 'false', '0011: pending eligibility takes the profile offline');
select t.err($$update nurse_private set is_non_lebanese=false where nurse_id=(select n2p from t.ids)$$, 'insufficient_privilege', '0011: nurse cannot undo the declaration');
select t.logout();
select t.login(:A);
select t.ok($$select admin_set_eligibility((select n2p from t.ids), 'verified', 'permit checked')$$, '0011: admin can verify eligibility');
select t.logout();
update nurse_private set is_non_lebanese=false where nurse_id=(select n2p from t.ids);
update nurse_profiles set is_published=true where id=(select n2p from t.ids);

-- supervision and scope enforcement on applications
-- earlier sections finished/closed the shared case: reopen it for the supervision and scope checks
update nursing_cases set status='open' where id=(select id from t.c);
delete from applications where nurse_id=(select n1p from t.ids);
update nurse_profiles set verification_status='verified', is_published=true, suspended_at=null where id=(select n1p from t.ids);
select t.login(:N1);
select t.err($$insert into applications(case_id,nurse_id) select id,(select n1p from t.ids) from t.c$$, 'supervision_required', '0011: technical nurse needs an approved supervisor to apply');
select t.ok($$insert into supervision_arrangements(nurse_id,supervisor_type,supervisor_name,status) values ((select n1p from t.ids),'physician','Dr Test','approved')$$, '0011: nurse can request supervision');
select t.eq($$select status from supervision_arrangements where nurse_id=(select n1p from t.ids)$$, 'pending', '0011: nurse cannot self-approve supervision');
select t.err($$insert into applications(case_id,nurse_id) select id,(select n1p from t.ids) from t.c$$, 'supervision_required', '0011: pending supervision is not enough');
select t.logout();
select t.login(:A);
select t.ok($$update supervision_arrangements set status='approved' where nurse_id=(select n1p from t.ids)$$, '0011: admin approves supervision');
select t.logout();
select t.login(:N1);
select t.ok($$insert into applications(case_id,nurse_id) select id,(select n1p from t.ids) from t.c$$, '0011: technical nurse with approved supervision can apply');
select t.logout();
delete from applications where nurse_id=(select n1p from t.ids);
update category_scope_rules set independent_home_care='not_allowed', source_note='Test confirmation 2', confirmed_on=current_date
  where category_id=(select id from professional_categories where code='technical_nurse') and specialization_id is null;
select t.login(:N1);
select t.err($$insert into applications(case_id,nurse_id) select id,(select n1p from t.ids) from t.c$$, 'scope_not_allowed', '0011: an explicit not_allowed rule blocks the application');
select t.logout();
update category_scope_rules set independent_home_care='unset', source_note=null, confirmed_by=null, confirmed_on=null;

-- document expiry, history privacy, admin batch action
update certificates set expires_on = current_date - 1 where nurse_id=(select n2p from t.ids) and kind='mph_permit';
select t.login(:A);
select t.eq($$select (public.expire_professional_documents(true) >= 1)::text$$, 'true', '0011: dry run finds profiles with expired documents');
select t.eq($$select (public.expire_professional_documents(false) >= 1)::text$$, 'true', '0011: expiry check demotes them');
select t.logout();
select t.eq($$select verification_status::text from nurse_profiles where id=(select n2p from t.ids)$$, 'pending', '0011: expired permit sends the profile back to review');
select t.login(:N1);
select t.eq($$select count(*)::text from verification_events where nurse_id=(select n2p from t.ids)$$, '0', '0011: other users cannot read someone else history');
select t.err($$select expire_professional_documents(false)$$, 'forbidden', '0011: a nurse cannot run the expiry job');
select t.logout();
select t.login(:A);
select t.ok($$select admin_require_categories()$$, '0011: admin can send uncategorised verified profiles back to review');
select t.logout();
select t.eq($$select count(*)::text from nurse_profiles where verification_status='verified' and category_id is null$$, '0', '0011: no verified profile is left without a category');

rollback;
\echo
\echo ALL TESTS PASSED
