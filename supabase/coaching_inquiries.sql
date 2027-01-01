-- =====================================================================
-- Babita Fitness — Division 3: coaching_inquiries Table & RLS Policies
-- Ready to run in Supabase SQL Editor when connecting a live backend.
-- =====================================================================

create extension if not exists "pgcrypto";

-- 1. Application / Inquiry Table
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
  created_at timestamptz not null default now()
);

-- Helpful index for duplicate check and admin listing
create index if not exists idx_coaching_inquiries_created_at
  on public.coaching_inquiries (created_at desc);

create index if not exists idx_coaching_inquiries_phone_status
  on public.coaching_inquiries (phone_number, inquiry_status);

-- 2. Enable Row-Level Security (RLS)
alter table public.coaching_inquiries enable row level security;

-- Helper check: authenticated studio administrator
-- Expects an `admin_users` table OR app_metadata role = 'admin'.
create or replace function public.is_studio_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (auth.jwt() -> 'app_metadata' ->> 'role') = 'admin',
    false
  );
$$;

-- 3. Security Policies
-- Public visitors (anon) and signed-in users may SUBMIT a new application only.
-- They cannot force status other than 'New' and cannot mark student_account_created = true.
drop policy if exists "Public can submit coaching inquiries" on public.coaching_inquiries;
create policy "Public can submit coaching inquiries"
  on public.coaching_inquiries
  for insert
  to anon, authenticated
  with check (
    inquiry_status = 'New'
    and student_account_created = false
  );

-- Only studio administrators may view applications.
-- Public visitors and regular students cannot read other applications.
drop policy if exists "Only admin can view coaching inquiries" on public.coaching_inquiries;
create policy "Only admin can view coaching inquiries"
  on public.coaching_inquiries
  for select
  to authenticated
  using (public.is_studio_admin());

-- Only studio administrators may update status/notes.
drop policy if exists "Only admin can update coaching inquiries" on public.coaching_inquiries;
create policy "Only admin can update coaching inquiries"
  on public.coaching_inquiries
  for update
  to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

-- Only studio administrators may delete applications.
drop policy if exists "Only admin can delete coaching inquiries" on public.coaching_inquiries;
create policy "Only admin can delete coaching inquiries"
  on public.coaching_inquiries
  for delete
  to authenticated
  using (public.is_studio_admin());
