-- =====================================================================
-- BABITA FITNESS — CLOUD MEDIA STORAGE & WEBSITE GALLERY MIGRATION
-- Creates:
--   1. Public Storage bucket: site-media (1 GB free-tier quota on Supabase)
--      Supports optimized WebP/JPEG/PNG/GIF images AND MP4/WebM hero videos.
--   2. public.site_settings (shared brand logo, hero media, descriptions, links)
--   3. public.website_gallery_items (public gallery photos & captions)
-- Security:
--   - Anyone can read published website settings & gallery photos/videos.
--   - Only verified active studio administrators can upload, edit, or delete.
-- =====================================================================

-- 1. Create public storage bucket for website media (logo, hero image/video, founder, contact, gallery)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'site-media',
  'site-media',
  true,
  52428800, -- 50 MB max single file (Supabase Free plan limit; used for hero video)
  array[
    'image/webp',
    'image/jpeg',
    'image/png',
    'image/gif',
    'video/mp4',
    'video/webm'
  ]
)
on conflict (id) do update
set
  public = true,
  file_size_limit = 52428800,
  allowed_mime_types = array[
    'image/webp',
    'image/jpeg',
    'image/png',
    'image/gif',
    'video/mp4',
    'video/webm'
  ];

-- Storage RLS policies for site-media bucket
drop policy if exists "Public can view site media" on storage.objects;
create policy "Public can view site media"
  on storage.objects for select
  using (bucket_id = 'site-media');

drop policy if exists "Admin can upload site media" on storage.objects;
create policy "Admin can upload site media"
  on storage.objects for insert to authenticated
  with check (bucket_id = 'site-media' and public.is_studio_admin());

drop policy if exists "Admin can update site media" on storage.objects;
create policy "Admin can update site media"
  on storage.objects for update to authenticated
  using (bucket_id = 'site-media' and public.is_studio_admin())
  with check (bucket_id = 'site-media' and public.is_studio_admin());

drop policy if exists "Admin can delete site media" on storage.objects;
create policy "Admin can delete site media"
  on storage.objects for delete to authenticated
  using (bucket_id = 'site-media' and public.is_studio_admin());

-- 2. Shared public website settings (logo, hero wallpaper/video, portraits, social links, copy)
create table if not exists public.site_settings (
  id text primary key default 'default' check (id = 'default'),
  settings jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

drop trigger if exists trg_site_settings_updated_at on public.site_settings;
create trigger trg_site_settings_updated_at before update on public.site_settings
  for each row execute function public.set_updated_at();

alter table public.site_settings enable row level security;

drop policy if exists "Public can read site settings" on public.site_settings;
create policy "Public can read site settings"
  on public.site_settings for select to anon, authenticated
  using (true);

drop policy if exists "Admin full access on site settings" on public.site_settings;
create policy "Admin full access on site settings"
  on public.site_settings for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

-- 3. Website gallery items (shared across all visitors and devices)
create table if not exists public.website_gallery_items (
  id uuid primary key default gen_random_uuid(),
  title text not null,
  category text not null check (
    category in (
      'Yoga Practice',
      'Group Sessions',
      'Personal Sessions',
      'Wellness Activities',
      'Events & Achievements'
    )
  ),
  caption text not null default '',
  image_url text not null,
  storage_path text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_website_gallery_created_at
  on public.website_gallery_items (sort_order asc, created_at desc);

drop trigger if exists trg_website_gallery_updated_at on public.website_gallery_items;
create trigger trg_website_gallery_updated_at before update on public.website_gallery_items
  for each row execute function public.set_updated_at();

alter table public.website_gallery_items enable row level security;

drop policy if exists "Public can read gallery items" on public.website_gallery_items;
create policy "Public can read gallery items"
  on public.website_gallery_items for select to anon, authenticated
  using (true);

drop policy if exists "Admin full access on gallery items" on public.website_gallery_items;
create policy "Admin full access on gallery items"
  on public.website_gallery_items for all to authenticated
  using (public.is_studio_admin())
  with check (public.is_studio_admin());

-- Explicit grants
grant select on table public.site_settings, public.website_gallery_items to anon;
grant select, insert, update, delete on table public.site_settings, public.website_gallery_items to authenticated;
grant all on table public.site_settings, public.website_gallery_items to service_role;

notify pgrst, 'reload schema';
