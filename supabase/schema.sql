-- =====================================================================
-- BABITA FITNESS — DIVISION 4 CENTRALIZED SUPABASE DATABASE SCHEMA
-- Tables: users, student_profiles, batches, batch_enrollments,
--         attendance, fees, monthly_weights, coaching_inquiries
-- Security: Strict Row-Level Security (RLS) on every table.
-- =====================================================================

create extension if not exists "pgcrypto";

-- ---------------------------------------------------------------------
-- 1. users (linked to auth.users)
-- ---------------------------------------------------------------------
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  phone text,
  role text not null check (role in ('admin', 'student')),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists uq_users_email_lower on public.users (lower(email));
create index if not exists idx_users_role_active on public.users (role, is_active);

-- Shared updated_at timestamp trigger function
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- ---------------------------------------------------------------------
-- Helper functions for RLS (SECURITY DEFINER avoids recursive RLS reads)
-- ---------------------------------------------------------------------
create or replace function public.is_studio_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'admin'
      and u.is_active = true
  );
$$;

create or replace function public.is_active_student()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.users u
    where u.id = auth.uid()
      and u.role = 'student'
      and u.is_active = true
  );
$$;

-- ---------------------------------------------------------------------
-- 2. student_profiles (1-to-1 with users.id)
-- ---------------------------------------------------------------------
create table if not exists public.student_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  full_name text not null,
  age integer not null check (age >= 5 and age <= 120),
  phone_number text not null,
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  class_type text not null check (class_type in ('personal', 'group')),
  fee_due_day integer not null default 5 check (fee_due_day >= 1 and fee_due_day <= 31),
  joined_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_student_profiles_class_type
  on public.student_profiles (class_type);

-- ---------------------------------------------------------------------
-- 3. batches (yoga class schedule)
-- ---------------------------------------------------------------------
create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  batch_name text not null,
  class_type text not null check (class_type in ('personal', 'group')),
  start_time time not null,
  end_time time not null,
  days_of_week text[] not null check (cardinality(days_of_week) >= 1),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_batch_time_order check (end_time > start_time)
);

create index if not exists idx_batches_class_type on public.batches (class_type);

-- ---------------------------------------------------------------------
-- 4. batch_enrollments (connects students and batches)
-- ---------------------------------------------------------------------
create table if not exists public.batch_enrollments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references public.batches(id) on delete cascade,
  student_id uuid not null references public.student_profiles(user_id) on delete cascade,
  enrolled_at timestamptz not null default now(),
  constraint uq_batch_enrollment unique (batch_id, student_id)
);

create index if not exists idx_batch_enrollments_student
  on public.batch_enrollments (student_id);

create index if not exists idx_batch_enrollments_batch
  on public.batch_enrollments (batch_id);

-- ---------------------------------------------------------------------
-- 5. attendance (prevents duplicate entry per student + batch + date)
-- ---------------------------------------------------------------------
create table if not exists public.attendance (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(user_id) on delete restrict,
  batch_id uuid not null references public.batches(id) on delete restrict,
  date date not null,
  status text not null check (status in ('present', 'absent', 'trainer_off')),
  note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_attendance_student_batch_date unique (student_id, batch_id, date)
);

create index if not exists idx_attendance_student_date
  on public.attendance (student_id, date desc);

create index if not exists idx_attendance_batch_date
  on public.attendance (batch_id, date desc);

-- ---------------------------------------------------------------------
-- Helper: calculate actual calendar due date for YYYY-MM and day 1..31,
-- clamping shorter months (e.g., day 31 in Feb -> Feb 28 / Feb 29).
-- ---------------------------------------------------------------------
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

-- ---------------------------------------------------------------------
-- 6. fees (admission & recurring monthly fee records)
-- Stores each record's actual due_date calculated from the student's
-- individual fee_due_day (or manually overridden by the administrator).
-- Prevents duplicate monthly fees for the same student and month_year.
-- ---------------------------------------------------------------------
create table if not exists public.fees (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(user_id) on delete restrict,
  fee_category text not null check (fee_category in ('admission', 'monthly')),
  month_year text not null check (month_year ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  amount numeric(10, 2) not null check (amount >= 0),
  due_date date not null,
  due_date_overridden boolean not null default false,
  status text not null default 'pending' check (status in ('paid', 'pending')),
  paid_on date,
  payment_mode text check (payment_mode in ('UPI', 'Cash', 'Bank Transfer')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_fee_payment_consistency check (
    (status = 'paid' and paid_on is not null and payment_mode is not null)
    or (status = 'pending')
  )
);

create unique index if not exists uq_fees_monthly_student_period
  on public.fees (student_id, month_year)
  where fee_category = 'monthly';

create unique index if not exists uq_fees_admission_student
  on public.fees (student_id)
  where fee_category = 'admission';

create index if not exists idx_fees_student_status
  on public.fees (student_id, status);

create index if not exists idx_fees_category_status
  on public.fees (fee_category, status);

create index if not exists idx_fees_month_year
  on public.fees (month_year desc);

create index if not exists idx_fees_due_date
  on public.fees (due_date desc);

-- Auto-populate due_date on INSERT when omitted using the student's own fee_due_day.
-- Existing records are never altered when a student's fee_due_day changes later.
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

-- Computes overdue status strictly from the individual fee record's stored due_date.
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

-- Preserve settled payment history (no silent delete or alteration)
create or replace function public.trg_protect_paid_fee()
returns trigger
language plpgsql
as $$
begin
  if tg_op = 'DELETE' then
    if old.status = 'paid' then
      raise exception 'Paid fee records are permanently preserved and cannot be deleted.';
    end if;
    return old;
  end if;

  if tg_op = 'UPDATE' and old.status = 'paid' then
    if new.status <> 'paid'
       or new.student_id <> old.student_id
       or new.fee_category <> old.fee_category
       or new.month_year <> old.month_year
       or new.amount <> old.amount
       or new.due_date <> old.due_date
       or new.paid_on is distinct from old.paid_on
       or new.payment_mode is distinct from old.payment_mode then
      raise exception 'Settled payment records cannot be altered or reverted to pending.';
    end if;
  end if;

  return new;
end;
$$;

drop trigger if exists protect_paid_fee_before_change on public.fees;
create trigger protect_paid_fee_before_change
  before update or delete on public.fees
  for each row execute function public.trg_protect_paid_fee();

-- ---------------------------------------------------------------------
-- 7. monthly_weights (one entry per student per month_year)
-- ---------------------------------------------------------------------
create table if not exists public.monthly_weights (
  id uuid primary key default gen_random_uuid(),
  student_id uuid not null references public.student_profiles(user_id) on delete restrict,
  month_year text not null check (month_year ~ '^\d{4}-(0[1-9]|1[0-2])$'),
  weight_kg numeric(5, 2) not null check (weight_kg > 15 and weight_kg < 350),
  recorded_date date not null default current_date,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint uq_monthly_weight_student_period unique (student_id, month_year)
);

create index if not exists idx_monthly_weights_student_month
  on public.monthly_weights (student_id, month_year desc);

-- ---------------------------------------------------------------------
-- 8. coaching_inquiries (public admission application form)
-- ---------------------------------------------------------------------
create table if not exists public.coaching_inquiries (
  id uuid primary key default gen_random_uuid(),
  full_name text not null,
  age integer not null check (age >= 5 and age <= 120),
  gender text,
  phone_number text not null,
  email text,
  emergency_contact_name text not null,
  emergency_contact_phone text not null,
  preferred_class_type text not null check (preferred_class_type in ('Personal Yoga', 'Group Yoga')),
  preferred_class_timing text not null,
  previous_experience text not null,
  wellness_goals text,
  additional_information text,
  inquiry_status text not null default 'New' check (inquiry_status in ('New', 'Under Review', 'Accepted', 'Rejected')),
  admin_notes text,
  student_account_created boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Automatic updated_at triggers
drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_student_profiles_updated_at on public.student_profiles;
create trigger trg_student_profiles_updated_at before update on public.student_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_batches_updated_at on public.batches;
create trigger trg_batches_updated_at before update on public.batches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_attendance_updated_at on public.attendance;
create trigger trg_attendance_updated_at before update on public.attendance
  for each row execute function public.set_updated_at();

drop trigger if exists trg_fees_updated_at on public.fees;
create trigger trg_fees_updated_at before update on public.fees
  for each row execute function public.set_updated_at();

drop trigger if exists trg_monthly_weights_updated_at on public.monthly_weights;
create trigger trg_monthly_weights_updated_at before update on public.monthly_weights
  for each row execute function public.set_updated_at();

drop trigger if exists trg_coaching_inquiries_updated_at on public.coaching_inquiries;
create trigger trg_coaching_inquiries_updated_at before update on public.coaching_inquiries
  for each row execute function public.set_updated_at();

create index if not exists idx_coaching_inquiries_created_at
  on public.coaching_inquiries (created_at desc);

create index if not exists idx_coaching_inquiries_phone_status
  on public.coaching_inquiries (phone_number, inquiry_status);

-- =====================================================================
-- ROW-LEVEL SECURITY (RLS) ON ALL 8 TABLES
-- =====================================================================

alter table public.users enable row level security;
alter table public.student_profiles enable row level security;
alter table public.batches enable row level security;
alter table public.batch_enrollments enable row level security;
alter table public.attendance enable row level security;
alter table public.fees enable row level security;
alter table public.monthly_weights enable row level security;
alter table public.coaching_inquiries enable row level security;

-- 1. users policies
drop policy if exists "Admin full access on users" on public.users;
create policy "Admin full access on users"
  on public.users for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Users can read own account row" on public.users;
create policy "Users can read own account row"
  on public.users for select to authenticated
  using (id = auth.uid());

-- 2. student_profiles policies
drop policy if exists "Admin full access on student_profiles" on public.student_profiles;
create policy "Admin full access on student_profiles"
  on public.student_profiles for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Students read own profile" on public.student_profiles;
create policy "Students read own profile"
  on public.student_profiles for select to authenticated
  using (user_id = auth.uid() and public.is_active_student());

-- 3. batches policies
drop policy if exists "Admin full access on batches" on public.batches;
create policy "Admin full access on batches"
  on public.batches for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Students read enrolled batches" on public.batches;
create policy "Students read enrolled batches"
  on public.batches for select to authenticated
  using (
    public.is_active_student()
    and exists (
      select 1 from public.batch_enrollments be
      where be.batch_id = batches.id
        and be.student_id = auth.uid()
    )
  );

-- 4. batch_enrollments policies
drop policy if exists "Admin full access on batch_enrollments" on public.batch_enrollments;
create policy "Admin full access on batch_enrollments"
  on public.batch_enrollments for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Students read own enrollments" on public.batch_enrollments;
create policy "Students read own enrollments"
  on public.batch_enrollments for select to authenticated
  using (student_id = auth.uid() and public.is_active_student());

-- 5. attendance policies
drop policy if exists "Admin full access on attendance" on public.attendance;
create policy "Admin full access on attendance"
  on public.attendance for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Students read own attendance" on public.attendance;
create policy "Students read own attendance"
  on public.attendance for select to authenticated
  using (student_id = auth.uid() and public.is_active_student());

-- 6. fees policies
drop policy if exists "Admin full access on fees" on public.fees;
create policy "Admin full access on fees"
  on public.fees for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Students read own fees" on public.fees;
create policy "Students read own fees"
  on public.fees for select to authenticated
  using (student_id = auth.uid() and public.is_active_student());

-- 7. monthly_weights policies
drop policy if exists "Admin full access on monthly_weights" on public.monthly_weights;
create policy "Admin full access on monthly_weights"
  on public.monthly_weights for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

drop policy if exists "Students read own weights" on public.monthly_weights;
create policy "Students read own weights"
  on public.monthly_weights for select to authenticated
  using (student_id = auth.uid() and public.is_active_student());

-- 8. coaching_inquiries policies
drop policy if exists "Public can submit coaching inquiries" on public.coaching_inquiries;
create policy "Public can submit coaching inquiries"
  on public.coaching_inquiries for insert to anon, authenticated
  with check (inquiry_status = 'New' and student_account_created = false);

drop policy if exists "Admin full access on coaching_inquiries" on public.coaching_inquiries;
create policy "Admin full access on coaching_inquiries"
  on public.coaching_inquiries for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

-- =====================================================================
-- EXPLICIT GRANTS (RLS policies above strictly govern row access)
-- =====================================================================
revoke all on table
  public.users,
  public.student_profiles,
  public.batches,
  public.batch_enrollments,
  public.attendance,
  public.fees,
  public.monthly_weights,
  public.coaching_inquiries
from anon;

grant usage on schema public to anon, authenticated, service_role;

-- Public visitors can only submit coaching inquiries (no read/write elsewhere)
grant insert on table public.coaching_inquiries to anon;

-- Signed-in users rely on RLS policies for row-level isolation:
-- admins get full access; active students get read-only access to own rows.
grant select, insert, update, delete on table
  public.users,
  public.student_profiles,
  public.batches,
  public.batch_enrollments,
  public.attendance,
  public.fees,
  public.monthly_weights,
  public.coaching_inquiries
to authenticated;

grant all on table
  public.users,
  public.student_profiles,
  public.batches,
  public.batch_enrollments,
  public.attendance,
  public.fees,
  public.monthly_weights,
  public.coaching_inquiries
to service_role;

revoke execute on function public.is_studio_admin() from anon, public;
revoke execute on function public.is_active_student() from anon, public;
revoke execute on function public.calculate_monthly_due_date(text, integer) from anon, public;
revoke execute on function public.compute_fee_overdue(text, date) from anon, public;

grant execute on function public.is_studio_admin() to authenticated, service_role;
grant execute on function public.is_active_student() to authenticated, service_role;
grant execute on function public.calculate_monthly_due_date(text, integer) to authenticated, service_role;
grant execute on function public.compute_fee_overdue(text, date) to authenticated, service_role;

notify pgrst, 'reload schema';

-- =====================================================================
-- NOTES:
-- 1. Never expose SUPABASE_SERVICE_ROLE_KEY in frontend code.
-- 2. Create the initial admin Auth user in Supabase Auth, then insert:
--      insert into public.users (id, email, role, is_active)
--      select id, email, 'admin', true from auth.users
--      where lower(email) = lower('babita@yourstudio.com');
-- 3. Student accounts are provisioned exclusively via server-side API
--    route POST /api/admin/students using the service-role key.
-- =====================================================================
