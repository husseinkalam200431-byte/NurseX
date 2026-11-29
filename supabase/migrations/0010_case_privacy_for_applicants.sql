-- 0010: stop applicant / assigned nurses from reading the base nursing_cases row.
-- Before: cases_select let any case participant read the whole row, including owner_id and admin_note.
-- After : only the owner and admins read the base table. Participants read a safe view instead.

drop policy if exists cases_select on public.nursing_cases;
create policy cases_select on public.nursing_cases for select
  using (owner_id = auth.uid() or public.is_admin());

-- Safe projection for nurses / agencies that applied to, or are booked on, a case.
-- Runs with the view owner's rights but only returns rows the caller participates in. No owner_id, no admin_note.
create or replace view public.participant_cases as
select c.id, c.title, c.care_summary, c.status, c.specialization_id, c.patient_age_group, c.patient_gender,
       c.governorate_id, c.city_id, c.start_date, c.duration_days, c.shift, c.hours_per_day,
       c.budget_min_usd, c.budget_max_usd, c.price_unit, c.preferred_gender, c.owner_role, c.created_at
from public.nursing_cases c
where public.is_case_participant(c.id);

revoke all on public.participant_cases from public, anon;
grant select on public.participant_cases to authenticated;
