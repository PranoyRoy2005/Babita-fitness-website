-- =====================================================================
-- BABITA FITNESS — PHASE 5 MIGRATION: SECURITY & RLS HARDENING
-- Safe, idempotent migration confirming strict least-privilege grants
-- so anonymous visitors can only submit coaching inquiries and helper
-- functions cannot be executed by unauthenticated callers.
-- =====================================================================

begin;

-- Explicitly revoke all table access from anon before granting inquiry INSERT only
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
grant insert on table public.coaching_inquiries to anon;

-- Ensure RLS is strictly enabled on every table
alter table public.users enable row level security;
alter table public.student_profiles enable row level security;
alter table public.batches enable row level security;
alter table public.batch_enrollments enable row level security;
alter table public.attendance enable row level security;
alter table public.fees enable row level security;
alter table public.monthly_weights enable row level security;
alter table public.coaching_inquiries enable row level security;

-- Lock down privileged helper functions from anonymous execution
revoke execute on function public.is_studio_admin() from anon, public;
revoke execute on function public.is_active_student() from anon, public;
revoke execute on function public.calculate_monthly_due_date(text, integer) from anon, public;
revoke execute on function public.compute_fee_overdue(text, date) from anon, public;

grant execute on function public.is_studio_admin() to authenticated, service_role;
grant execute on function public.is_active_student() to authenticated, service_role;
grant execute on function public.calculate_monthly_due_date(text, integer) to authenticated, service_role;
grant execute on function public.compute_fee_overdue(text, date) to authenticated, service_role;

notify pgrst, 'reload schema';

commit;
