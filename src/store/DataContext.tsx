import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { createId, todayISO } from '../lib/format';
import {
  calculateMonthlyDueDate,
  computeFeeStatus,
  formatMonthYearLabel,
  isValidFeeDueDay,
  isValidISODate,
  isValidMonthYear,
  parseBillingPeriodToMonthYear,
} from '../lib/fees';
import { normalizeAttendanceStatus } from '../lib/attendance';
import { isSupabaseConfigured, supabase } from '../lib/supabase/client';
import {
  getCurrentSupabaseSession,
  requestPasswordReset,
  signInWithSupabase,
  signOutFromSupabase,
} from '../lib/supabase/auth';
import type {
  AccountCredential,
  AchievementItem,
  AttendanceRecord,
  AttendanceStatus,
  AuthUser,
  Batch,
  FeeRecord,
  Inquiry,
  InquiryStatus,
  Student,
  StudioSettings,
  TestimonialItem,
  WeightLog,
  YogaProgram,
} from '../types';
import {
  INITIAL_ACCOUNTS,
  INITIAL_ACHIEVEMENTS,
  INITIAL_ATTENDANCE,
  INITIAL_BATCHES,
  INITIAL_FEES,
  INITIAL_INQUIRIES,
  INITIAL_PROGRAMS,
  INITIAL_SETTINGS,
  INITIAL_STUDENTS,
  INITIAL_TESTIMONIALS,
  INITIAL_WEIGHT_LOGS,
} from './seedData';

const STORAGE_KEY = 'babita_fitness_store_v1';
const SESSION_KEY = 'babita_fitness_session_v1';

interface PersistedState {
  settings: StudioSettings;
  achievements: AchievementItem[];
  testimonials: TestimonialItem[];
  programs: YogaProgram[];
  batches: Batch[];
  students: Student[];
  accounts: AccountCredential[];
  attendance: AttendanceRecord[];
  fees: FeeRecord[];
  weightLogs: WeightLog[];
  inquiries: Inquiry[];
}

function defaultState(): PersistedState {
  return {
    settings: INITIAL_SETTINGS,
    achievements: INITIAL_ACHIEVEMENTS,
    testimonials: INITIAL_TESTIMONIALS,
    programs: INITIAL_PROGRAMS,
    batches: INITIAL_BATCHES,
    students: INITIAL_STUDENTS,
    accounts: INITIAL_ACCOUNTS,
    attendance: INITIAL_ATTENDANCE,
    fees: INITIAL_FEES,
    weightLogs: INITIAL_WEIGHT_LOGS,
    inquiries: INITIAL_INQUIRIES,
  };
}

function loadState(): PersistedState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultState();
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const validInquiries = Array.isArray(parsed.inquiries)
      ? parsed.inquiries.filter(
          (i): i is Inquiry =>
            Boolean(i) &&
            typeof i.full_name === 'string' &&
            typeof i.phone_number === 'string' &&
            typeof i.inquiry_status === 'string'
        )
      : INITIAL_INQUIRIES;

    const rawStudents = Array.isArray(parsed.students) ? parsed.students : INITIAL_STUDENTS;
    // Preserve all existing students; backfill feeDueDay only if absent on older records.
    const migratedStudents: Student[] = rawStudents.map((s) => ({
      ...s,
      feeDueDay:
        typeof s.feeDueDay === 'number' && isValidFeeDueDay(s.feeDueDay) ? s.feeDueDay : 5,
    }));
    const studentDueDayMap = new Map(migratedStudents.map((s) => [s.id, s.feeDueDay]));

    const rawFees = Array.isArray(parsed.fees) ? parsed.fees : INITIAL_FEES;
    // Preserve all existing payment records and stored dueDate values untouched.
    const migratedFees: FeeRecord[] = rawFees.map((f) => {
      const monthYear =
        f.monthYear && isValidMonthYear(f.monthYear)
          ? f.monthYear
          : parseBillingPeriodToMonthYear(f.billingPeriod) ??
            (isValidISODate(f.dueDate) ? f.dueDate.slice(0, 7) : undefined);
      const dueDate =
        f.dueDate && isValidISODate(f.dueDate)
          ? f.dueDate
          : monthYear
          ? calculateMonthlyDueDate(monthYear, studentDueDayMap.get(f.studentId) ?? 5)
          : todayISO();
      return {
        ...f,
        monthYear,
        dueDate,
        dueDateOverridden: Boolean(f.dueDateOverridden),
      };
    });

    return {
      settings: { ...INITIAL_SETTINGS, ...(parsed.settings ?? {}) },
      achievements: Array.isArray(parsed.achievements) ? parsed.achievements : INITIAL_ACHIEVEMENTS,
      testimonials: Array.isArray(parsed.testimonials) ? parsed.testimonials : INITIAL_TESTIMONIALS,
      programs: Array.isArray(parsed.programs) && parsed.programs.length ? parsed.programs : INITIAL_PROGRAMS,
      batches: Array.isArray(parsed.batches) ? parsed.batches : INITIAL_BATCHES,
      students: migratedStudents,
      accounts: Array.isArray(parsed.accounts) && parsed.accounts.length ? parsed.accounts : INITIAL_ACCOUNTS,
      fees: migratedFees,
      attendance: (() => {
        const rawAtt = Array.isArray(parsed.attendance) ? parsed.attendance : INITIAL_ATTENDANCE;
        const deduped = new Map<string, AttendanceRecord>();
        for (const rec of rawAtt) {
          if (!rec || !rec.studentId || !rec.batchId || !rec.date) continue;
          const key = `${rec.studentId}::${rec.batchId}::${rec.date}`;
          deduped.set(key, {
            ...rec,
            status: normalizeAttendanceStatus(rec.status),
          });
        }
        return Array.from(deduped.values());
      })(),
      weightLogs: (Array.isArray(parsed.weightLogs) ? parsed.weightLogs : INITIAL_WEIGHT_LOGS).map(
        (w) => ({
          ...w,
          monthYear:
            w.monthYear && isValidMonthYear(w.monthYear) ? w.monthYear : w.date.slice(0, 7),
        })
      ),
      inquiries: validInquiries.length > 0 || (Array.isArray(parsed.inquiries) && parsed.inquiries.length === 0) ? validInquiries : INITIAL_INQUIRIES,
    };
  } catch {
    return defaultState();
  }
}

function loadSession(): AuthUser | null {
  try {
    const raw = window.sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

export interface CreateStudentInput {
  fullName: string;
  age?: number;
  email: string;
  phone: string;
  dateOfBirth?: string;
  joinedDate?: string;
  classType?: 'Personal' | 'Group';
  batchId: string;
  status: Student['status'];
  wellnessGoal: string;
  healthNotes: string;
  emergencyContact: string;
  emergencyContactName?: string;
  emergencyContactPhone?: string;
  targetWeightKg?: number;
  admissionFeeAmount?: number;
  admissionFeeStatus?: 'Paid' | 'Pending';
  admissionPaymentMethod?: FeeRecord['paymentMethod'];
  monthlyFeeAmount: number;
  feeDueDay: number;
  portalPassword: string;
}

interface DataContextValue extends PersistedState {
  user: AuthUser | null;
  authLoading: boolean;
  isLiveAuth: boolean;
  currentStudent: Student | null;
  login: (email: string, password: string) => { ok: boolean; error?: string; user?: AuthUser };
  loginAsync: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; user?: AuthUser }>;
  requestPasswordResetAsync: (email: string) => Promise<{ ok: boolean; error?: string; message?: string }>;
  loginAsRolePreview: (role: 'admin' | 'student', studentId?: string) => AuthUser | null;
  logout: () => void;

  // Settings, Achievements, Testimonials & Programs
  updateSettings: (patch: Partial<StudioSettings>) => void;
  updateProgram: (id: string, patch: Partial<YogaProgram>) => void;
  addAchievement: (item: Omit<AchievementItem, 'id'>) => void;
  updateAchievement: (id: string, patch: Partial<AchievementItem>) => void;
  deleteAchievement: (id: string) => void;
  addTestimonial: (item: Omit<TestimonialItem, 'id'>) => void;
  updateTestimonial: (id: string, patch: Partial<TestimonialItem>) => void;
  deleteTestimonial: (id: string) => void;

  // Students (admin-created only)
  createStudent: (input: CreateStudentInput) => {
    ok: boolean;
    error?: string;
    student?: Student;
    initialFeesCount?: number;
  };
  updateStudent: (id: string, patch: Partial<Student>) => void;
  setStudentActiveStatus: (id: string, isActive: boolean) => void;
  deleteStudent: (id: string) => void;

  // Batches
  createBatch: (batch: Omit<Batch, 'id'>) => Batch;
  updateBatch: (id: string, patch: Partial<Batch>) => void;
  deleteBatch: (id: string) => void;

  // Attendance
  saveBatchAttendance: (
    batchId: string,
    date: string,
    entries: Array<{ studentId: string; status: AttendanceStatus; note?: string }>,
    sessionLabel?: string
  ) => void;
  markTrainerDayOff: (input: {
    date: string;
    scope: 'batch' | 'all';
    batchId?: string;
    reason: string;
    customNote?: string;
  }) => { count: number; batchesAffected: number };

  // Fees
  createFeeRecord: (record: {
    studentId: string;
    feeCategory?: 'admission' | 'monthly';
    monthYear: string;
    billingPeriod?: string;
    amount: number;
    dueDateOverride?: string;
    status: 'Paid' | 'Pending';
    paidDate?: string;
    paymentMethod?: FeeRecord['paymentMethod'];
    notes?: string;
  }) => { ok: boolean; error?: string; fee?: FeeRecord };
  updateFeeRecord: (id: string, patch: Partial<FeeRecord>) => void;
  overrideFeeDueDate: (id: string, newDueDate: string) => { ok: boolean; error?: string };
  markFeePaid: (
    id: string,
    payment:
      | FeeRecord['paymentMethod']
      | {
          paymentMethod: FeeRecord['paymentMethod'];
          paidDate?: string;
          amountReceived?: number;
          notes?: string;
        }
  ) => void;
  deleteFeeRecord: (id: string) => void;

  // Weight logs (admin-managed monthly tracking; one entry per student per month)
  addWeightLog: (entry: Omit<WeightLog, 'id'>) => { ok: boolean; error?: string; log?: WeightLog };
  updateWeightLog: (
    id: string,
    patch: Partial<Omit<WeightLog, 'id' | 'studentId'>>
  ) => { ok: boolean; error?: string };
  deleteWeightLog: (id: string) => void;

  // Inquiries (coaching_inquiries)
  submitInquiry: (
    input: Omit<Inquiry, 'id' | 'created_at' | 'inquiry_status' | 'student_account_created' | 'admin_notes'>
  ) => { ok: boolean; error?: string; inquiry?: Inquiry };
  updateInquiry: (
    id: string,
    patch: { inquiry_status?: InquiryStatus; admin_notes?: string; student_account_created?: boolean }
  ) => void;
  deleteInquiry: (id: string) => void;

  // Utility
  resetDemoData: () => void;
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [user, setUser] = useState<AuthUser | null>(() => (isSupabaseConfigured ? null : loadSession()));
  const [authLoading, setAuthLoading] = useState<boolean>(isSupabaseConfigured);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state]);

  useEffect(() => {
    if (isSupabaseConfigured) return;
    try {
      if (user) {
        window.sessionStorage.setItem(SESSION_KEY, JSON.stringify(user));
      } else {
        window.sessionStorage.removeItem(SESSION_KEY);
      }
    } catch {
      // Ignore storage errors
    }
  }, [user]);

  // Restore active Supabase session on mount and subscribe to auth state changes.
  useEffect(() => {
    if (!isSupabaseConfigured || !supabase) {
      setAuthLoading(false);
      return;
    }

    let cancelled = false;
    (async () => {
      const { data } = await getCurrentSupabaseSession();
      if (cancelled) return;
      if (data) {
        setUser({
          id: data.userId,
          email: data.email,
          name: data.role === 'admin' ? state.settings.founderName : data.email.split('@')[0],
          role: data.role,
          studentId: data.role === 'student' ? data.userId : undefined,
        });
      } else {
        setUser(null);
      }
      setAuthLoading(false);
    })();

    const { data: listener } = supabase.auth.onAuthStateChange((event) => {
      if (event === 'SIGNED_OUT') {
        setUser(null);
      }
    });

    return () => {
      cancelled = true;
      listener.subscription.unsubscribe();
    };
  }, [state.settings.founderName]);

  const currentStudent = useMemo(() => {
    if (!user || user.role !== 'student' || !user.studentId) return null;
    return state.students.find((s) => s.id === user.studentId) ?? null;
  }, [user, state.students]);

  const login = useCallback(
    (email: string, password: string) => {
      const normalized = email.trim().toLowerCase();
      const account = state.accounts.find(
        (acc) => acc.email.toLowerCase() === normalized && acc.active
      );
      if (!account || account.password !== password) {
        return { ok: false, error: 'Email or password does not match any active studio account.' };
      }
      const nextUser: AuthUser = {
        id: account.id,
        email: account.email,
        name: account.name,
        role: account.role,
        studentId: account.studentId,
      };
      setUser(nextUser);
      return { ok: true, user: nextUser };
    },
    [state.accounts]
  );

  const loginAsRolePreview = useCallback(
    (role: 'admin' | 'student', studentId?: string) => {
      const account =
        role === 'admin'
          ? state.accounts.find((a) => a.role === 'admin' && a.active)
          : state.accounts.find(
              (a) => a.role === 'student' && a.active && (studentId ? a.studentId === studentId : true)
            );
      if (!account) return null;
      const nextUser: AuthUser = {
        id: account.id,
        email: account.email,
        name: account.name,
        role: account.role,
        studentId: account.studentId,
      };
      setUser(nextUser);
      return nextUser;
    },
    [state.accounts]
  );

  const loginAsync = useCallback(
    async (email: string, password: string) => {
      if (isSupabaseConfigured) {
        const res = await signInWithSupabase(email, password);
        if (res.error || !res.data) {
          return { ok: false, error: res.error ?? 'Invalid email or password.' };
        }
        const matchedStudent = state.students.find(
          (s) => s.email.toLowerCase() === res.data!.email.toLowerCase()
        );
        const nextUser: AuthUser = {
          id: res.data.userId,
          email: res.data.email,
          name:
            res.data.role === 'admin'
              ? state.settings.founderName
              : matchedStudent?.fullName ?? res.data.email.split('@')[0],
          role: res.data.role,
          studentId: res.data.role === 'student' ? matchedStudent?.id ?? res.data.userId : undefined,
        };
        setUser(nextUser);
        return { ok: true, user: nextUser };
      }

      return login(email, password);
    },
    [login, state.settings.founderName, state.students]
  );

  const requestPasswordResetAsync = useCallback(async (email: string) => {
    if (isSupabaseConfigured) {
      const res = await requestPasswordReset(email);
      if (res.error) return { ok: false, error: res.error };
      return {
        ok: true,
        message: 'If an active studio account matches that email, password reset instructions have been sent.',
      };
    }
    return {
      ok: true,
      message:
        'Password reset emails are enabled once Supabase is connected. In local preview mode, contact the studio administrator to reset your password.',
    };
  }, []);

  const logout = useCallback(() => {
    if (isSupabaseConfigured) {
      void signOutFromSupabase();
    }
    setUser(null);
  }, []);

  const updateSettings = useCallback((patch: Partial<StudioSettings>) => {
    setState((prev) => ({
      ...prev,
      settings: { ...prev.settings, ...patch },
    }));
  }, []);

  const updateProgram = useCallback((id: string, patch: Partial<YogaProgram>) => {
    setState((prev) => ({
      ...prev,
      programs: prev.programs.map((prog) => (prog.id === id ? { ...prog, ...patch } : prog)),
    }));
  }, []);

  const addAchievement = useCallback((item: Omit<AchievementItem, 'id'>) => {
    const next: AchievementItem = { ...item, id: createId('ach') };
    setState((prev) => ({ ...prev, achievements: [...prev.achievements, next] }));
  }, []);

  const updateAchievement = useCallback((id: string, patch: Partial<AchievementItem>) => {
    setState((prev) => ({
      ...prev,
      achievements: prev.achievements.map((a) => (a.id === id ? { ...a, ...patch } : a)),
    }));
  }, []);

  const deleteAchievement = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      achievements: prev.achievements.filter((a) => a.id !== id),
    }));
  }, []);

  const addTestimonial = useCallback((item: Omit<TestimonialItem, 'id'>) => {
    const next: TestimonialItem = { ...item, id: createId('test') };
    setState((prev) => ({ ...prev, testimonials: [...prev.testimonials, next] }));
  }, []);

  const updateTestimonial = useCallback((id: string, patch: Partial<TestimonialItem>) => {
    setState((prev) => ({
      ...prev,
      testimonials: prev.testimonials.map((t) => (t.id === id ? { ...t, ...patch } : t)),
    }));
  }, []);

  const deleteTestimonial = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      testimonials: prev.testimonials.filter((t) => t.id !== id),
    }));
  }, []);

  const createStudent = useCallback(
    (input: CreateStudentInput) => {
      const emailLower = input.email.trim().toLowerCase();
      if (state.accounts.some((acc) => acc.email.toLowerCase() === emailLower)) {
        return { ok: false, error: 'An account with this email address already exists.' };
      }
      if (!isValidFeeDueDay(input.feeDueDay)) {
        return { ok: false, error: 'Monthly fee due day must be a whole number between 1 and 31.' };
      }
      const joinedDate =
        input.joinedDate && isValidISODate(input.joinedDate) ? input.joinedDate : todayISO();
      const matchedBatch = state.batches.find((b) => b.id === input.batchId);
      const classType = input.classType ?? matchedBatch?.mode ?? 'Group';
      const emergencyContactName = input.emergencyContactName?.trim() || undefined;
      const emergencyContactPhone = input.emergencyContactPhone?.trim() || undefined;
      const emergencyContact =
        input.emergencyContact.trim() ||
        [emergencyContactName, emergencyContactPhone].filter(Boolean).join(' · ');

      const studentId = createId('stu');
      const newStudent: Student = {
        id: studentId,
        fullName: input.fullName.trim(),
        age: typeof input.age === 'number' && Number.isFinite(input.age) ? input.age : undefined,
        email: emailLower,
        phone: input.phone.trim(),
        dateOfBirth: input.dateOfBirth || '',
        joinedDate,
        classType,
        batchId: input.batchId,
        status: input.status,
        wellnessGoal: input.wellnessGoal.trim(),
        healthNotes: input.healthNotes.trim(),
        emergencyContact,
        emergencyContactName,
        emergencyContactPhone,
        targetWeightKg: input.targetWeightKg,
        monthlyFeeAmount: input.monthlyFeeAmount,
        feeDueDay: input.feeDueDay,
      };
      const newAccount: AccountCredential = {
        id: createId('acc'),
        email: emailLower,
        password: input.portalPassword,
        name: newStudent.fullName,
        role: 'student',
        studentId,
        active: newStudent.status !== 'Inactive',
      };

      const initialFees: FeeRecord[] = [];
      if (
        typeof input.admissionFeeAmount === 'number' &&
        Number.isFinite(input.admissionFeeAmount) &&
        input.admissionFeeAmount > 0
      ) {
        const isPaid = input.admissionFeeStatus === 'Paid';
        const paidDate = isPaid ? todayISO() : undefined;
        initialFees.push({
          id: createId('fee'),
          studentId,
          feeCategory: 'admission',
          monthYear: joinedDate.slice(0, 7),
          billingPeriod: 'Admission Fee',
          amount: input.admissionFeeAmount,
          dueDate: joinedDate,
          dueDateOverridden: false,
          status: computeFeeStatus({
            status: isPaid ? 'Paid' : 'Pending',
            dueDate: joinedDate,
            paidDate,
          }),
          paidDate,
          paymentMethod: isPaid ? input.admissionPaymentMethod ?? 'UPI' : undefined,
          notes: 'Initial onboarding admission fee',
        });
      }

      if (input.monthlyFeeAmount > 0) {
        const monthYear = joinedDate.slice(0, 7);
        const dueDate = calculateMonthlyDueDate(monthYear, input.feeDueDay);
        initialFees.push({
          id: createId('fee'),
          studentId,
          feeCategory: 'monthly',
          monthYear,
          billingPeriod: formatMonthYearLabel(monthYear),
          amount: input.monthlyFeeAmount,
          dueDate,
          dueDateOverridden: false,
          status: computeFeeStatus({
            status: 'Pending',
            dueDate,
          }),
          notes: 'Initial monthly coaching fee',
        });
      }

      setState((prev) => ({
        ...prev,
        students: [newStudent, ...prev.students],
        accounts: [...prev.accounts, newAccount],
        fees: initialFees.length > 0 ? [...initialFees, ...prev.fees] : prev.fees,
      }));
      return { ok: true, student: newStudent, initialFeesCount: initialFees.length };
    },
    [state.accounts, state.batches]
  );

  const updateStudent = useCallback(
    (id: string, patch: Partial<Student>) => {
      // Updating feeDueDay affects ONLY future fee records; historical fee records stay untouched.
      const safePatch: Partial<Student> =
        patch.feeDueDay !== undefined && !isValidFeeDueDay(patch.feeDueDay)
          ? { ...patch, feeDueDay: undefined }
          : patch;
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === id
            ? {
                ...s,
                ...safePatch,
                feeDueDay:
                  safePatch.feeDueDay !== undefined ? safePatch.feeDueDay : s.feeDueDay,
              }
            : s
        ),
        accounts: prev.accounts.map((acc) =>
          acc.studentId === id
            ? {
                ...acc,
                name: safePatch.fullName ?? acc.name,
                email: safePatch.email ? safePatch.email.trim().toLowerCase() : acc.email,
                active: safePatch.status ? safePatch.status !== 'Inactive' : acc.active,
              }
            : acc
        ),
      }));
      if (safePatch.status === 'Inactive' && user?.role === 'student' && user.studentId === id) {
        logout();
      }
    },
    [user, logout]
  );

  const setStudentActiveStatus = useCallback(
    (id: string, isActive: boolean) => {
      setState((prev) => ({
        ...prev,
        students: prev.students.map((s) =>
          s.id === id ? { ...s, status: isActive ? 'Active' : 'Inactive' } : s
        ),
        accounts: prev.accounts.map((acc) =>
          acc.studentId === id ? { ...acc, active: isActive } : acc
        ),
      }));
      if (!isActive && user?.role === 'student' && user.studentId === id) {
        logout();
      }
    },
    [user, logout]
  );

  const deleteStudent = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      students: prev.students.filter((s) => s.id !== id),
      accounts: prev.accounts.filter((a) => a.studentId !== id),
      attendance: prev.attendance.filter((r) => r.studentId !== id),
      fees: prev.fees.filter((f) => f.studentId !== id),
      weightLogs: prev.weightLogs.filter((w) => w.studentId !== id),
    }));
  }, []);

  const createBatch = useCallback((batch: Omit<Batch, 'id'>) => {
    const next: Batch = { ...batch, id: createId('batch') };
    setState((prev) => ({ ...prev, batches: [...prev.batches, next] }));
    return next;
  }, []);

  const updateBatch = useCallback((id: string, patch: Partial<Batch>) => {
    setState((prev) => ({
      ...prev,
      batches: prev.batches.map((b) => (b.id === id ? { ...b, ...patch } : b)),
    }));
  }, []);

  const deleteBatch = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      batches: prev.batches.filter((b) => b.id !== id),
    }));
  }, []);

  const saveBatchAttendance = useCallback(
    (
      batchId: string,
      date: string,
      entries: Array<{ studentId: string; status: AttendanceStatus; note?: string }>,
      sessionLabel?: string
    ) => {
      setState((prev) => {
        const entryMap = new Map(entries.map((e) => [e.studentId, e]));
        const retained = prev.attendance.filter(
          (rec) => !(rec.batchId === batchId && rec.date === date && entryMap.has(rec.studentId))
        );
        const added: AttendanceRecord[] = Array.from(entryMap.values()).map((e) => ({
          id: createId('att'),
          studentId: e.studentId,
          batchId,
          date,
          status: e.status,
          sessionLabel: sessionLabel?.trim() || undefined,
          note: e.note?.trim() || undefined,
        }));
        return { ...prev, attendance: [...retained, ...added] };
      });
    },
    []
  );

  const markTrainerDayOff = useCallback(
    (input: {
      date: string;
      scope: 'batch' | 'all';
      batchId?: string;
      reason: string;
      customNote?: string;
    }) => {
      const targetBatchIds =
        input.scope === 'all'
          ? state.batches.filter((b) => b.active).map((b) => b.id)
          : input.batchId
          ? [input.batchId]
          : [];
      const targetBatchSet = new Set(targetBatchIds);
      const enrolledStudents = state.students.filter(
        (s) => s.status !== 'Inactive' && targetBatchSet.has(s.batchId)
      );
      if (enrolledStudents.length === 0) {
        return { count: 0, batchesAffected: 0 };
      }

      const combinedNote = [input.reason.trim(), input.customNote?.trim()]
        .filter(Boolean)
        .join(' — ');
      const touchedBatches = new Set(enrolledStudents.map((s) => s.batchId));
      const touchedKeys = new Set(
        enrolledStudents.map((s) => `${s.id}::${s.batchId}::${input.date}`)
      );

      setState((prev) => {
        const retained = prev.attendance.filter(
          (rec) => !touchedKeys.has(`${rec.studentId}::${rec.batchId}::${rec.date}`)
        );
        const added: AttendanceRecord[] = enrolledStudents.map((student) => ({
          id: createId('att'),
          studentId: student.id,
          batchId: student.batchId,
          date: input.date,
          status: 'Trainer Off',
          sessionLabel: 'Trainer Day Off',
          note: combinedNote || 'Trainer Day Off',
        }));
        return { ...prev, attendance: [...retained, ...added] };
      });

      return { count: enrolledStudents.length, batchesAffected: touchedBatches.size };
    },
    [state.batches, state.students]
  );

  const createFeeRecord = useCallback(
    (record: {
      studentId: string;
      feeCategory?: 'admission' | 'monthly';
      monthYear: string;
      billingPeriod?: string;
      amount: number;
      dueDateOverride?: string;
      status: 'Paid' | 'Pending';
      paidDate?: string;
      paymentMethod?: FeeRecord['paymentMethod'];
      notes?: string;
    }) => {
      const student = state.students.find((s) => s.id === record.studentId);
      if (!student) {
        return { ok: false, error: 'Selected student profile could not be found.' };
      }
      if (!isValidMonthYear(record.monthYear)) {
        return { ok: false, error: 'Select a valid billing month.' };
      }
      const feeCategory = record.feeCategory ?? 'monthly';
      const normalizedPeriod =
        record.billingPeriod?.trim() ||
        (feeCategory === 'admission' ? 'Admission Fee' : formatMonthYearLabel(record.monthYear));

      const duplicate =
        feeCategory === 'admission'
          ? state.fees.some(
              (f) => f.studentId === record.studentId && f.feeCategory === 'admission'
            )
          : state.fees.some(
              (f) =>
                f.studentId === record.studentId &&
                f.feeCategory !== 'admission' &&
                ((f.monthYear && f.monthYear === record.monthYear) ||
                  f.billingPeriod.trim().toLowerCase() === normalizedPeriod.toLowerCase())
            );
      if (duplicate) {
        return {
          ok: false,
          error:
            feeCategory === 'admission'
              ? `An admission fee record already exists for ${student.fullName}.`
              : `A monthly fee record for ${normalizedPeriod} already exists for ${student.fullName}.`,
        };
      }

      let dueDate: string;
      let dueDateOverridden = false;
      if (record.dueDateOverride) {
        if (!isValidISODate(record.dueDateOverride)) {
          return { ok: false, error: 'Override due date must be a valid calendar date.' };
        }
        dueDate = record.dueDateOverride;
        dueDateOverridden = true;
      } else {
        dueDate = calculateMonthlyDueDate(record.monthYear, student.feeDueDay);
      }

      const paidDate = record.status === 'Paid' ? record.paidDate || todayISO() : undefined;
      const computedStatus = computeFeeStatus({
        status: record.status,
        dueDate,
        paidDate,
      });

      const next: FeeRecord = {
        id: createId('fee'),
        studentId: record.studentId,
        feeCategory,
        monthYear: record.monthYear,
        billingPeriod: normalizedPeriod,
        amount: record.amount,
        dueDate,
        dueDateOverridden,
        status: computedStatus,
        paidDate,
        paymentMethod: record.status === 'Paid' ? record.paymentMethod ?? 'UPI' : undefined,
        notes: record.notes?.trim() || undefined,
      };
      setState((prev) => ({ ...prev, fees: [next, ...prev.fees] }));
      return { ok: true, fee: next };
    },
    [state.students, state.fees]
  );

  const updateFeeRecord = useCallback((id: string, patch: Partial<FeeRecord>) => {
    setState((prev) => ({
      ...prev,
      fees: prev.fees.map((f) => {
        if (f.id !== id) return f;
        const next = { ...f, ...patch };
        return { ...next, status: computeFeeStatus(next) };
      }),
    }));
  }, []);

  const overrideFeeDueDate = useCallback((id: string, newDueDate: string) => {
    if (!isValidISODate(newDueDate)) {
      return { ok: false, error: 'Please select a valid calendar due date.' };
    }
    setState((prev) => ({
      ...prev,
      fees: prev.fees.map((f) => {
        if (f.id !== id) return f;
        const next: FeeRecord = {
          ...f,
          dueDate: newDueDate,
          dueDateOverridden: true,
        };
        return { ...next, status: computeFeeStatus(next) };
      }),
    }));
    return { ok: true };
  }, []);

  const markFeePaid = useCallback(
    (
      id: string,
      payment:
        | FeeRecord['paymentMethod']
        | {
            paymentMethod: FeeRecord['paymentMethod'];
            paidDate?: string;
            amountReceived?: number;
            notes?: string;
          }
    ) => {
      const details =
        typeof payment === 'string' || payment === undefined
          ? { paymentMethod: payment ?? 'UPI' }
          : payment;
      const resolvedPaidDate =
        details.paidDate && isValidISODate(details.paidDate) ? details.paidDate : todayISO();

      setState((prev) => ({
        ...prev,
        fees: prev.fees.map((f) => {
          if (f.id !== id) return f;
          const nextAmount =
            typeof details.amountReceived === 'number' &&
            Number.isFinite(details.amountReceived) &&
            details.amountReceived > 0
              ? details.amountReceived
              : f.amount;
          return {
            ...f,
            amount: nextAmount,
            status: 'Paid',
            paidDate: resolvedPaidDate,
            paymentMethod: details.paymentMethod ?? 'UPI',
            notes: details.notes?.trim() ? details.notes.trim() : f.notes,
          };
        }),
      }));
    },
    []
  );

  const deleteFeeRecord = useCallback((id: string) => {
    setState((prev) => ({ ...prev, fees: prev.fees.filter((f) => f.id !== id) }));
  }, []);

  const addWeightLog = useCallback(
    (entry: Omit<WeightLog, 'id'>) => {
      const monthKey =
        entry.monthYear && isValidMonthYear(entry.monthYear)
          ? entry.monthYear
          : entry.date.slice(0, 7);

      const duplicate = state.weightLogs.some((w) => {
        const wMonth = w.monthYear && isValidMonthYear(w.monthYear) ? w.monthYear : w.date.slice(0, 7);
        return w.studentId === entry.studentId && wMonth === monthKey;
      });
      if (duplicate) {
        return {
          ok: false,
          error: `A weight record for ${formatMonthYearLabel(monthKey)} already exists for this student. Use Edit to update it.`,
        };
      }

      const next: WeightLog = {
        ...entry,
        id: createId('wt'),
        monthYear: monthKey,
      };
      setState((prev) => ({
        ...prev,
        weightLogs: [...prev.weightLogs, next].sort((a, b) =>
          (a.monthYear ?? a.date.slice(0, 7)).localeCompare(b.monthYear ?? b.date.slice(0, 7))
        ),
      }));
      return { ok: true, log: next };
    },
    [state.weightLogs]
  );

  const updateWeightLog = useCallback(
    (id: string, patch: Partial<Omit<WeightLog, 'id' | 'studentId'>>) => {
      const existing = state.weightLogs.find((w) => w.id === id);
      if (!existing) {
        return { ok: false, error: 'Weight record not found.' };
      }
      const nextMonth =
        patch.monthYear && isValidMonthYear(patch.monthYear)
          ? patch.monthYear
          : patch.date
          ? patch.date.slice(0, 7)
          : existing.monthYear ?? existing.date.slice(0, 7);

      const conflict = state.weightLogs.some((w) => {
        if (w.id === id || w.studentId !== existing.studentId) return false;
        const wMonth = w.monthYear && isValidMonthYear(w.monthYear) ? w.monthYear : w.date.slice(0, 7);
        return wMonth === nextMonth;
      });
      if (conflict) {
        return {
          ok: false,
          error: `Another record already exists for ${formatMonthYearLabel(nextMonth)}.`,
        };
      }

      setState((prev) => ({
        ...prev,
        weightLogs: prev.weightLogs
          .map((w) => (w.id === id ? { ...w, ...patch, monthYear: nextMonth } : w))
          .sort((a, b) =>
            (a.monthYear ?? a.date.slice(0, 7)).localeCompare(b.monthYear ?? b.date.slice(0, 7))
          ),
      }));
      return { ok: true };
    },
    [state.weightLogs]
  );

  const deleteWeightLog = useCallback((id: string) => {
    setState((prev) => ({
      ...prev,
      weightLogs: prev.weightLogs.filter((w) => w.id !== id),
    }));
  }, []);

  const submitInquiry = useCallback(
    (
      input: Omit<Inquiry, 'id' | 'created_at' | 'inquiry_status' | 'student_account_created' | 'admin_notes'>
    ) => {
      const normalizedPhone = input.phone_number.replace(/\D/g, '');
      const nowMs = Date.now();
      const duplicate = state.inquiries.find((existing) => {
        const samePhone = existing.phone_number.replace(/\D/g, '') === normalizedPhone;
        const sameClass = existing.preferred_class_type === input.preferred_class_type;
        const openStatus = existing.inquiry_status === 'New' || existing.inquiry_status === 'Under Review';
        const recent = nowMs - new Date(existing.created_at).getTime() < 24 * 60 * 60 * 1000;
        return samePhone && sameClass && openStatus && recent;
      });
      if (duplicate) {
        return {
          ok: false,
          error:
            'An active application with this phone number and class preference was already submitted recently. We will contact you shortly.',
        };
      }

      const id =
        typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
          ? crypto.randomUUID()
          : createId('inq');

      const next: Inquiry = {
        id,
        full_name: input.full_name.trim(),
        age: input.age,
        gender: input.gender?.trim() || undefined,
        phone_number: input.phone_number.trim(),
        email: input.email?.trim() || undefined,
        emergency_contact_name: input.emergency_contact_name.trim(),
        emergency_contact_phone: input.emergency_contact_phone.trim(),
        preferred_class_type: input.preferred_class_type,
        preferred_class_timing: input.preferred_class_timing.trim(),
        previous_experience: input.previous_experience.trim(),
        wellness_goals: input.wellness_goals?.trim() || undefined,
        additional_information: input.additional_information?.trim() || undefined,
        inquiry_status: 'New',
        created_at: new Date().toISOString(),
        student_account_created: false,
      };
      setState((prev) => ({ ...prev, inquiries: [next, ...prev.inquiries] }));
      return { ok: true, inquiry: next };
    },
    [state.inquiries]
  );

  const updateInquiry = useCallback(
    (
      id: string,
      patch: { inquiry_status?: InquiryStatus; admin_notes?: string; student_account_created?: boolean }
    ) => {
      setState((prev) => ({
        ...prev,
        inquiries: prev.inquiries.map((inq) => (inq.id === id ? { ...inq, ...patch } : inq)),
      }));
    },
    []
  );

  const deleteInquiry = useCallback((id: string) => {
    setState((prev) => ({ ...prev, inquiries: prev.inquiries.filter((inq) => inq.id !== id) }));
  }, []);

  const resetDemoData = useCallback(() => {
    const fresh = defaultState();
    setState(fresh);
  }, []);

  // Derive Pending / Overdue dynamically from each fee record's own stored dueDate.
  const effectiveFees = useMemo(
    () =>
      state.fees.map((fee) => ({
        ...fee,
        status: computeFeeStatus(fee),
      })),
    [state.fees]
  );

  const value = useMemo<DataContextValue>(
    () => ({
      ...state,
      fees: effectiveFees,
      user,
      authLoading,
      isLiveAuth: isSupabaseConfigured,
      currentStudent,
      login,
      loginAsync,
      requestPasswordResetAsync,
      loginAsRolePreview,
      logout,
      updateSettings,
      updateProgram,
      addAchievement,
      updateAchievement,
      deleteAchievement,
      addTestimonial,
      updateTestimonial,
      deleteTestimonial,
      createStudent,
      updateStudent,
      setStudentActiveStatus,
      deleteStudent,
      createBatch,
      updateBatch,
      deleteBatch,
      saveBatchAttendance,
      markTrainerDayOff,
      createFeeRecord,
      updateFeeRecord,
      overrideFeeDueDate,
      markFeePaid,
      deleteFeeRecord,
      addWeightLog,
      updateWeightLog,
      deleteWeightLog,
      submitInquiry,
      updateInquiry,
      deleteInquiry,
      resetDemoData,
    }),
    [
      state,
      effectiveFees,
      user,
      authLoading,
      currentStudent,
      login,
      loginAsync,
      requestPasswordResetAsync,
      loginAsRolePreview,
      logout,
      updateSettings,
      updateProgram,
      addAchievement,
      updateAchievement,
      deleteAchievement,
      addTestimonial,
      updateTestimonial,
      deleteTestimonial,
      createStudent,
      updateStudent,
      setStudentActiveStatus,
      deleteStudent,
      createBatch,
      updateBatch,
      deleteBatch,
      saveBatchAttendance,
      markTrainerDayOff,
      createFeeRecord,
      updateFeeRecord,
      overrideFeeDueDate,
      markFeePaid,
      deleteFeeRecord,
      addWeightLog,
      updateWeightLog,
      deleteWeightLog,
      submitInquiry,
      updateInquiry,
      deleteInquiry,
      resetDemoData,
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
