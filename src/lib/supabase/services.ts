import { requireSupabase } from './client';
import { getAccessToken } from './auth';
import { parseJsonSafe, toFriendlyError, toFriendlyHttpError } from '../errors';
import type {
  DbAttendance,
  DbAttendanceStatus,
  DbBatch,
  DbBatchEnrollment,
  DbCoachingInquiry,
  DbFee,
  DbFeeCategory,
  DbGalleryCategory,
  DbInquiryStatus,
  DbMonthlyWeight,
  DbPaymentMode,
  DbResult,
  DbStudentProfile,
  DbUser,
  DbWebsiteGalleryItem,
} from './types';
import {
  calculateMonthlyDueDate,
  computeDbFeeDisplayStatus,
  isValidFeeDueDay,
  isValidISODate,
  isValidMonthYear,
} from '../fees';

function formatDbError(error: unknown, fallback: string): string {
  return toFriendlyError(error, fallback);
}

/**
 * Calculates display status ('paid' | 'pending' | 'overdue') strictly from
 * each fee record's own stored due_date (YYYY-MM-DD). No global due day is used.
 */
export function computeFeeDisplayStatus(
  status: DbFee['status'],
  dueDate: string
): 'paid' | 'pending' | 'overdue' {
  return computeDbFeeDisplayStatus(status, dueDate);
}

export const inquiriesService = {
  async submit(
    payload: Omit<
      DbCoachingInquiry,
      'id' | 'created_at' | 'inquiry_status' | 'student_account_created' | 'admin_notes'
    >
  ): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client.from('coaching_inquiries').insert({
        ...payload,
        inquiry_status: 'New',
        student_account_created: false,
      });
      if (error) return { data: null, error: formatDbError(error, 'Failed to submit application.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to submit application.') };
    }
  },

  async listAll(): Promise<DbResult<DbCoachingInquiry[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('coaching_inquiries')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load inquiries.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load inquiries.') };
    }
  },

  async updateStatus(
    id: string,
    patch: { inquiry_status?: DbInquiryStatus; admin_notes?: string; student_account_created?: boolean }
  ): Promise<DbResult<DbCoachingInquiry>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('coaching_inquiries')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to update inquiry.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update inquiry.') };
    }
  },

  async delete(id: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client.from('coaching_inquiries').delete().eq('id', id);
      if (error) return { data: null, error: formatDbError(error, 'Failed to delete inquiry.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to delete inquiry.') };
    }
  },
};

export const usersService = {
  async list(): Promise<DbResult<DbUser[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('users')
        .select('*')
        .order('created_at', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load users.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load users.') };
    }
  },
};

export interface CreateStudentServerPayload {
  email: string;
  password: string;
  full_name: string;
  age: number;
  phone_number: string;
  emergency_contact_name: string;
  emergency_contact_phone: string;
  class_type: 'personal' | 'group';
  joined_date?: string;
  fee_due_day: number; // 1–31 individual monthly fee deadline
  batch_id?: string;
  admission_fee_amount?: number;
  admission_fee_status?: 'paid' | 'pending';
  admission_payment_mode?: DbPaymentMode;
  monthly_fee_amount?: number;
}

export const studentsService = {
  /**
   * Calls the privileged server-side Express route (/api/admin/students).
   * The service-role key never leaves the server.
   */
  async createViaAdminApi(
    payload: CreateStudentServerPayload
  ): Promise<DbResult<{ user_id: string; initial_fees_count?: number; warnings?: string[] }>> {
    try {
      const token = await getAccessToken();
      if (!token) {
        return { data: null, error: 'Admin sign-in session is required.' };
      }
      const res = await fetch('/api/admin/students', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });
      const json = await parseJsonSafe<{
        user_id?: string;
        initial_fees_count?: number;
        warnings?: string[];
        error?: string;
      }>(res);
      if (!res.ok || !json?.user_id) {
        return {
          data: null,
          error: toFriendlyHttpError(
            res.status,
            json?.error,
            'Failed to provision student account.'
          ),
        };
      }
      return {
        data: {
          user_id: json.user_id,
          initial_fees_count: json.initial_fees_count,
          warnings: json.warnings,
        },
        error: null,
      };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to reach admin server endpoint.') };
    }
  },

  async listProfiles(): Promise<DbResult<DbStudentProfile[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('student_profiles')
        .select('*')
        .order('joined_date', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load students.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load students.') };
    }
  },

  async updateProfile(
    userId: string,
    patch: Partial<Omit<DbStudentProfile, 'user_id' | 'created_at'>>
  ): Promise<DbResult<DbStudentProfile>> {
    try {
      if (patch.fee_due_day !== undefined && !isValidFeeDueDay(patch.fee_due_day)) {
        return { data: null, error: 'Fee due day must be a whole number between 1 and 31.' };
      }
      const client = requireSupabase();
      const { data, error } = await client
        .from('student_profiles')
        .update(patch)
        .eq('user_id', userId)
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to update profile.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update profile.') };
    }
  },

  async setActiveStatus(
    userId: string,
    isActive: boolean
  ): Promise<DbResult<{ user_id: string; is_active: boolean }>> {
    try {
      const token = await getAccessToken();
      if (!token) {
        return { data: null, error: 'Admin sign-in session is required.' };
      }
      const res = await fetch(`/api/admin/students/${encodeURIComponent(userId)}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ is_active: isActive }),
      });
      const json = await parseJsonSafe<{
        user_id?: string;
        is_active?: boolean;
        error?: string;
      }>(res);
      if (!res.ok || !json?.user_id) {
        return {
          data: null,
          error: toFriendlyHttpError(
            res.status,
            json?.error,
            'Failed to update student account status.'
          ),
        };
      }
      return {
        data: { user_id: json.user_id, is_active: Boolean(json.is_active) },
        error: null,
      };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to reach admin server endpoint.') };
    }
  },
};

export const batchesService = {
  async list(): Promise<DbResult<DbBatch[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client.from('batches').select('*').order('start_time');
      if (error) return { data: null, error: formatDbError(error, 'Failed to load batches.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load batches.') };
    }
  },

  async create(batch: Omit<DbBatch, 'id' | 'created_at'>): Promise<DbResult<DbBatch>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client.from('batches').insert(batch).select().single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to create batch.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to create batch.') };
    }
  },

  async update(
    id: string,
    patch: Partial<Omit<DbBatch, 'id' | 'created_at'>>
  ): Promise<DbResult<DbBatch>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('batches')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to update batch.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update batch.') };
    }
  },

  async delete(id: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client.from('batches').delete().eq('id', id);
      if (error) return { data: null, error: formatDbError(error, 'Failed to delete batch.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to delete batch.') };
    }
  },
};

export const enrollmentsService = {
  async listAll(): Promise<DbResult<DbBatchEnrollment[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('batch_enrollments')
        .select('*')
        .order('enrolled_at', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load batch enrollments.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load batch enrollments.') };
    }
  },

  async enroll(batchId: string, studentId: string): Promise<DbResult<DbBatchEnrollment>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('batch_enrollments')
        .insert({ batch_id: batchId, student_id: studentId })
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Student is already enrolled.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to enroll student.') };
    }
  },

  async unenroll(batchId: string, studentId: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('batch_enrollments')
        .delete()
        .eq('batch_id', batchId)
        .eq('student_id', studentId);
      if (error) return { data: null, error: formatDbError(error, 'Failed to remove student from batch.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to remove student from batch.') };
    }
  },

  async replaceStudentBatch(studentId: string, nextBatchId: string | null): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error: deleteErr } = await client
        .from('batch_enrollments')
        .delete()
        .eq('student_id', studentId);
      if (deleteErr) {
        return { data: null, error: formatDbError(deleteErr, 'Failed to update batch assignment.') };
      }
      if (nextBatchId) {
        const { error: insertErr } = await client
          .from('batch_enrollments')
          .insert({ batch_id: nextBatchId, student_id: studentId });
        if (insertErr) {
          return { data: null, error: formatDbError(insertErr, 'Failed to assign student to batch.') };
        }
      }
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update batch assignment.') };
    }
  },
};

export const attendanceService = {
  async mark(entry: {
    student_id: string;
    batch_id: string;
    date: string;
    status: DbAttendanceStatus;
    note?: string | null;
  }): Promise<DbResult<DbAttendance>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('attendance')
        .upsert(
          {
            student_id: entry.student_id,
            batch_id: entry.batch_id,
            date: entry.date,
            status: entry.status,
            note: entry.note ?? null,
          },
          { onConflict: 'student_id,batch_id,date' }
        )
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to save attendance.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to save attendance.') };
    }
  },

  async markBatchBulk(
    entries: Array<{
      student_id: string;
      batch_id: string;
      date: string;
      status: DbAttendanceStatus;
      note?: string | null;
    }>
  ): Promise<DbResult<DbAttendance[]>> {
    try {
      if (entries.length === 0) return { data: [], error: null };
      const client = requireSupabase();
      const { data, error } = await client
        .from('attendance')
        .upsert(
          entries.map((e) => ({
            student_id: e.student_id,
            batch_id: e.batch_id,
            date: e.date,
            status: e.status,
            note: e.note ?? null,
          })),
          { onConflict: 'student_id,batch_id,date' }
        )
        .select();
      if (error) return { data: null, error: formatDbError(error, 'Failed to save attendance records.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to save attendance records.') };
    }
  },

  async listAll(): Promise<DbResult<DbAttendance[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('attendance')
        .select('*')
        .order('date', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load attendance records.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load attendance records.') };
    }
  },

  async listByStudent(studentId: string): Promise<DbResult<DbAttendance[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('attendance')
        .select('*')
        .eq('student_id', studentId)
        .order('date', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load attendance.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load attendance.') };
    }
  },
};

export const feesService = {
  async listAll(): Promise<DbResult<DbFee[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('fees')
        .select('*')
        .order('due_date', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load fee records.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load fee records.') };
    }
  },

  async create(record: {
    student_id: string;
    fee_category: DbFeeCategory;
    month_year: string;
    amount: number;
    due_date?: string; // Optional manual override; otherwise derived from student's fee_due_day
    due_date_overridden?: boolean;
    status: 'paid' | 'pending';
    paid_on?: string | null;
    payment_mode?: DbPaymentMode | null;
  }): Promise<DbResult<DbFee>> {
    try {
      if (!isValidMonthYear(record.month_year)) {
        return { data: null, error: 'Billing period must be in YYYY-MM format.' };
      }

      const client = requireSupabase();
      let resolvedDueDate = record.due_date;
      let overridden = Boolean(record.due_date_overridden);

      if (resolvedDueDate) {
        if (!isValidISODate(resolvedDueDate)) {
          return { data: null, error: 'Please provide a valid calendar due date (YYYY-MM-DD).' };
        }
      } else {
        const { data: profile, error: profileError } = await client
          .from('student_profiles')
          .select('fee_due_day')
          .eq('user_id', record.student_id)
          .single();

        if (profileError || !profile) {
          return { data: null, error: 'Could not find the student profile to calculate due date.' };
        }
        resolvedDueDate = calculateMonthlyDueDate(record.month_year, profile.fee_due_day);
        overridden = false;
      }

      const { data, error } = await client
        .from('fees')
        .insert({
          student_id: record.student_id,
          fee_category: record.fee_category,
          month_year: record.month_year,
          amount: record.amount,
          due_date: resolvedDueDate,
          due_date_overridden: overridden,
          status: record.status,
          paid_on: record.paid_on ?? null,
          payment_mode: record.payment_mode ?? null,
        })
        .select()
        .single();
      if (error) {
        return {
          data: null,
          error: formatDbError(error, 'Duplicate monthly fee for this student and month.'),
        };
      }
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to create fee record.') };
    }
  },

  async overrideDueDate(id: string, dueDate: string): Promise<DbResult<DbFee>> {
    try {
      if (!isValidISODate(dueDate)) {
        return { data: null, error: 'Please provide a valid calendar due date (YYYY-MM-DD).' };
      }
      const client = requireSupabase();
      const { data: existing, error: fetchErr } = await client
        .from('fees')
        .select('status')
        .eq('id', id)
        .single();
      if (fetchErr || !existing) {
        return { data: null, error: 'Fee record could not be found.' };
      }
      if (existing.status === 'paid') {
        return { data: null, error: 'Settled payment records cannot have their due date modified.' };
      }
      const { data, error } = await client
        .from('fees')
        .update({ due_date: dueDate, due_date_overridden: true })
        .eq('id', id)
        .eq('status', 'pending')
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to update due date.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update due date.') };
    }
  },

  async markPaid(id: string, paidOn: string, paymentMode: DbPaymentMode): Promise<DbResult<DbFee>> {
    try {
      if (!isValidISODate(paidOn)) {
        return { data: null, error: 'Please provide a valid payment date (YYYY-MM-DD).' };
      }
      const client = requireSupabase();
      const { data, error } = await client
        .from('fees')
        .update({ status: 'paid', paid_on: paidOn, payment_mode: paymentMode })
        .eq('id', id)
        .eq('status', 'pending')
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to record payment.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to record payment.') };
    }
  },

  async deletePending(id: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { data: existing, error: fetchErr } = await client
        .from('fees')
        .select('status')
        .eq('id', id)
        .single();
      if (fetchErr || !existing) {
        return { data: null, error: 'Fee record could not be found.' };
      }
      if (existing.status === 'paid') {
        return {
          data: null,
          error: 'Paid fee records are permanently preserved and cannot be deleted.',
        };
      }
      const { error } = await client.from('fees').delete().eq('id', id).eq('status', 'pending');
      if (error) return { data: null, error: formatDbError(error, 'Failed to delete fee record.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to delete fee record.') };
    }
  },
};

export const weightsService = {
  async recordMonthly(entry: {
    student_id: string;
    month_year: string;
    weight_kg: number;
    recorded_date: string;
  }): Promise<DbResult<DbMonthlyWeight>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('monthly_weights')
        .insert(entry)
        .select()
        .single();
      if (error) {
        return {
          data: null,
          error: formatDbError(error, 'A weight record already exists for this month.'),
        };
      }
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to record monthly weight.') };
    }
  },

  async updateMonthly(
    id: string,
    patch: { month_year?: string; weight_kg?: number; recorded_date?: string }
  ): Promise<DbResult<DbMonthlyWeight>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('monthly_weights')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) {
        return {
          data: null,
          error: formatDbError(error, 'Failed to update weight record.'),
        };
      }
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update monthly weight.') };
    }
  },

  async deleteMonthly(id: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client.from('monthly_weights').delete().eq('id', id);
      if (error) return { data: null, error: formatDbError(error, 'Failed to delete weight record.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to delete monthly weight.') };
    }
  },

  async listAll(): Promise<DbResult<DbMonthlyWeight[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('monthly_weights')
        .select('*')
        .order('month_year', { ascending: true });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load weight records.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load weight records.') };
    }
  },

  async listByStudent(studentId: string): Promise<DbResult<DbMonthlyWeight[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('monthly_weights')
        .select('*')
        .eq('student_id', studentId)
        .order('month_year', { ascending: true });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load weight logs.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load weight logs.') };
    }
  },
};

export type MediaFolder = 'logo' | 'hero' | 'founder' | 'contact' | 'gallery' | 'video';

const SITE_MEDIA_BUCKET = 'site-media';
const SAFE_CDN_CACHE_SECONDS = '31536000'; // 1 year immutable CDN cache for fast repeat loading

function createMediaUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `${Date.now().toString(16)}-${Math.random().toString(16).slice(2, 10)}-4000-8000-${Math.random()
    .toString(16)
    .slice(2, 14)}`;
}

export const siteMediaService = {
  /**
   * Direct browser-to-Supabase Storage upload (works natively on Vercel and Express).
   * Protected by RLS policy requiring public.is_studio_admin().
   */
  async uploadImageDirect(
    folder: MediaFolder,
    blob: Blob,
    mime: string,
    ext: string
  ): Promise<DbResult<{ url: string; storagePath: string; bytes: number }>> {
    try {
      const client = requireSupabase();
      const storagePath = `${folder}/${createMediaUuid()}.${ext}`;
      const { error: uploadErr } = await client.storage
        .from(SITE_MEDIA_BUCKET)
        .upload(storagePath, blob, {
          contentType: mime,
          cacheControl: SAFE_CDN_CACHE_SECONDS,
          upsert: false,
        });
      if (uploadErr) {
        return {
          data: null,
          error: formatDbError(uploadErr, 'Could not upload image to Supabase Storage.'),
        };
      }
      const { data: pub } = client.storage.from(SITE_MEDIA_BUCKET).getPublicUrl(storagePath);
      return {
        data: {
          url: pub.publicUrl,
          storagePath,
          bytes: blob.size,
        },
        error: null,
      };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to upload image to cloud storage.') };
    }
  },

  /**
   * Direct browser-to-Supabase Storage video upload (MP4/WebM up to 45 MB).
   */
  async uploadVideoDirect(
    file: File,
    mime: string,
    ext: string
  ): Promise<DbResult<{ url: string; storagePath: string; bytes: number }>> {
    try {
      const client = requireSupabase();
      const storagePath = `video/${createMediaUuid()}.${ext}`;
      const { error: uploadErr } = await client.storage
        .from(SITE_MEDIA_BUCKET)
        .upload(storagePath, file, {
          contentType: mime,
          cacheControl: SAFE_CDN_CACHE_SECONDS,
          upsert: false,
        });
      if (uploadErr) {
        return {
          data: null,
          error: formatDbError(uploadErr, 'Could not upload video to Supabase Storage.'),
        };
      }
      const { data: pub } = client.storage.from(SITE_MEDIA_BUCKET).getPublicUrl(storagePath);
      return {
        data: {
          url: pub.publicUrl,
          storagePath,
          bytes: file.size,
        },
        error: null,
      };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to upload video to cloud storage.') };
    }
  },

  async deleteStorageFileDirect(storagePath: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client.storage.from(SITE_MEDIA_BUCKET).remove([storagePath]);
      if (error) {
        return {
          data: null,
          error: formatDbError(error, 'Could not remove file from cloud storage.'),
        };
      }
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to remove file from cloud storage.') };
    }
  },

  /**
   * Fallback server upload endpoint (used when running on Express with service-role key).
   */
  async uploadImage(
    folder: Exclude<MediaFolder, 'video'>,
    dataUrl: string
  ): Promise<DbResult<{ url: string; storagePath: string; bytes: number }>> {
    try {
      const token = await getAccessToken();
      if (!token) {
        return { data: null, error: 'Admin sign-in session is required to upload images.' };
      }
      const res = await fetch('/api/admin/media/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ folder, dataUrl }),
      });
      const contentType = res.headers.get('content-type') ?? '';
      if (!contentType.includes('application/json')) {
        return {
          data: null,
          error: 'Cloud upload requires running the site media SQL migration in Supabase.',
        };
      }
      const json = await parseJsonSafe<{
        url?: string;
        storagePath?: string;
        bytes?: number;
        error?: string;
      }>(res);
      if (!res.ok || !json?.url || !json?.storagePath) {
        return {
          data: null,
          error: toFriendlyHttpError(
            res.status,
            json?.error,
            'Could not upload image to cloud storage.'
          ),
        };
      }
      return {
        data: {
          url: json.url,
          storagePath: json.storagePath,
          bytes: Number(json.bytes ?? 0),
        },
        error: null,
      };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to reach media upload endpoint.') };
    }
  },

  async deleteStorageFile(storagePath: string): Promise<DbResult<true>> {
    const direct = await this.deleteStorageFileDirect(storagePath);
    if (!direct.error) return direct;

    try {
      const token = await getAccessToken();
      if (!token) return { data: null, error: direct.error };
      const res = await fetch('/api/admin/media', {
        method: 'DELETE',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ storagePath }),
      });
      if (!res.ok) {
        return { data: null, error: direct.error };
      }
      return { data: true, error: null };
    } catch {
      return { data: null, error: direct.error };
    }
  },

  async getSettings(): Promise<DbResult<Record<string, unknown> | null>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('site_settings')
        .select('settings')
        .eq('id', 'default')
        .maybeSingle();
      if (error) return { data: null, error: formatDbError(error, 'Failed to load site settings.') };
      return { data: data?.settings ?? null, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load site settings.') };
    }
  },

  async saveSettings(settings: Record<string, unknown>): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client
        .from('site_settings')
        .upsert({ id: 'default', settings }, { onConflict: 'id' });
      if (error) return { data: null, error: formatDbError(error, 'Failed to save site settings.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to save site settings.') };
    }
  },

  async listGallery(): Promise<DbResult<DbWebsiteGalleryItem[]>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('website_gallery_items')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false });
      if (error) return { data: null, error: formatDbError(error, 'Failed to load gallery.') };
      return { data: data ?? [], error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to load gallery.') };
    }
  },

  async createGalleryItem(item: {
    title: string;
    category: DbGalleryCategory;
    caption: string;
    image_url: string;
    storage_path?: string | null;
  }): Promise<DbResult<DbWebsiteGalleryItem>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('website_gallery_items')
        .insert({
          title: item.title,
          category: item.category,
          caption: item.caption,
          image_url: item.image_url,
          storage_path: item.storage_path ?? null,
        })
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to save gallery photo.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to save gallery photo.') };
    }
  },

  async updateGalleryItem(
    id: string,
    patch: Partial<{
      title: string;
      category: DbGalleryCategory;
      caption: string;
      image_url: string;
      storage_path: string | null;
    }>
  ): Promise<DbResult<DbWebsiteGalleryItem>> {
    try {
      const client = requireSupabase();
      const { data, error } = await client
        .from('website_gallery_items')
        .update(patch)
        .eq('id', id)
        .select()
        .single();
      if (error) return { data: null, error: formatDbError(error, 'Failed to update gallery photo.') };
      return { data, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to update gallery photo.') };
    }
  },

  async deleteGalleryItem(id: string): Promise<DbResult<true>> {
    try {
      const client = requireSupabase();
      const { error } = await client.from('website_gallery_items').delete().eq('id', id);
      if (error) return { data: null, error: formatDbError(error, 'Failed to delete gallery photo.') };
      return { data: true, error: null };
    } catch (err) {
      return { data: null, error: formatDbError(err, 'Unable to delete gallery photo.') };
    }
  },
};

