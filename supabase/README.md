# Babita Fitness — Supabase Deployment Checklist

## 1. Database Schema & Migrations
1. Create a new Supabase project.
2. Open the **SQL Editor** and run `supabase/schema.sql`.
   - Creates all 8 tables (`users`, `student_profiles`, `batches`, `batch_enrollments`, `attendance`, `fees`, `monthly_weights`, `coaching_inquiries`).
   - Configures per-student `fee_due_day` (1–31) and per-record `due_date` (no global `FEE_DUE_DAY`).
   - Enables Row Level Security (RLS) on every table:
     - Active admins have full management access.
     - Active students have read-only (`SELECT`) access strictly to their own rows and enrolled batches.
     - Public visitors can only `INSERT` into `coaching_inquiries`.
3. Only if upgrading an older database created before individual due dates, run:
   - `supabase/migrations/20270101_individual_fee_due_dates.sql`.

## 2. Environment Variables
Set these variables in your hosting environment (never commit secrets):

**Client (browser-safe anon key only):**
- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_ANON_KEY`

**Server (Express backend only — never prefix with `VITE_`):**
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

## 3. Initial Admin Account
1. Disable public email sign-up in **Supabase Dashboard → Authentication → Providers → Email**.
2. Create Babita Roy's account under **Authentication → Users → Add user** with a strong password.
3. Insert her role row in SQL Editor:
   ```sql
   insert into public.users (id, email, role, is_active)
   values ('<AUTH_USER_UUID>', '<ADMIN_EMAIL>', 'admin', true);
   ```

## 4. Production Build & Start
- Build: `npm run build`
- Start: `npm start` (serves Express API routes under `/api/*` and the built SPA with fallback routing for all client paths).
