import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { randomUUID } from 'crypto';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { z } from 'zod';
import type { Database } from './src/lib/supabase/types.ts';
import {
  calculateMonthlyDueDate,
  getLocalTodayISO,
  isValidISODate,
  isValidMonthYear,
} from './src/lib/fees.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';

// Private server-side Supabase credentials — NEVER expose SUPABASE_SERVICE_ROLE_KEY to frontend code.
const SUPABASE_URL =
  process.env.SUPABASE_URL?.trim() || process.env.VITE_SUPABASE_URL?.trim() || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? '';

let cachedAdminClient: SupabaseClient<Database> | null = null;

function getSupabaseAdmin(): SupabaseClient<Database> | null {
  if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) return null;
  if (!cachedAdminClient) {
    cachedAdminClient = createClient<Database>(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    });
  }
  return cachedAdminClient;
}

interface AuthedAdminRequest extends Request {
  adminUserId?: string;
}

async function requireAdmin(req: AuthedAdminRequest, res: Response, next: NextFunction) {
  const adminClient = getSupabaseAdmin();
  if (!adminClient) {
    res.status(503).json({
      error: 'Server database configuration is not set. Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in Secrets.',
    });
    return;
  }

  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }
  const token = header.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'Authentication token is required.' });
    return;
  }

  try {
    const { data: authData, error: authError } = await adminClient.auth.getUser(token);
    if (authError || !authData.user) {
      res.status(401).json({ error: 'Invalid or expired session token.' });
      return;
    }

    const { data: userRow, error: userError } = await adminClient
      .from('users')
      .select('id, role, is_active')
      .eq('id', authData.user.id)
      .maybeSingle();

    if (userError || !userRow || userRow.role !== 'admin' || !userRow.is_active) {
      res.status(403).json({ error: 'Administrator privileges are required.' });
      return;
    }

    req.adminUserId = userRow.id;
    next();
  } catch (err) {
    console.error('Admin verification error:', err);
    res.status(500).json({ error: 'Unable to verify administrator session.' });
  }
}

const createStudentSchema = z.object({
  email: z.string().trim().email('Valid email address is required'),
  password: z.string().min(8, 'Password must be at least 8 characters'),
  full_name: z.string().trim().min(2, 'Full name is required'),
  age: z.number().int().min(5).max(120),
  phone_number: z.string().trim().min(8, 'Valid phone number is required'),
  emergency_contact_name: z.string().trim().min(2, 'Emergency contact name is required'),
  emergency_contact_phone: z.string().trim().min(8, 'Emergency contact phone is required'),
  class_type: z.enum(['personal', 'group']),
  joined_date: z
    .string()
    .refine(isValidISODate, 'Joining date must be a valid calendar date (YYYY-MM-DD)')
    .optional(),
  fee_due_day: z
    .number()
    .int('Fee due day must be a whole number')
    .min(1, 'Fee due day must be between 1 and 31')
    .max(31, 'Fee due day must be between 1 and 31'),
  admission_fee_amount: z.number().finite().min(0).optional(),
  admission_fee_status: z.enum(['paid', 'pending']).optional(),
  admission_payment_mode: z.enum(['UPI', 'Cash', 'Bank Transfer']).optional(),
  monthly_fee_amount: z.number().finite().min(0).optional(),
  batch_id: z.string().uuid().optional(),
});

const updateStudentStatusSchema = z.object({
  is_active: z.boolean(),
});

const createFeeSchema = z.object({
  student_id: z.string().uuid('Valid student ID is required'),
  fee_category: z.enum(['admission', 'monthly']),
  month_year: z.string().refine(isValidMonthYear, 'Billing period must be YYYY-MM'),
  amount: z.number().finite().positive('Fee amount must be greater than zero'),
  due_date: z
    .string()
    .refine(isValidISODate, 'Override due date must be a valid calendar date (YYYY-MM-DD)')
    .optional(),
  status: z.enum(['paid', 'pending']).default('pending'),
  paid_on: z
    .string()
    .refine(isValidISODate, 'Payment date must be a valid calendar date (YYYY-MM-DD)')
    .nullable()
    .optional(),
  payment_mode: z.enum(['UPI', 'Cash', 'Bank Transfer']).nullable().optional(),
});

const overrideDueDateSchema = z.object({
  due_date: z
    .string()
    .refine(isValidISODate, 'Due date must be a valid calendar date (YYYY-MM-DD)'),
});

const SITE_MEDIA_BUCKET = 'site-media';
const MAX_MEDIA_BYTES = 6 * 1024 * 1024; // 6 MB binary image limit

const ALLOWED_IMAGE_EXT: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/gif': 'gif',
};

const SAFE_STORAGE_PATH_RE =
  /^(logo|hero|founder|contact|gallery)\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(jpg|png|webp|gif)$/i;

const uploadMediaSchema = z.object({
  folder: z.enum(['logo', 'hero', 'founder', 'contact', 'gallery']),
  dataUrl: z.string().min(32, 'Image payload is required'),
});

const deleteMediaSchema = z.object({
  storagePath: z
    .string()
    .trim()
    .refine((val) => SAFE_STORAGE_PATH_RE.test(val), 'Invalid media storage path.'),
});

function hasValidImageMagicBytes(buf: Buffer, mime: string): boolean {
  if (buf.length < 12) return false;
  if (mime === 'image/png') {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47 &&
      buf[4] === 0x0d &&
      buf[5] === 0x0a &&
      buf[6] === 0x1a &&
      buf[7] === 0x0a
    );
  }
  if (mime === 'image/jpeg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mime === 'image/gif') {
    return buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x38;
  }
  if (mime === 'image/webp') {
    return (
      buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP'
    );
  }
  return false;
}

let bucketVerified = false;
async function ensureSiteMediaBucket(adminClient: SupabaseClient<Database>): Promise<string | null> {
  if (bucketVerified) return null;
  const { data: existing, error: getErr } = await adminClient.storage.getBucket(SITE_MEDIA_BUCKET);
  if (!getErr && existing) {
    bucketVerified = true;
    return null;
  }
  const { error: createErr } = await adminClient.storage.createBucket(SITE_MEDIA_BUCKET, {
    public: true,
    fileSizeLimit: MAX_MEDIA_BYTES,
    allowedMimeTypes: Object.keys(ALLOWED_IMAGE_EXT),
  });
  if (createErr && !/already exists/i.test(createErr.message)) {
    return createErr.message;
  }
  bucketVerified = true;
  return null;
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  // Dedicated larger body limit strictly for verified admin image uploads
  app.post(
    '/api/admin/media/upload',
    requireAdmin,
    express.json({ limit: '10mb' }),
    async (req: AuthedAdminRequest, res: Response) => {
      const adminClient = getSupabaseAdmin();
      if (!adminClient) {
        res.status(503).json({ error: 'Supabase server configuration is missing.' });
        return;
      }

      const parsed = uploadMediaSchema.safeParse(req.body);
      if (!parsed.success) {
        res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid image upload.' });
        return;
      }

      const match = /^data:(image\/(?:png|jpeg|webp|gif));base64,([A-Za-z0-9+/=]+)$/i.exec(
        parsed.data.dataUrl.trim()
      );
      if (!match) {
        res.status(400).json({ error: 'Only PNG, JPEG, WebP, or GIF image uploads are allowed.' });
        return;
      }

      const mime = match[1].toLowerCase();
      const ext = ALLOWED_IMAGE_EXT[mime];
      if (!ext) {
        res.status(400).json({ error: 'Unsupported image format.' });
        return;
      }

      const buffer = Buffer.from(match[2], 'base64');
      if (buffer.length === 0 || buffer.length > MAX_MEDIA_BYTES) {
        res.status(400).json({ error: 'Image file must be smaller than 6 MB.' });
        return;
      }

      if (!hasValidImageMagicBytes(buffer, mime)) {
        res.status(400).json({ error: 'Image content does not match the declared file type.' });
        return;
      }

      try {
        const bucketErr = await ensureSiteMediaBucket(adminClient);
        if (bucketErr) {
          console.error('Storage bucket setup error:', bucketErr);
          res.status(500).json({ error: 'Could not prepare cloud storage bucket.' });
          return;
        }

        const storagePath = `${parsed.data.folder}/${randomUUID()}.${ext}`;
        const { error: uploadErr } = await adminClient.storage
          .from(SITE_MEDIA_BUCKET)
          .upload(storagePath, buffer, {
            contentType: mime,
            cacheControl: '31536000',
            upsert: false,
          });

        if (uploadErr) {
          console.error('Storage upload error:', uploadErr);
          res.status(500).json({ error: 'Could not upload image to cloud storage.' });
          return;
        }

        const { data: publicData } = adminClient.storage
          .from(SITE_MEDIA_BUCKET)
          .getPublicUrl(storagePath);

        res.status(201).json({
          url: publicData.publicUrl,
          storagePath,
          bytes: buffer.length,
        });
      } catch (err) {
        console.error('Media upload error:', err);
        res.status(500).json({ error: 'Unexpected error while uploading image.' });
      }
    }
  );

  app.use(express.json({ limit: '1mb' }));

  app.delete('/api/admin/media', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      res.status(503).json({ error: 'Supabase server configuration is missing.' });
      return;
    }

    const parsed = deleteMediaSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid storage path.' });
      return;
    }

    try {
      const { error } = await adminClient.storage
        .from(SITE_MEDIA_BUCKET)
        .remove([parsed.data.storagePath]);
      if (error) {
        console.error('Storage delete error:', error);
        res.status(500).json({ error: 'Could not remove image from cloud storage.' });
        return;
      }
      res.json({ deleted: true });
    } catch (err) {
      console.error('Media delete error:', err);
      res.status(500).json({ error: 'Unexpected error while removing image.' });
    }
  });

  // Public health check without exposing secrets or DB internals
  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  // Public runtime browser configuration (strictly anon/publishable key only; never service-role or secret keys)
  app.get('/api/config', (_req, res) => {
    const clean = (v?: string) => (v ?? '').trim().replace(/^['"]|['"]$/g, '').trim();
    const isBlockedSecretKey = (v: string) =>
      !v ||
      (Boolean(SUPABASE_SERVICE_ROLE_KEY) && v === SUPABASE_SERVICE_ROLE_KEY) ||
      v.startsWith('sb_secret_');

    const supabaseUrl =
      clean(process.env.VITE_SUPABASE_URL) ||
      clean(process.env.SUPABASE_URL) ||
      clean(process.env.NEXT_PUBLIC_SUPABASE_URL);

    const candidateAnonKey =
      clean(process.env.VITE_SUPABASE_ANON_KEY) ||
      clean(process.env.VITE_SUPABASE_PUBLISHABLE_KEY) ||
      clean(process.env.SUPABASE_ANON_KEY) ||
      clean(process.env.SUPABASE_PUBLISHABLE_KEY) ||
      clean(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY) ||
      clean(process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY);

    const supabaseAnonKey = isBlockedSecretKey(candidateAnonKey) ? '' : candidateAnonKey;

    const missing: string[] = [];
    if (!supabaseUrl) missing.push('VITE_SUPABASE_URL');
    if (!supabaseAnonKey) missing.push('VITE_SUPABASE_ANON_KEY');

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      supabaseUrl,
      supabaseAnonKey,
      configured: missing.length === 0,
      missing,
    });
  });

  // Admin-only status endpoint confirming server-side configuration without leaking keys
  app.get('/api/admin/status', requireAdmin, (_req, res) => {
    res.json({ configured: Boolean(getSupabaseAdmin()) });
  });

  // Admin-only student provisioning endpoint (uses service-role key exclusively server-side)
  app.post('/api/admin/students', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      res.status(503).json({ error: 'Supabase server configuration is missing.' });
      return;
    }

    const parsed = createStudentSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: parsed.error.issues[0]?.message ?? 'Invalid student details.',
      });
      return;
    }

    const input = parsed.data;
    let createdAuthUserId: string | null = null;

    try {
      const { data: createdAuth, error: authCreateError } = await adminClient.auth.admin.createUser({
        email: input.email.toLowerCase(),
        password: input.password,
        email_confirm: true,
      });

      if (authCreateError || !createdAuth.user) {
        res.status(400).json({
          error: authCreateError?.message ?? 'Could not create student authentication account.',
        });
        return;
      }

      createdAuthUserId = createdAuth.user.id;

      const { error: userInsertError } = await adminClient.from('users').insert({
        id: createdAuthUserId,
        email: input.email.toLowerCase(),
        phone: input.phone_number,
        role: 'student',
        is_active: true,
      });

      if (userInsertError) {
        await adminClient.auth.admin.deleteUser(createdAuthUserId);
        res.status(400).json({ error: 'Could not register student user record.' });
        return;
      }

      const joinedDate = input.joined_date ?? getLocalTodayISO();
      const joiningMonthYear = joinedDate.slice(0, 7);

      const { error: profileError } = await adminClient.from('student_profiles').insert({
        user_id: createdAuthUserId,
        full_name: input.full_name,
        age: input.age,
        phone_number: input.phone_number,
        emergency_contact_name: input.emergency_contact_name,
        emergency_contact_phone: input.emergency_contact_phone,
        class_type: input.class_type,
        fee_due_day: input.fee_due_day,
        joined_date: joinedDate,
      });

      if (profileError) {
        await adminClient.auth.admin.deleteUser(createdAuthUserId);
        res.status(400).json({ error: 'Could not create student profile.' });
        return;
      }

      const warnings: string[] = [];
      let initialFeesCount = 0;

      if (input.batch_id) {
        const { error: enrollError } = await adminClient.from('batch_enrollments').insert({
          batch_id: input.batch_id,
          student_id: createdAuthUserId,
        });
        if (enrollError) {
          console.error('Batch enrollment warning:', enrollError);
          warnings.push('Student account created, but batch enrollment could not be saved.');
        }
      }

      // Create initial admission fee record if an amount was provided.
      if (input.admission_fee_amount && input.admission_fee_amount > 0) {
        const admissionStatus = input.admission_fee_status ?? 'pending';
        const admissionPaid = admissionStatus === 'paid';
        const { error: admFeeError } = await adminClient.from('fees').insert({
          student_id: createdAuthUserId,
          fee_category: 'admission',
          month_year: joiningMonthYear,
          amount: input.admission_fee_amount,
          due_date: joinedDate,
          due_date_overridden: false,
          status: admissionStatus,
          paid_on: admissionPaid ? joinedDate : null,
          payment_mode: admissionPaid ? input.admission_payment_mode ?? 'UPI' : null,
        });
        if (admFeeError) {
          console.error('Admission fee creation warning:', admFeeError);
          warnings.push('Initial admission fee record could not be created.');
        } else {
          initialFeesCount += 1;
        }
      }

      // Create initial monthly fee record calculated using this student's own fee_due_day.
      if (input.monthly_fee_amount && input.monthly_fee_amount > 0) {
        const monthlyDueDate = calculateMonthlyDueDate(joiningMonthYear, input.fee_due_day);
        const { error: monFeeError } = await adminClient.from('fees').insert({
          student_id: createdAuthUserId,
          fee_category: 'monthly',
          month_year: joiningMonthYear,
          amount: input.monthly_fee_amount,
          due_date: monthlyDueDate,
          due_date_overridden: false,
          status: 'pending',
          paid_on: null,
          payment_mode: null,
        });
        if (monFeeError) {
          console.error('Monthly fee creation warning:', monFeeError);
          warnings.push('Initial monthly fee record could not be created.');
        } else {
          initialFeesCount += 1;
        }
      }

      res.status(201).json({
        user_id: createdAuthUserId,
        email: input.email.toLowerCase(),
        joined_date: joinedDate,
        initial_fees_count: initialFeesCount,
        warnings,
      });
    } catch (err) {
      if (createdAuthUserId) {
        await adminClient.auth.admin.deleteUser(createdAuthUserId).catch(() => {});
      }
      console.error('Student creation error:', err);
      res.status(500).json({ error: 'Unexpected server error while creating student account.' });
    }
  });

  // Admin-only Active/Inactive account toggle preserving all historical student data.
  app.patch('/api/admin/students/:id/status', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      res.status(503).json({ error: 'Supabase server configuration is missing.' });
      return;
    }

    const studentId = z.string().uuid().safeParse(req.params.id);
    if (!studentId.success) {
      res.status(400).json({ error: 'Invalid student account ID.' });
      return;
    }

    const parsed = updateStudentStatusSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid account status value.' });
      return;
    }

    try {
      const { data: updated, error: updateError } = await adminClient
        .from('users')
        .update({ is_active: parsed.data.is_active })
        .eq('id', studentId.data)
        .eq('role', 'student')
        .select('id, is_active')
        .single();

      if (updateError || !updated) {
        res.status(404).json({ error: 'Student account not found.' });
        return;
      }

      res.json({ user_id: updated.id, is_active: updated.is_active });
    } catch (err) {
      console.error('Student status toggle error:', err);
      res.status(500).json({ error: 'Unexpected server error while updating account status.' });
    }
  });

  // Admin-only fee record creation endpoint deriving due_date from the student's own fee_due_day
  app.post('/api/admin/fees', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      res.status(503).json({ error: 'Supabase server configuration is missing.' });
      return;
    }

    const parsed = createFeeSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid fee details.' });
      return;
    }

    const input = parsed.data;
    if (input.status === 'paid' && (!input.paid_on || !input.payment_mode)) {
      res.status(400).json({ error: 'Paid fee records require both payment date and payment mode.' });
      return;
    }

    try {
      let resolvedDueDate = input.due_date;
      let overridden = Boolean(input.due_date);

      if (!resolvedDueDate) {
        const { data: profile, error: profileError } = await adminClient
          .from('student_profiles')
          .select('fee_due_day')
          .eq('user_id', input.student_id)
          .single();

        if (profileError || !profile) {
          res.status(404).json({ error: 'Student profile not found.' });
          return;
        }
        resolvedDueDate = calculateMonthlyDueDate(input.month_year, profile.fee_due_day);
        overridden = false;
      }

      const { data: created, error: insertError } = await adminClient
        .from('fees')
        .insert({
          student_id: input.student_id,
          fee_category: input.fee_category,
          month_year: input.month_year,
          amount: input.amount,
          due_date: resolvedDueDate,
          due_date_overridden: overridden,
          status: input.status,
          paid_on: input.status === 'paid' ? input.paid_on ?? null : null,
          payment_mode: input.status === 'paid' ? input.payment_mode ?? null : null,
        })
        .select()
        .single();

      if (insertError) {
        const statusCode = insertError.code === '23505' ? 409 : 400;
        const message =
          insertError.code === '23505'
            ? 'A monthly fee record already exists for this student and month.'
            : 'Could not create fee record.';
        res.status(statusCode).json({ error: message });
        return;
      }

      res.status(201).json({ fee: created });
    } catch (err) {
      console.error('Fee creation error:', err);
      res.status(500).json({ error: 'Unexpected server error while creating fee record.' });
    }
  });

  // Admin-only endpoint to manually override a single fee record's due date
  app.patch('/api/admin/fees/:id/due-date', requireAdmin, async (req: AuthedAdminRequest, res: Response) => {
    const adminClient = getSupabaseAdmin();
    if (!adminClient) {
      res.status(503).json({ error: 'Supabase server configuration is missing.' });
      return;
    }

    const feeId = z.string().uuid().safeParse(req.params.id);
    if (!feeId.success) {
      res.status(400).json({ error: 'Invalid fee record ID.' });
      return;
    }

    const parsed = overrideDueDateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'Invalid due date.' });
      return;
    }

    try {
      const { data: existing, error: fetchError } = await adminClient
        .from('fees')
        .select('id, status')
        .eq('id', feeId.data)
        .single();

      if (fetchError || !existing) {
        res.status(404).json({ error: 'Fee record not found.' });
        return;
      }

      if (existing.status === 'paid') {
        res.status(409).json({
          error: 'Settled payment records cannot have their due date modified.',
        });
        return;
      }

      const { data: updated, error: updateError } = await adminClient
        .from('fees')
        .update({
          due_date: parsed.data.due_date,
          due_date_overridden: true,
        })
        .eq('id', feeId.data)
        .eq('status', 'pending')
        .select()
        .single();

      if (updateError || !updated) {
        res.status(404).json({ error: 'Fee record could not be updated.' });
        return;
      }

      res.json({ fee: updated });
    } catch (err) {
      console.error('Due date override error:', err);
      res.status(500).json({ error: 'Unexpected server error while updating due date.' });
    }
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API endpoint not found.' });
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Babita Fitness server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
