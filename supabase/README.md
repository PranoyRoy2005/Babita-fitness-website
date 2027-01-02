# Babita Fitness — Supabase Production Deployment Checklist

## 1. Database Schema & Migrations
1. Use your production Supabase project (HTTPS enabled by default).
2. For a **fresh** database, open the **SQL Editor** and run `supabase/schema.sql`.
   - Creates all 8 tables (`users`, `student_profiles`, `batches`, `batch_enrollments`, `attendance`, `fees`, `monthly_weights`, `coaching_inquiries`).
   - Configures per-student `fee_due_day` (1–31) and per-record `due_date` (no global `FEE_DUE_DAY`).
   - Protects historical attendance, fee, and weight rows with `ON DELETE RESTRICT` foreign keys and a paid-fee preservation trigger.
   - Prevents duplicate monthly fees, duplicate admission fees, duplicate monthly weights, and duplicate attendance per student/batch/date.
   - Enables Row Level Security (RLS) on every table:
     - Active admins have full management access.
     - Active students have read-only (`SELECT`) access strictly to their own rows and enrolled batches.
     - Public visitors can only `INSERT` into `coaching_inquiries`.
3. If **upgrading** an existing database, run these idempotent migrations in order:
   - `supabase/migrations/20270101_individual_fee_due_dates.sql` (if not already applied)
   - `supabase/migrations/20270102_phase4_finalization.sql`
   - `supabase/migrations/20270102_phase5_security_hardening.sql`
   - `supabase/migrations/20270102_site_media_storage.sql` (adds public `site-media` storage bucket, `site_settings`, and `website_gallery_items` tables for cloud gallery photos)

## 2. Environment Variables
Set these variables in your hosting environment (never commit secrets):

**Client (browser-safe anon key only):**
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

**Server (Express backend only — never prefix with `VITE_`):**
- `SUPABASE_URL`
- `SUPABASE_SERVICE_ROLE_KEY`

**Optional runtime settings:**
- `PORT` (defaults to `3000`)
- `NODE_ENV` (`production` in live deployment)

## 3. Authentication, Site URL & Primary Admin Account
1. In **Supabase Dashboard → Authentication → Providers → Email**:
   - Disable public email sign-up (only the administrator creates student accounts).
   - Require strong passwords.
2. In **Supabase Dashboard → Authentication → URL Configuration**:
   - Set **Site URL** to your live HTTPS production domain (e.g. `https://your-domain.com`).
   - Add **Redirect URLs**: `https://your-domain.com/login` (and your staging/preview `/login` URL if used) so password recovery emails return users cleanly to the Set New Password screen.
3. Confirm there is **one** primary administrator account under **Authentication → Users** (no default passwords or temporary admin accounts), and verify its role row in `public.users`:
   ```sql
   select id, email, role, is_active from public.users where role = 'admin';
   ```
   If creating the primary admin account for the first time:
   ```sql
   insert into public.users (id, email, role, is_active)
   values ('<AUTH_USER_UUID>', '<PRIMARY_ADMIN_EMAIL>', 'admin', true);
   ```

## 4. Production Build, Routing Fallback & HTTPS
- **Build**: `npm run build` (outputs optimized, code-split assets into `dist/`).
- **Start**: `npm start` (runs Express on `PORT`, serves `/api/*` with JSON `404` for unknown API paths, serves `dist/` static files, and falls back to `dist/index.html` for all client routes like `/admin/*` and `/student/*`).
- **HTTPS & Domain**: Point your custom domain to the hosted app over HTTPS (TLS termination at your host/reverse proxy). Verify security headers (`X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, no `X-Powered-By`) on `/api/health`.
- **Pre-Launch Smoke Test**: Confirm genuine student records only, remove any disposable test student used during QA, and verify all 11 core workflows in the live HTTPS app.
