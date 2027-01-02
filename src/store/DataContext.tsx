import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createId, todayISO } from '../lib/format';
import { isAuthExpiredError, toFriendlyError } from '../lib/errors';
import {
  calculateMonthlyDueDate,
  computeFeeStatus,
  formatMonthYearLabel,
  isValidFeeDueDay,
  isValidISODate,
  isValidMonthYear,
} from '../lib/fees';
import { normalizeAttendanceStatus } from '../lib/attendance';
import {
  ensureSupabaseInitialized,
  getSupabaseConfigErrorMessage,
  isSupabaseConfigured,
  supabase,
} from '../lib/supabase/client';
import {
  getCurrentSupabaseSession,
  requestPasswordReset,
  signInWithSupabase,
  signOutFromSupabase,
  updatePasswordWithSupabase,
} from '../lib/supabase/auth';
import {
  attendanceService,
  batchesService,
  enrollmentsService,
  feesService,
  inquiriesService,
  siteMediaService,
  studentsService,
  usersService,
  weightsService,
} from '../lib/supabase/services';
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
  WebsiteGalleryItem,
  WeightLog,
  YogaProgram,
} from '../types';
import {
  INITIAL_PROGRAMS,
  INITIAL_SETTINGS,
} from './seedData';

const LEGACY_STORAGE_KEY = 'babita_fitness_store_v1';
const LEGACY_SESSION_KEY = 'babita_fitness_session_v1';
const CMS_STORAGE_KEY = 'babita_fitness_cms_v1';

interface PersistedState {
  settings: StudioSettings;
  achievements: AchievementItem[];
  testimonials: TestimonialItem[];
  programs: YogaProgram[];
  galleryItems: WebsiteGalleryItem[];
  batches: Batch[];
  students: Student[];
  accounts: AccountCredential[];
  attendance: AttendanceRecord[];
  fees: FeeRecord[];
  weightLogs: WeightLog[];
  inquiries: Inquiry[];
}

interface CmsState {
  settings: StudioSettings;
  achievements: AchievementItem[];
  testimonials: TestimonialItem[];
  programs: YogaProgram[];
  galleryItems: WebsiteGalleryItem[];
}

function emptyOperationalState() {
  return {
    batches: [] as Batch[],
    students: [] as Student[],
    accounts: [] as AccountCredential[],
    attendance: [] as AttendanceRecord[],
    fees: [] as FeeRecord[],
    weightLogs: [] as WeightLog[],
    inquiries: [] as Inquiry[],
  };
}

function loadCmsState(): CmsState {
  try {
    // Purge legacy demo-seeded caches and session keys so old credentials can never resurface.
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    window.sessionStorage.removeItem(LEGACY_SESSION_KEY);
    const raw = window.localStorage.getItem(CMS_STORAGE_KEY);
    if (!raw) {
      return {
        settings: INITIAL_SETTINGS,
        achievements: [],
        testimonials: [],
        programs: INITIAL_PROGRAMS,
        galleryItems: [],
      };
    }
    const parsed = JSON.parse(raw) as Partial<CmsState>;
    return {
      settings: { ...INITIAL_SETTINGS, ...(parsed.settings ?? {}) },
      achievements: Array.isArray(parsed.achievements)
        ? parsed.achievements.filter((a) => !a.isPlaceholder)
        : [],
      testimonials: Array.isArray(parsed.testimonials)
        ? parsed.testimonials.filter((t) => !t.isPlaceholder)
        : [],
      programs:
        Array.isArray(parsed.programs) && parsed.programs.length
          ? parsed.programs
          : INITIAL_PROGRAMS,
      galleryItems: Array.isArray(parsed.galleryItems)
        ? parsed.galleryItems.filter((g) => !g.isPlaceholder)
        : [],
    };
  } catch {
    return {
      settings: INITIAL_SETTINGS,
      achievements: [],
      testimonials: [],
      programs: INITIAL_PROGRAMS,
      galleryItems: [],
    };
  }
}

function defaultState(): PersistedState {
  return {
    ...loadCmsState(),
    ...emptyOperationalState(),
  };
}

function formatTimeShort(value: string): string {
  return typeof value === 'string' && value.length >= 5 ? value.slice(0, 5) : value;
}

function loadState(): PersistedState {
  return defaultState();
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
  dataLoading: boolean;
  hasLoadedData: boolean;
  dataError: string | null;
  mediaSyncError: string | null;
  isLiveAuth: boolean;
  passwordRecovery: boolean;
  currentStudent: Student | null;
  refreshData: () => Promise<void>;
  loginAsync: (
    email: string,
    password: string
  ) => Promise<{ ok: boolean; error?: string; user?: AuthUser }>;
  requestPasswordResetAsync: (email: string) => Promise<{ ok: boolean; error?: string; message?: string }>;
  completePasswordResetAsync: (newPassword: string) => Promise<{ ok: boolean; error?: string }>;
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
  addGalleryItem: (item: Omit<WebsiteGalleryItem, 'id'>) => void;
  updateGalleryItem: (id: string, patch: Partial<WebsiteGalleryItem>) => void;
  deleteGalleryItem: (id: string) => void;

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
}

const DataContext = createContext<DataContextValue | null>(null);

export function DataProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<PersistedState>(() => loadState());
  const [user, setUser] = useState<AuthUser | null>(null);
  const [supabaseReady, setSupabaseReady] = useState<boolean>(isSupabaseConfigured);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [passwordRecovery, setPasswordRecovery] = useState<boolean>(false);
  const [dataLoading, setDataLoading] = useState<boolean>(false);
  const [hasLoadedData, setHasLoadedData] = useState<boolean>(!isSupabaseConfigured);
  const [dataError, setDataError] = useState<string | null>(null);
  const [mediaSyncError, setMediaSyncError] = useState<string | null>(null);
  const founderNameRef = useRef<string>(state.settings.founderName);
  const settingsRef = useRef<StudioSettings>(state.settings);
  const galleryItemsRef = useRef<WebsiteGalleryItem[]>(state.galleryItems);
  const hydrationSeqRef = useRef<number>(0);

  useEffect(() => {
    founderNameRef.current = state.settings.founderName;
    settingsRef.current = state.settings;
  }, [state.settings]);

  useEffect(() => {
    galleryItemsRef.current = state.galleryItems;
  }, [state.galleryItems]);

  // Persist only editable website CMS content locally; never cache operational PII in localStorage.
  useEffect(() => {
    try {
      const cms: CmsState = {
        settings: state.settings,
        achievements: state.achievements,
        testimonials: state.testimonials,
        programs: state.programs,
        galleryItems: state.galleryItems,
      };
      window.localStorage.setItem(CMS_STORAGE_KEY, JSON.stringify(cms));
    } catch {
      // Ignore quota errors gracefully
    }
  }, [state.settings, state.achievements, state.testimonials, state.programs, state.galleryItems]);

  // Load public website settings and gallery photos from Supabase so all visitors share cloud media.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const ready = await ensureSupabaseInitialized();
      if (cancelled || !ready) return;
      setSupabaseReady(true);

      const [settingsRes, galleryRes] = await Promise.all([
        siteMediaService.getSettings(),
        siteMediaService.listGallery(),
      ]);
      if (cancelled) return;

      if (settingsRes.error || galleryRes.error) {
        setMediaSyncError(
          settingsRes.error ??
            galleryRes.error ??
            'Cloud website media tables are not ready yet. Run supabase/migrations/20270102_site_media_storage.sql in Supabase SQL Editor.'
        );
      } else {
        setMediaSyncError(null);
      }

      setState((prev) => {
        const nextSettings =
          !settingsRes.error && settingsRes.data && typeof settingsRes.data === 'object'
            ? { ...INITIAL_SETTINGS, ...prev.settings, ...(settingsRes.data as Partial<StudioSettings>) }
            : prev.settings;
        const nextGallery =
          !galleryRes.error && galleryRes.data
            ? galleryRes.data.map((row) => ({
                id: row.id,
                title: row.title,
                category: row.category,
                caption: row.caption,
                image: row.image_url,
                storagePath: row.storage_path ?? undefined,
                isPlaceholder: false,
              }))
            : prev.galleryItems;
        settingsRef.current = nextSettings;
        galleryItemsRef.current = nextGallery;
        return {
          ...prev,
          settings: nextSettings,
          galleryItems: nextGallery,
        };
      });
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Auth sessions are managed strictly by Supabase Auth; never persist user role objects in sessionStorage.

  // Restore active Supabase session on mount and subscribe to auth state changes.
  useEffect(() => {
    let cancelled = false;
    let unsubscribe: (() => void) | null = null;

    (async () => {
      const ready = await ensureSupabaseInitialized();
      if (cancelled) return;
      setSupabaseReady(ready);

      if (!ready || !supabase) {
        setHasLoadedData(true);
        setAuthLoading(false);
        return;
      }

      const { data } = await getCurrentSupabaseSession();
      if (cancelled) return;
      if (data) {
        setUser({
          id: data.userId,
          email: data.email,
          name: data.role === 'admin' ? founderNameRef.current : data.email.split('@')[0],
          role: data.role,
          studentId: data.role === 'student' ? data.userId : undefined,
        });
      } else {
        setUser(null);
      }
      setAuthLoading(false);

      const { data: listener } = supabase.auth.onAuthStateChange((event) => {
        if (event === 'PASSWORD_RECOVERY') {
          setPasswordRecovery(true);
        } else if (event === 'SIGNED_OUT') {
          hydrationSeqRef.current += 1;
          setPasswordRecovery(false);
          setUser(null);
          setDataError(null);
          setHasLoadedData(false);
          setState((prev) => ({ ...prev, ...emptyOperationalState() }));
        }
      });
      unsubscribe = () => listener.subscription.unsubscribe();
    })();

    return () => {
      cancelled = true;
      unsubscribe?.();
    };
  }, []);

  const hydrateFromSupabase = useCallback(async (activeUser: AuthUser | null) => {
    if (!isSupabaseConfigured) return;
    const reqId = ++hydrationSeqRef.current;
    if (!activeUser) {
      setDataError(null);
      setDataLoading(false);
      setHasLoadedData(true);
      setState((prev) => ({ ...prev, ...emptyOperationalState() }));
      return;
    }

    setDataLoading(true);
    setDataError(null);

    try {
      if (activeUser.role === 'admin') {
        const [
          usersRes,
          profilesRes,
          batchesRes,
          enrollRes,
          attRes,
          feesRes,
          weightsRes,
          inquiriesRes,
        ] = await Promise.all([
          usersService.list(),
          studentsService.listProfiles(),
          batchesService.list(),
          enrollmentsService.listAll(),
          attendanceService.listAll(),
          feesService.listAll(),
          weightsService.listAll(),
          inquiriesService.listAll(),
        ]);

        const firstError =
          usersRes.error ||
          profilesRes.error ||
          batchesRes.error ||
          enrollRes.error ||
          attRes.error ||
          feesRes.error ||
          weightsRes.error ||
          inquiriesRes.error;

        if (reqId !== hydrationSeqRef.current) return;

        if (firstError) {
          setDataError(toFriendlyError(firstError, 'Some studio records could not be loaded.'));
        }

        const userMap = new Map((usersRes.data ?? []).map((u) => [u.id, u]));
        const enrollmentByStudent = new Map<string, string>();
        for (const e of enrollRes.data ?? []) {
          if (!enrollmentByStudent.has(e.student_id)) {
            enrollmentByStudent.set(e.student_id, e.batch_id);
          }
        }

        const mappedBatches: Batch[] = (batchesRes.data ?? []).map((b) => ({
          id: b.id,
          name: b.batch_name,
          programId: b.class_type === 'personal' ? 'prog-personal' : 'prog-morning-group',
          mode: b.class_type === 'personal' ? 'Personal' : 'Group',
          days: Array.isArray(b.days_of_week) ? b.days_of_week : [],
          startTime: formatTimeShort(b.start_time),
          endTime: formatTimeShort(b.end_time),
          capacity: b.class_type === 'personal' ? 1 : 12,
          location: '',
          notes: '',
          active: true,
        }));

        const mappedStudents: Student[] = (profilesRes.data ?? []).map((p) => {
          const usr = userMap.get(p.user_id);
          return {
            id: p.user_id,
            fullName: p.full_name,
            age: p.age,
            email: usr?.email ?? '',
            phone: p.phone_number,
            dateOfBirth: '',
            joinedDate: p.joined_date,
            batchId: enrollmentByStudent.get(p.user_id) ?? '',
            classType: p.class_type === 'personal' ? 'Personal' : 'Group',
            status: usr ? (usr.is_active ? 'Active' : 'Inactive') : 'Active',
            wellnessGoal: '',
            healthNotes: '',
            emergencyContact: [p.emergency_contact_name, p.emergency_contact_phone]
              .filter(Boolean)
              .join(' · '),
            emergencyContactName: p.emergency_contact_name,
            emergencyContactPhone: p.emergency_contact_phone,
            monthlyFeeAmount: 0,
            feeDueDay: isValidFeeDueDay(p.fee_due_day) ? p.fee_due_day : 5,
          };
        });

        const mappedAttendance: AttendanceRecord[] = (attRes.data ?? []).map((a) => ({
          id: a.id,
          studentId: a.student_id,
          batchId: a.batch_id,
          date: a.date,
          status: normalizeAttendanceStatus(a.status),
          note: a.note ?? undefined,
        }));

        const mappedFees: FeeRecord[] = (feesRes.data ?? []).map((f) => {
          const isAdmission = f.fee_category === 'admission';
          return {
            id: f.id,
            studentId: f.student_id,
            feeCategory: f.fee_category,
            monthYear: f.month_year,
            billingPeriod: isAdmission ? 'Admission Fee' : formatMonthYearLabel(f.month_year),
            amount: Number(f.amount),
            dueDate: f.due_date,
            dueDateOverridden: Boolean(f.due_date_overridden),
            paidDate: f.paid_on ?? undefined,
            paymentMethod: f.payment_mode ?? undefined,
            status: computeFeeStatus({
              status: f.status === 'paid' ? 'Paid' : 'Pending',
              dueDate: f.due_date,
              paidDate: f.paid_on ?? undefined,
            }),
          };
        });

        const mappedWeights: WeightLog[] = (weightsRes.data ?? []).map((w) => ({
          id: w.id,
          studentId: w.student_id,
          monthYear: w.month_year,
          date: w.recorded_date,
          weightKg: Number(w.weight_kg),
        }));

        const mappedInquiries: Inquiry[] = (inquiriesRes.data ?? []).map((i) => ({
          id: i.id,
          full_name: i.full_name,
          age: i.age,
          gender: i.gender ?? undefined,
          phone_number: i.phone_number,
          email: i.email ?? undefined,
          emergency_contact_name: i.emergency_contact_name,
          emergency_contact_phone: i.emergency_contact_phone,
          preferred_class_type: i.preferred_class_type,
          preferred_class_timing: i.preferred_class_timing,
          previous_experience: i.previous_experience,
          wellness_goals: i.wellness_goals ?? undefined,
          additional_information: i.additional_information ?? undefined,
          inquiry_status: i.inquiry_status,
          created_at: i.created_at,
          admin_notes: i.admin_notes ?? undefined,
          student_account_created: i.student_account_created,
        }));

        setState((prev) => ({
          ...prev,
          batches: mappedBatches,
          students: mappedStudents,
          accounts: [],
          attendance: mappedAttendance,
          fees: mappedFees,
          weightLogs: mappedWeights,
          inquiries: mappedInquiries,
        }));
      } else {
        // Student role: strictly RLS-scoped reads for own records only.
        const [profilesRes, batchesRes, enrollRes, attRes, feesRes, weightsRes] =
          await Promise.all([
            studentsService.listProfiles(),
            batchesService.list(),
            enrollmentsService.listAll(),
            attendanceService.listByStudent(activeUser.id),
            feesService.listAll(),
            weightsService.listByStudent(activeUser.id),
          ]);

        const firstError =
          profilesRes.error ||
          batchesRes.error ||
          enrollRes.error ||
          attRes.error ||
          feesRes.error ||
          weightsRes.error;

        if (reqId !== hydrationSeqRef.current) return;

        if (firstError) {
          setDataError(toFriendlyError(firstError, 'Some student records could not be loaded.'));
        }

        const enrollmentByStudent = new Map<string, string>();
        for (const e of enrollRes.data ?? []) {
          if (!enrollmentByStudent.has(e.student_id)) {
            enrollmentByStudent.set(e.student_id, e.batch_id);
          }
        }

        const mappedBatches: Batch[] = (batchesRes.data ?? []).map((b) => ({
          id: b.id,
          name: b.batch_name,
          programId: b.class_type === 'personal' ? 'prog-personal' : 'prog-morning-group',
          mode: b.class_type === 'personal' ? 'Personal' : 'Group',
          days: Array.isArray(b.days_of_week) ? b.days_of_week : [],
          startTime: formatTimeShort(b.start_time),
          endTime: formatTimeShort(b.end_time),
          capacity: b.class_type === 'personal' ? 1 : 12,
          location: '',
          notes: '',
          active: true,
        }));

        const mappedStudents: Student[] = (profilesRes.data ?? [])
          .filter((p) => p.user_id === activeUser.id)
          .map((p) => ({
            id: p.user_id,
            fullName: p.full_name,
            age: p.age,
            email: activeUser.email,
            phone: p.phone_number,
            dateOfBirth: '',
            joinedDate: p.joined_date,
            batchId: enrollmentByStudent.get(p.user_id) ?? '',
            classType: p.class_type === 'personal' ? 'Personal' : 'Group',
            status: 'Active',
            wellnessGoal: '',
            healthNotes: '',
            emergencyContact: [p.emergency_contact_name, p.emergency_contact_phone]
              .filter(Boolean)
              .join(' · '),
            emergencyContactName: p.emergency_contact_name,
            emergencyContactPhone: p.emergency_contact_phone,
            monthlyFeeAmount: 0,
            feeDueDay: isValidFeeDueDay(p.fee_due_day) ? p.fee_due_day : 5,
          }));

        const mappedAttendance: AttendanceRecord[] = (attRes.data ?? []).map((a) => ({
          id: a.id,
          studentId: a.student_id,
          batchId: a.batch_id,
          date: a.date,
          status: normalizeAttendanceStatus(a.status),
          note: a.note ?? undefined,
        }));

        const mappedFees: FeeRecord[] = (feesRes.data ?? [])
          .filter((f) => f.student_id === activeUser.id)
          .map((f) => {
            const isAdmission = f.fee_category === 'admission';
            return {
              id: f.id,
              studentId: f.student_id,
              feeCategory: f.fee_category,
              monthYear: f.month_year,
              billingPeriod: isAdmission ? 'Admission Fee' : formatMonthYearLabel(f.month_year),
              amount: Number(f.amount),
              dueDate: f.due_date,
              dueDateOverridden: Boolean(f.due_date_overridden),
              paidDate: f.paid_on ?? undefined,
              paymentMethod: f.payment_mode ?? undefined,
              status: computeFeeStatus({
                status: f.status === 'paid' ? 'Paid' : 'Pending',
                dueDate: f.due_date,
                paidDate: f.paid_on ?? undefined,
              }),
            };
          });

        const mappedWeights: WeightLog[] = (weightsRes.data ?? []).map((w) => ({
          id: w.id,
          studentId: w.student_id,
          monthYear: w.month_year,
          date: w.recorded_date,
          weightKg: Number(w.weight_kg),
        }));

        setState((prev) => ({
          ...prev,
          batches: mappedBatches,
          students: mappedStudents,
          accounts: [],
          attendance: mappedAttendance,
          fees: mappedFees,
          weightLogs: mappedWeights,
          inquiries: [],
        }));

        const ownProfile = mappedStudents[0];
        if (ownProfile && activeUser.name !== ownProfile.fullName) {
          setUser((prev) => (prev ? { ...prev, name: ownProfile.fullName } : prev));
        }
      }
      if (reqId === hydrationSeqRef.current) {
        setHasLoadedData(true);
      }
    } catch (err) {
      if (reqId !== hydrationSeqRef.current) return;
      if (isAuthExpiredError(err)) {
        setDataError('Your session has expired. Please sign in again to continue.');
      } else {
        setDataError(toFriendlyError(err, 'Unable to load records from the studio database.'));
      }
      setHasLoadedData(true);
    } finally {
      if (reqId === hydrationSeqRef.current) {
        setDataLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!supabaseReady || authLoading) return;
    void hydrateFromSupabase(user);
  }, [supabaseReady, authLoading, user?.id, user?.role, hydrateFromSupabase]);

  const refreshData = useCallback(async () => {
    await hydrateFromSupabase(user);
  }, [hydrateFromSupabase, user]);

  const currentStudent = useMemo(() => {
    if (!user || user.role !== 'student' || !user.studentId) return null;
    return state.students.find((s) => s.id === user.studentId) ?? null;
  }, [user, state.students]);

  const loginAsync = useCallback(
    async (email: string, password: string) => {
      const ready = await ensureSupabaseInitialized();
      setSupabaseReady(ready);
      if (!ready) {
        return {
          ok: false,
          error: getSupabaseConfigErrorMessage(),
        };
      }
      const res = await signInWithSupabase(email, password);
      if (res.error || !res.data) {
        return { ok: false, error: res.error ?? 'Invalid email or password.' };
      }
      const nextUser: AuthUser = {
        id: res.data.userId,
        email: res.data.email,
        name:
          res.data.role === 'admin'
            ? state.settings.founderName
            : res.data.email.split('@')[0],
        role: res.data.role,
        studentId: res.data.role === 'student' ? res.data.userId : undefined,
      };
      setPasswordRecovery(false);
      setUser(nextUser);
      return { ok: true, user: nextUser };
    },
    [state.settings.founderName]
  );

  const requestPasswordResetAsync = useCallback(async (email: string) => {
    const ready = await ensureSupabaseInitialized();
    setSupabaseReady(ready);
    if (!ready) {
      return {
        ok: false,
        error: getSupabaseConfigErrorMessage(),
      };
    }
    const res = await requestPasswordReset(email);
    if (res.error) return { ok: false, error: res.error };
    return {
      ok: true,
      message: 'If an active studio account matches that email, password reset instructions have been sent.',
    };
  }, []);

  const completePasswordResetAsync = useCallback(async (newPassword: string) => {
    const ready = await ensureSupabaseInitialized();
    setSupabaseReady(ready);
    if (!ready) {
      return { ok: false, error: getSupabaseConfigErrorMessage() };
    }
    const res = await updatePasswordWithSupabase(newPassword);
    if (res.error) return { ok: false, error: res.error };
    setPasswordRecovery(false);
    await signOutFromSupabase();
    setUser(null);
    setDataError(null);
    setState((prev) => ({ ...prev, ...emptyOperationalState() }));
    return { ok: true };
  }, []);

  const logout = useCallback(() => {
    hydrationSeqRef.current += 1;
    setPasswordRecovery(false);
    setUser(null);
    setDataError(null);
    setHasLoadedData(!isSupabaseConfigured);
    setState((prev) => ({ ...prev, ...emptyOperationalState() }));
    if (isSupabaseConfigured) {
      void signOutFromSupabase();
    }
  }, []);

  const updateSettings = useCallback(
    (patch: Partial<StudioSettings>) => {
      const nextSettings = { ...settingsRef.current, ...patch };
      settingsRef.current = nextSettings;
      setState((prev) => ({ ...prev, settings: { ...prev.settings, ...patch } }));
      if (isSupabaseConfigured && user?.role === 'admin') {
        void siteMediaService
          .saveSettings(nextSettings as unknown as Record<string, unknown>)
          .then((res) => {
            if (res.error) {
              setMediaSyncError(
                `${res.error} Run supabase/migrations/20270102_site_media_storage.sql in Supabase SQL Editor.`
              );
            } else {
              setMediaSyncError(null);
            }
          });
      }
    },
    [user?.role]
  );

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

  const isUuid = (val: string) =>
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(val);

  const addGalleryItem = useCallback(
    (item: Omit<WebsiteGalleryItem, 'id'>) => {
      const tempId = createId('gal');
      const next: WebsiteGalleryItem = { ...item, id: tempId };
      setState((prev) => ({ ...prev, galleryItems: [next, ...prev.galleryItems] }));

      if (isSupabaseConfigured && user?.role === 'admin') {
        void (async () => {
          const res = await siteMediaService.createGalleryItem({
            title: item.title,
            category: item.category,
            caption: item.caption,
            image_url: item.image,
            storage_path: item.storagePath ?? null,
          });
          if (res.data) {
            setMediaSyncError(null);
            const saved = res.data;
            setState((prev) => ({
              ...prev,
              galleryItems: prev.galleryItems.map((g) =>
                g.id === tempId
                  ? {
                      id: saved.id,
                      title: saved.title,
                      category: saved.category,
                      caption: saved.caption,
                      image: saved.image_url,
                      storagePath: saved.storage_path ?? undefined,
                      isPlaceholder: false,
                    }
                  : g
              ),
            }));
          } else if (res.error) {
            setMediaSyncError(
              `${res.error} Run supabase/migrations/20270102_site_media_storage.sql in Supabase SQL Editor.`
            );
          }
        })();
      }
    },
    [user?.role]
  );

  const updateGalleryItem = useCallback(
    (id: string, patch: Partial<WebsiteGalleryItem>) => {
      const current = galleryItemsRef.current.find((g) => g.id === id);
      const previousStoragePath =
        patch.storagePath !== undefined &&
        current?.storagePath &&
        current.storagePath !== patch.storagePath
          ? current.storagePath
          : undefined;

      setState((prev) => ({
        ...prev,
        galleryItems: prev.galleryItems.map((g) => (g.id === id ? { ...g, ...patch } : g)),
      }));

      if (isSupabaseConfigured && user?.role === 'admin') {
        if (isUuid(id)) {
          const dbPatch: {
            title?: string;
            category?: WebsiteGalleryItem['category'];
            caption?: string;
            image_url?: string;
            storage_path?: string | null;
          } = {};
          if (patch.title !== undefined) dbPatch.title = patch.title;
          if (patch.category !== undefined) dbPatch.category = patch.category;
          if (patch.caption !== undefined) dbPatch.caption = patch.caption;
          if (patch.image !== undefined) dbPatch.image_url = patch.image;
          if (patch.storagePath !== undefined) dbPatch.storage_path = patch.storagePath || null;
          if (Object.keys(dbPatch).length > 0) {
            void siteMediaService.updateGalleryItem(id, dbPatch);
          }
        }
        if (previousStoragePath) {
          void siteMediaService.deleteStorageFile(previousStoragePath);
        }
      }
    },
    [user?.role]
  );

  const deleteGalleryItem = useCallback(
    (id: string) => {
      const target = galleryItemsRef.current.find((g) => g.id === id);
      const storagePathToDelete = target?.storagePath;

      setState((prev) => ({
        ...prev,
        galleryItems: prev.galleryItems.filter((g) => g.id !== id),
      }));

      if (isSupabaseConfigured && user?.role === 'admin') {
        if (isUuid(id)) {
          void siteMediaService.deleteGalleryItem(id);
        }
        if (storagePathToDelete) {
          void siteMediaService.deleteStorageFile(storagePathToDelete);
        }
      }
    },
    [user?.role]
  );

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
      dataLoading,
      hasLoadedData,
      dataError,
      mediaSyncError,
      isLiveAuth: supabaseReady,
      passwordRecovery,
      currentStudent,
      refreshData,
      loginAsync,
      requestPasswordResetAsync,
      completePasswordResetAsync,
      logout,
      updateSettings,
      updateProgram,
      addAchievement,
      updateAchievement,
      deleteAchievement,
      addTestimonial,
      updateTestimonial,
      deleteTestimonial,
      addGalleryItem,
      updateGalleryItem,
      deleteGalleryItem,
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
    }),
    [
      state,
      effectiveFees,
      user,
      authLoading,
      dataLoading,
      hasLoadedData,
      dataError,
      mediaSyncError,
      supabaseReady,
      passwordRecovery,
      currentStudent,
      refreshData,
      loginAsync,
      requestPasswordResetAsync,
      completePasswordResetAsync,
      logout,
      updateSettings,
      updateProgram,
      addAchievement,
      updateAchievement,
      deleteAchievement,
      addTestimonial,
      updateTestimonial,
      deleteTestimonial,
      addGalleryItem,
      updateGalleryItem,
      deleteGalleryItem,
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
    ]
  );

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>;
}

export function useData() {
  const ctx = useContext(DataContext);
  if (!ctx) throw new Error('useData must be used within DataProvider');
  return ctx;
}
