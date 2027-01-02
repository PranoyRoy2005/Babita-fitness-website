-- =====================================================================
-- BABITA FITNESS — PHASE 4 MIGRATION: DATABASE INTEGRITY FINALIZATION
-- Safe, idempotent migration for existing Supabase databases.
-- Preserves all existing students, batches, attendance, fees, weights,
-- and inquiries. Never drops tables or wipes business data.
-- =====================================================================

begin;

-- ---------------------------------------------------------------------
-- 1. Automatic updated_at timestamp helper
-- ---------------------------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

alter table public.users add column if not exists updated_at timestamptz not null default now();
alter table public.student_profiles add column if not exists updated_at timestamptz not null default now();
alter table public.batches add column if not exists updated_at timestamptz not null default now();
alter table public.attendance add column if not exists updated_at timestamptz not null default now();
alter table public.fees add column if not exists updated_at timestamptz not null default now();
alter table public.monthly_weights add column if not exists updated_at timestamptz not null default now();
alter table public.coaching_inquiries add column if not exists updated_at timestamptz not null default now();

drop trigger if exists trg_users_updated_at on public.users;
create trigger trg_users_updated_at
  before update on public.users
  for each row execute function public.set_updated_at();

drop trigger if exists trg_student_profiles_updated_at on public.student_profiles;
create trigger trg_student_profiles_updated_at
  before update on public.student_profiles
  for each row execute function public.set_updated_at();

drop trigger if exists trg_batches_updated_at on public.batches;
create trigger trg_batches_updated_at
  before update on public.batches
  for each row execute function public.set_updated_at();

drop trigger if exists trg_attendance_updated_at on public.attendance;
create trigger trg_attendance_updated_at
  before update on public.attendance
  for each row execute function public.set_updated_at();

drop trigger if exists trg_fees_updated_at on public.fees;
create trigger trg_fees_updated_at
  before update on public.fees
  for each row execute function public.set_updated_at();

drop trigger if exists trg_monthly_weights_updated_at on public.monthly_weights;
create trigger trg_monthly_weights_updated_at
  before update on public.monthly_weights
  for each row execute function public.set_updated_at();

drop trigger if exists trg_coaching_inquiries_updated_at on public.coaching_inquiries;
create trigger trg_coaching_inquiries_updated_at
  before update on public.coaching_inquiries
  for each row execute function public.set_updated_at();

-- ---------------------------------------------------------------------
-- 2. Protect historical records with ON DELETE RESTRICT foreign keys
-- Prevents accidental deletion of students or batches from wiping out
-- past attendance, fee payments, or monthly weight entries.
-- ---------------------------------------------------------------------
do $$
declare
  v_con text;
begin
  -- attendance.student_id -> student_profiles(user_id)
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.attendance'::regclass
    and contype = 'f'
    and conkey = array[
      (select attnum from pg_attribute where attrelid = 'public.attendance'::regclass and attname = 'student_id')
    ];
  if v_con is not null then
    execute format('alter table public.attendance drop constraint %I', v_con);
  end if;
  alter table public.attendance
    add constraint fk_attendance_student_restrict
    foreign key (student_id) references public.student_profiles(user_id) on delete restrict;

  -- attendance.batch_id -> batches(id)
  v_con := null;
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.attendance'::regclass
    and contype = 'f'
    and conkey = array[
      (select attnum from pg_attribute where attrelid = 'public.attendance'::regclass and attname = 'batch_id')
    ];
  if v_con is not null then
    execute format('alter table public.attendance drop constraint %I', v_con);
  end if;
  alter table public.attendance
    add constraint fk_attendance_batch_restrict
    foreign key (batch_id) references public.batches(id) on delete restrict;

  -- fees.student_id -> student_profiles(user_id)
  v_con := null;
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.fees'::regclass
    and contype = 'f'
    and conkey = array[
      (select attnum from pg_attribute where attrelid = 'public.fees'::regclass and attname = 'student_id')
    ];
  if v_con is not null then
    execute format('alter table public.fees drop constraint %I', v_con);
  end if;
  alter table public.fees
    add constraint fk_fees_student_restrict
    foreign key (student_id) references public.student_profiles(user_id) on delete restrict;

  -- monthly_weights.student_id -> student_profiles(user_id)
  v_con := null;
  select conname into v_con
  from pg_constraint
  where conrelid = 'public.monthly_weights'::regclass
    and contype = 'f'
    and conkey = array[
      (select attnum from pg_attribute where attrelid = 'public.monthly_weights'::regclass and attname = 'student_id')
    ];
  if v_con is not null then
    execute format('alter table public.monthly_weights drop constraint %I', v_con);
  end if;
  alter table public.monthly_weights
    add constraint fk_monthly_weights_student_restrict
    foreign key (student_id) references public.student_profiles(user_id) on delete restrict;
end $$;

-- ---------------------------------------------------------------------
-- 3. Additional unique constraints & lookup indexes
-- ---------------------------------------------------------------------
create unique index if not exists uq_fees_admission_student
  on public.fees (student_id)
  where fee_category = 'admission';

create unique index if not exists uq_users_email_lower
  on public.users (lower(email));

create index if not exists idx_fees_category_status
  on public.fees (fee_category, status);

-- ---------------------------------------------------------------------
-- 4. Preserve settled payment history (no silent delete or alteration)
-- ---------------------------------------------------------------------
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

-- Refresh PostgREST schema cache
notify pgrst, 'reload schema';

commit;
