-- =====================================================================
-- BABITA FITNESS — MIGRATION: INDIVIDUAL STUDENT FEE DUE DAYS & DATES
-- Safe, idempotent migration preserving all existing student & fee rows.
-- Run this in the Supabase SQL Editor on existing databases.
-- =====================================================================

begin;

-- 1. Add individual fee_due_day (1..31) to student_profiles.
-- Existing rows receive a safe default of 5 without overwriting any profile data.
alter table public.student_profiles
  add column if not exists fee_due_day integer not null default 5;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conname = 'chk_student_profiles_fee_due_day'
      and conrelid = 'public.student_profiles'::regclass
  ) then
    alter table public.student_profiles
      add constraint chk_student_profiles_fee_due_day
      check (fee_due_day >= 1 and fee_due_day <= 31);
  end if;
end $$;

-- 2. Create short-month safe due date calculator (handles Feb 28/29, 30-day months).
create or replace function public.calculate_monthly_due_date(
  p_month_year text,
  p_due_day integer
)
returns date
language plpgsql
immutable
as $$
declare
  v_month_start date;
  v_days_in_month integer;
  v_clamped_day integer;
begin
  if p_month_year !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    raise exception 'Invalid month_year format (%). Expected YYYY-MM.', p_month_year;
  end if;
  if p_due_day < 1 or p_due_day > 31 then
    raise exception 'Invalid fee_due_day (%). Must be between 1 and 31.', p_due_day;
  end if;

  v_month_start := to_date(p_month_year || '-01', 'YYYY-MM-DD');
  v_days_in_month := extract(day from (v_month_start + interval '1 month' - interval '1 day'))::integer;
  v_clamped_day := least(p_due_day, v_days_in_month);

  return (v_month_start + (v_clamped_day - 1))::date;
end;
$$;

-- 3. Add due_date and due_date_overridden columns to fees (nullable first for safe backfill).
alter table public.fees
  add column if not exists due_date date;

alter table public.fees
  add column if not exists due_date_overridden boolean not null default false;

-- 4. Backfill existing fee rows that do not yet have a due_date using each student's fee_due_day.
-- Existing non-null due_date values are preserved untouched.
update public.fees f
set due_date = public.calculate_monthly_due_date(f.month_year, sp.fee_due_day)
from public.student_profiles sp
where sp.user_id = f.student_id
  and f.due_date is null;

-- 5. Enforce NOT NULL once every row has an actual due_date.
alter table public.fees
  alter column due_date set not null;

create index if not exists idx_fees_due_date
  on public.fees (due_date desc);

-- 6. Auto-populate due_date on INSERT when omitted using the student's current fee_due_day.
-- Changing student_profiles.fee_due_day later does NOT alter existing fee rows.
create or replace function public.trg_set_fee_due_date()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_student_due_day integer;
begin
  if new.due_date is null then
    select sp.fee_due_day into v_student_due_day
    from public.student_profiles sp
    where sp.user_id = new.student_id;

    if v_student_due_day is null then
      raise exception 'Student profile not found for student_id %.', new.student_id;
    end if;

    new.due_date := public.calculate_monthly_due_date(new.month_year, v_student_due_day);
    new.due_date_overridden := false;
  end if;
  return new;
end;
$$;

drop trigger if exists set_fee_due_date_before_insert on public.fees;
create trigger set_fee_due_date_before_insert
  before insert on public.fees
  for each row
  execute function public.trg_set_fee_due_date();

-- 7. Drop legacy global-due-day function and replace with record due_date-based check.
drop function if exists public.compute_fee_overdue(text, text, integer);

create or replace function public.compute_fee_overdue(
  p_status text,
  p_due_date date
)
returns boolean
language sql
stable
as $$
  select p_status = 'pending' and p_due_date is not null and current_date > p_due_date;
$$;

commit;
