import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  ArrowUpDown,
  Copy,
  Check,
  Eye,
  EyeOff,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserX,
} from 'lucide-react';
import { useData } from '../../store/DataContext';
import type { Student } from '../../types';
import { formatCurrency, formatDate, todayISO } from '../../lib/format';
import { formatOrdinalDay, isValidFeeDueDay } from '../../lib/fees';
import { computeAttendanceSummary } from '../../lib/attendance';
import { enrollmentsService, studentsService } from '../../lib/supabase/services';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState } from '../../components/ui/States';
import {
  StatusText,
  attendanceTone,
  feeStatusTone,
  studentStatusTone,
} from '../../components/ui/StatusText';
import { useToast } from '../../components/ui/Toast';

const studentSchema = z.object({
  fullName: z.string().trim().min(2, 'Full name is required'),
  age: z
    .string()
    .optional()
    .refine(
      (val) => {
        if (!val || val.trim() === '') return true;
        const n = Number(val);
        return Number.isInteger(n) && n >= 5 && n <= 120;
      },
      { message: 'Enter a valid age between 5 and 120' }
    ),
  phone: z.string().trim().min(8, 'Phone number is required'),
  email: z.string().trim().email('Valid email address is required'),
  emergencyContactName: z.string().trim().min(2, 'Emergency contact name is required'),
  emergencyContactPhone: z.string().trim().min(8, 'Emergency contact phone is required'),
  classType: z.enum(['Personal', 'Group']),
  batchId: z.string().min(1, 'Assign a class or batch'),
  joinedDate: z.string().min(1, 'Joining date is required'),
  status: z.enum(['Active', 'Paused', 'Inactive']),
  admissionFeeAmount: z.string().optional(),
  admissionFeeStatus: z.enum(['Pending', 'Paid']),
  admissionPaymentMethod: z.enum(['UPI', 'Cash', 'Bank Transfer']),
  monthlyFeeAmount: z.string().min(1, 'Monthly fee is required'),
  feeDueDay: z
    .string()
    .min(1, 'Enter a due day between 1 and 31')
    .refine((val) => {
      const n = Number(val);
      return Number.isInteger(n) && isValidFeeDueDay(n);
    }, 'Due day must be a whole number between 1 and 31'),
  targetWeightKg: z.string().optional(),
  wellnessGoal: z.string().trim().min(4, 'Wellness goal is required'),
  healthNotes: z.string().trim().optional(),
  portalPassword: z.string().optional(),
});

type StudentFormValues = z.infer<typeof studentSchema>;

interface LoginHandoff {
  fullName: string;
  studentId: string;
  email: string;
  tempPassword: string;
  classLabel: string;
  initialFeesCount: number;
}

function shortStudentId(id: string): string {
  const cleaned = id.replace(/^stu[-_]?/i, '');
  if (cleaned.length <= 8) return `BF-${cleaned.toUpperCase()}`;
  return `BF-${cleaned.slice(0, 8).toUpperCase()}`;
}

function getStudentClassType(student: Student, batchMode?: 'Personal' | 'Group'): 'Personal' | 'Group' {
  return student.classType ?? batchMode ?? 'Group';
}

function splitLegacyEmergencyContact(raw: string): { name: string; phone: string } {
  const parts = raw.split(/\s*[·|—-]\s*/).map((p) => p.trim()).filter(Boolean);
  if (parts.length >= 2) {
    return { name: parts[0], phone: parts.slice(1).join(' ') };
  }
  const phoneMatch = raw.match(/(\+?\d[\d\s-]{6,}\d)/);
  if (phoneMatch) {
    const phone = phoneMatch[1].trim();
    const name = raw.replace(phoneMatch[1], '').replace(/[(),-]/g, '').trim();
    return { name: name || 'Emergency Contact', phone };
  }
  return { name: raw, phone: '' };
}

export function AdminStudents() {
  const {
    students,
    batches,
    attendance,
    fees,
    weightLogs,
    settings,
    isLiveAuth,
    refreshData,
    createStudent,
    updateStudent,
    setStudentActiveStatus,
    deleteStudent,
  } = useData();
  const { notify } = useToast();

  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | Student['status']>('All');
  const [classTypeFilter, setClassTypeFilter] = useState<'All' | 'Personal' | 'Group'>('All');
  const [sortBy, setSortBy] = useState<'name' | 'joinedDate' | 'monthlyFeeAmount'>('joinedDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;

  const [modalOpen, setModalOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [editing, setEditing] = useState<Student | null>(null);
  const [viewing, setViewing] = useState<Student | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Student | null>(null);
  const [statusToggleTarget, setStatusToggleTarget] = useState<{
    student: Student;
    nextActive: boolean;
  } | null>(null);
  const [handoff, setHandoff] = useState<LoginHandoff | null>(null);
  const [copiedHandoff, setCopiedHandoff] = useState(false);
  const [showPortalPassword, setShowPortalPassword] = useState(false);

  const generateTempPassword = () => {
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789!@#$';
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const next = Array.from(bytes, (b) => alphabet[b % alphabet.length]).join('');
    setValue('portalPassword', next, { shouldValidate: true });
    setShowPortalPassword(true);
  };

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors },
  } = useForm<StudentFormValues>({
    resolver: zodResolver(studentSchema),
  });

  const selectedClassType = watch('classType') ?? 'Group';
  const selectedAdmissionStatus = watch('admissionFeeStatus') ?? 'Pending';

  const matchingBatches = useMemo(() => {
    const byType = batches.filter((b) => b.mode === selectedClassType);
    return byType.length > 0 ? byType : batches;
  }, [batches, selectedClassType]);

  const toggleSort = (field: 'name' | 'joinedDate' | 'monthlyFeeAmount') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'name' ? 'asc' : 'desc');
    }
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = students.filter((s) => {
      const batch = batches.find((b) => b.id === s.batchId);
      const classType = getStudentClassType(s, batch?.mode);
      if (statusFilter !== 'All' && s.status !== statusFilter) return false;
      if (classTypeFilter !== 'All' && classType !== classTypeFilter) return false;
      if (!q) return true;
      return (
        s.id.toLowerCase().includes(q) ||
        shortStudentId(s.id).toLowerCase().includes(q) ||
        s.fullName.toLowerCase().includes(q) ||
        s.email.toLowerCase().includes(q) ||
        s.phone.toLowerCase().includes(q)
      );
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      if (sortBy === 'name') return a.fullName.localeCompare(b.fullName) * mult;
      if (sortBy === 'monthlyFeeAmount') return (a.monthlyFeeAmount - b.monthlyFeeAmount) * mult;
      return a.joinedDate.localeCompare(b.joinedDate) * mult;
    });
  }, [students, batches, query, statusFilter, classTypeFilter, sortBy, sortDir]);

  const paginated = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, maxPage);
    return filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  }, [filtered, page]);

  const openCreate = () => {
    setEditing(null);
    const defaultClassType: 'Group' | 'Personal' = 'Group';
    const firstBatch = batches.find((b) => b.mode === defaultClassType) ?? batches[0];
    reset({
      fullName: '',
      age: '',
      phone: '',
      email: '',
      emergencyContactName: '',
      emergencyContactPhone: '',
      classType: defaultClassType,
      batchId: firstBatch?.id ?? '',
      joinedDate: todayISO(),
      status: 'Active',
      admissionFeeAmount: '1000',
      admissionFeeStatus: 'Pending',
      admissionPaymentMethod: 'UPI',
      monthlyFeeAmount: '2500',
      feeDueDay: String(new Date().getDate()),
      targetWeightKg: '',
      wellnessGoal: '',
      healthNotes: '',
      portalPassword: '',
    });
    setShowPortalPassword(false);
    setModalOpen(true);
  };

  const openEdit = (student: Student) => {
    setEditing(student);
    const batch = batches.find((b) => b.id === student.batchId);
    const classType = getStudentClassType(student, batch?.mode);
    const fallbackEmergency = splitLegacyEmergencyContact(student.emergencyContact || '');
    reset({
      fullName: student.fullName,
      age: student.age ? String(student.age) : '',
      phone: student.phone,
      email: student.email,
      emergencyContactName: student.emergencyContactName ?? fallbackEmergency.name,
      emergencyContactPhone: student.emergencyContactPhone ?? fallbackEmergency.phone,
      classType,
      batchId: student.batchId,
      joinedDate: student.joinedDate || todayISO(),
      status: student.status,
      admissionFeeAmount: '0',
      admissionFeeStatus: 'Pending',
      admissionPaymentMethod: 'UPI',
      monthlyFeeAmount: String(student.monthlyFeeAmount),
      feeDueDay: String(student.feeDueDay),
      targetWeightKg: student.targetWeightKg ? String(student.targetWeightKg) : '',
      wellnessGoal: student.wellnessGoal,
      healthNotes: student.healthNotes,
      portalPassword: '',
    });
    setModalOpen(true);
  };

  const handleClassTypeChange = (nextType: 'Personal' | 'Group') => {
    setValue('classType', nextType, { shouldValidate: true });
    const firstMatching = batches.find((b) => b.mode === nextType);
    if (firstMatching) {
      setValue('batchId', firstMatching.id, { shouldValidate: true });
    }
  };

  const onSubmit = async (values: StudentFormValues) => {
    const parsedMonthlyFee = Number(values.monthlyFeeAmount);
    const parsedAdmissionFee =
      values.admissionFeeAmount && values.admissionFeeAmount.trim() !== ''
        ? Number(values.admissionFeeAmount)
        : 0;
    const parsedDueDay = Number(values.feeDueDay);
    const parsedAge = values.age && values.age.trim() !== '' ? Number(values.age) : undefined;
    const parsedTargetWeight =
      values.targetWeightKg && values.targetWeightKg.trim() !== ''
        ? Number(values.targetWeightKg)
        : undefined;

    if (Number.isNaN(parsedMonthlyFee) || parsedMonthlyFee < 0) {
      notify('Invalid monthly fee', 'Enter a valid non-negative monthly fee amount.', 'error');
      return;
    }
    if (Number.isNaN(parsedAdmissionFee) || parsedAdmissionFee < 0) {
      notify('Invalid admission fee', 'Enter a valid non-negative admission fee amount.', 'error');
      return;
    }
    if (!isValidFeeDueDay(parsedDueDay)) {
      notify('Invalid due day', 'Fee due day must be a whole number between 1 and 31.', 'error');
      return;
    }

    const combinedEmergency = `${values.emergencyContactName.trim()} · ${values.emergencyContactPhone.trim()}`;

    if (editing) {
      const dueDayChanged = editing.feeDueDay !== parsedDueDay;
      if (isLiveAuth) {
        setSubmitting(true);
        try {
          const profileRes = await studentsService.updateProfile(editing.id, {
            full_name: values.fullName.trim(),
            age: parsedAge ?? editing.age ?? 25,
            phone_number: values.phone.trim(),
            emergency_contact_name: values.emergencyContactName.trim(),
            emergency_contact_phone: values.emergencyContactPhone.trim(),
            class_type: values.classType === 'Personal' ? 'personal' : 'group',
            joined_date: values.joinedDate,
            fee_due_day: parsedDueDay,
          });
          if (profileRes.error) {
            notify('Update failed', profileRes.error, 'error');
            return;
          }
          if (values.batchId !== editing.batchId) {
            const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
              values.batchId ?? ''
            );
            const enrollRes = await enrollmentsService.replaceStudentBatch(
              editing.id,
              isUuid ? values.batchId : null
            );
            if (enrollRes.error) {
              notify('Batch update failed', enrollRes.error, 'error');
              return;
            }
          }
          const nextActive = values.status !== 'Inactive';
          if (nextActive !== (editing.status !== 'Inactive')) {
            const statusRes = await studentsService.setActiveStatus(editing.id, nextActive);
            if (statusRes.error) {
              notify('Status update failed', statusRes.error, 'error');
              return;
            }
          }
          await refreshData();
          if (viewing && viewing.id === editing.id) {
            setViewing((prev) =>
              prev
                ? {
                    ...prev,
                    fullName: values.fullName.trim(),
                    age: parsedAge,
                    phone: values.phone.trim(),
                    joinedDate: values.joinedDate,
                    classType: values.classType,
                    batchId: values.batchId,
                    status: values.status,
                    emergencyContact: combinedEmergency,
                    emergencyContactName: values.emergencyContactName.trim(),
                    emergencyContactPhone: values.emergencyContactPhone.trim(),
                    feeDueDay: parsedDueDay,
                  }
                : null
            );
          }
          notify(
            'Student updated',
            dueDayChanged
              ? `${values.fullName}'s new due day (${formatOrdinalDay(parsedDueDay)}) will apply to future fee records only.`
              : `${values.fullName}'s profile and batch assignment have been saved.`
          );
          setModalOpen(false);
        } finally {
          setSubmitting(false);
        }
        return;
      }

      updateStudent(editing.id, {
        fullName: values.fullName.trim(),
        age: parsedAge,
        email: values.email.trim().toLowerCase(),
        phone: values.phone.trim(),
        joinedDate: values.joinedDate,
        classType: values.classType,
        batchId: values.batchId,
        status: values.status,
        wellnessGoal: values.wellnessGoal.trim(),
        healthNotes: values.healthNotes?.trim() ?? '',
        emergencyContact: combinedEmergency,
        emergencyContactName: values.emergencyContactName.trim(),
        emergencyContactPhone: values.emergencyContactPhone.trim(),
        targetWeightKg: Number.isFinite(parsedTargetWeight) ? parsedTargetWeight : undefined,
        monthlyFeeAmount: parsedMonthlyFee,
        feeDueDay: parsedDueDay,
      });
      if (viewing && viewing.id === editing.id) {
        setViewing((prev) =>
          prev
            ? {
                ...prev,
                fullName: values.fullName.trim(),
                age: parsedAge,
                email: values.email.trim().toLowerCase(),
                phone: values.phone.trim(),
                joinedDate: values.joinedDate,
                classType: values.classType,
                batchId: values.batchId,
                status: values.status,
                wellnessGoal: values.wellnessGoal.trim(),
                healthNotes: values.healthNotes?.trim() ?? '',
                emergencyContact: combinedEmergency,
                emergencyContactName: values.emergencyContactName.trim(),
                emergencyContactPhone: values.emergencyContactPhone.trim(),
                targetWeightKg: Number.isFinite(parsedTargetWeight) ? parsedTargetWeight : undefined,
                monthlyFeeAmount: parsedMonthlyFee,
                feeDueDay: parsedDueDay,
              }
            : null
        );
      }
      notify(
        'Student updated',
        dueDayChanged
          ? `${values.fullName}'s new due day (${formatOrdinalDay(parsedDueDay)}) will apply to future fee records only.`
          : `${values.fullName}'s profile and batch assignment have been saved.`
      );
      setModalOpen(false);
      return;
    }

    if (!values.portalPassword || values.portalPassword.length < 8) {
      notify(
        'Password required',
        'Set a temporary portal password with at least 8 characters.',
        'error'
      );
      return;
    }

    setSubmitting(true);
    try {
      const assignedBatch = batches.find((b) => b.id === values.batchId);

      if (isLiveAuth) {
        const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
          values.batchId ?? ''
        );
        const serverRes = await studentsService.createViaAdminApi({
          email: values.email.trim().toLowerCase(),
          password: values.portalPassword,
          full_name: values.fullName.trim(),
          age: parsedAge ?? 25,
          phone_number: values.phone.trim(),
          emergency_contact_name: values.emergencyContactName.trim(),
          emergency_contact_phone: values.emergencyContactPhone.trim(),
          class_type: values.classType === 'Personal' ? 'personal' : 'group',
          joined_date: values.joinedDate,
          fee_due_day: parsedDueDay,
          batch_id: isUuid ? values.batchId : undefined,
          admission_fee_amount: parsedAdmissionFee > 0 ? parsedAdmissionFee : undefined,
          admission_fee_status: values.admissionFeeStatus === 'Paid' ? 'paid' : 'pending',
          admission_payment_mode:
            values.admissionFeeStatus === 'Paid' ? values.admissionPaymentMethod : undefined,
          monthly_fee_amount: parsedMonthlyFee > 0 ? parsedMonthlyFee : undefined,
        });
        if (serverRes.error || !serverRes.data) {
          notify('Onboarding failed', serverRes.error ?? 'Could not provision student account.', 'error');
          return;
        }
        await refreshData();
        const createdCount = serverRes.data.initial_fees_count ?? 0;
        const warnings = serverRes.data.warnings ?? [];
        setModalOpen(false);
        setCopiedHandoff(false);
        setHandoff({
          fullName: values.fullName.trim(),
          studentId: shortStudentId(serverRes.data.user_id),
          email: values.email.trim().toLowerCase(),
          tempPassword: values.portalPassword,
          classLabel: assignedBatch
            ? `${assignedBatch.name} (${assignedBatch.startTime}–${assignedBatch.endTime})`
            : values.classType,
          initialFeesCount: createdCount,
        });
        notify(
          warnings.length > 0 ? 'Student created with warning' : 'Student onboarded',
          warnings.length > 0
            ? warnings.join(' ')
            : `Account created with ${createdCount} initial fee record(s).`,
          warnings.length > 0 ? 'error' : 'success'
        );
        return;
      }

      const res = createStudent({
        fullName: values.fullName,
        age: parsedAge,
        email: values.email,
        phone: values.phone,
        joinedDate: values.joinedDate,
        classType: values.classType,
        batchId: values.batchId,
        status: values.status,
        wellnessGoal: values.wellnessGoal,
        healthNotes: values.healthNotes ?? '',
        emergencyContact: combinedEmergency,
        emergencyContactName: values.emergencyContactName,
        emergencyContactPhone: values.emergencyContactPhone,
        targetWeightKg: Number.isFinite(parsedTargetWeight) ? parsedTargetWeight : undefined,
        admissionFeeAmount: parsedAdmissionFee,
        admissionFeeStatus: values.admissionFeeStatus,
        admissionPaymentMethod: values.admissionPaymentMethod,
        monthlyFeeAmount: parsedMonthlyFee,
        feeDueDay: parsedDueDay,
        portalPassword: values.portalPassword,
      });

      if (!res.ok || !res.student) {
        notify('Could not create student', res.error ?? 'Please review the form details.', 'error');
        return;
      }

      setModalOpen(false);
      setCopiedHandoff(false);
      setHandoff({
        fullName: res.student.fullName,
        studentId: shortStudentId(res.student.id),
        email: res.student.email,
        tempPassword: values.portalPassword,
        classLabel: assignedBatch
          ? `${assignedBatch.name} (${assignedBatch.startTime}–${assignedBatch.endTime})`
          : values.classType,
        initialFeesCount: res.initialFeesCount ?? 0,
      });
      notify(
        'Student onboarded',
        `Account created with ${res.initialFeesCount ?? 0} initial fee record(s).`
      );
    } finally {
      setSubmitting(false);
    }
  };

  const confirmStatusToggle = async () => {
    if (!statusToggleTarget) return;
    const { student, nextActive } = statusToggleTarget;

    if (isLiveAuth) {
      const apiRes = await studentsService.setActiveStatus(student.id, nextActive);
      if (apiRes.error) {
        notify('Status update failed', apiRes.error, 'error');
        return;
      }
    }

    setStudentActiveStatus(student.id, nextActive);
    if (viewing && viewing.id === student.id) {
      setViewing((prev) => (prev ? { ...prev, status: nextActive ? 'Active' : 'Inactive' } : null));
    }
    notify(
      nextActive ? 'Student reactivated' : 'Student deactivated',
      nextActive
        ? `${student.fullName} can sign in to the Student Portal again.`
        : `${student.fullName} can no longer access the portal. Historical records remain preserved.`
    );
  };

  const copyInstructions = async () => {
    if (!handoff) return;
    const loginUrl = `${window.location.origin}/login`;
    const text = [
      `Babita Fitness — Student Portal Access`,
      `Name: ${handoff.fullName}`,
      `Student ID: ${handoff.studentId}`,
      `Class: ${handoff.classLabel}`,
      `Portal Login: ${loginUrl}`,
      `Email: ${handoff.email}`,
      `Temporary Password: ${handoff.tempPassword}`,
      ``,
      `Please sign in and keep your password private.`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedHandoff(true);
      notify('Copied', 'Login instructions copied to clipboard.');
    } catch {
      notify('Copy failed', 'Select and copy the login details manually.', 'error');
    }
  };

  const viewingDetails = useMemo(() => {
    if (!viewing) return null;
    const student = students.find((s) => s.id === viewing.id) ?? viewing;
    const batch = batches.find((b) => b.id === student.batchId);
    const studentAttendance = attendance
      .filter((a) => a.studentId === student.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const attendanceSummary = computeAttendanceSummary(studentAttendance);
    const presentCount = attendanceSummary.present;
    const attendanceRate = attendanceSummary.percentage;
    const studentFees = fees
      .filter((f) => f.studentId === student.id)
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    const studentWeights = weightLogs
      .filter((w) => w.studentId === student.id)
      .sort((a, b) => b.date.localeCompare(a.date));
    const latestWeight = studentWeights[0];
    const earliestWeight = studentWeights[studentWeights.length - 1];
    const weightDelta =
      latestWeight && earliestWeight && studentWeights.length > 1
        ? Number((latestWeight.weightKg - earliestWeight.weightKg).toFixed(1))
        : null;
    const fallbackEmergency = splitLegacyEmergencyContact(student.emergencyContact || '');

    return {
      student,
      batch,
      classType: getStudentClassType(student, batch?.mode),
      emergencyName: student.emergencyContactName ?? fallbackEmergency.name,
      emergencyPhone: student.emergencyContactPhone ?? fallbackEmergency.phone,
      attendance: studentAttendance,
      attendanceRate,
      presentCount,
      fees: studentFees,
      weights: studentWeights,
      weightDelta,
    };
  }, [viewing, students, batches, attendance, fees, weightLogs]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Student Management</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Enrolled Students
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Onboard students securely, review full coaching histories, and manage portal access.
          </p>
        </div>
        <Button leftIcon={<Plus className="h-4 w-4" />} onClick={openCreate}>
          Create Student Account
        </Button>
      </div>

      {/* Filters */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C8980]" />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search ID, name, phone, email..."
            className="w-full rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] py-2 pl-9 pr-3 text-sm text-[#1C261F] placeholder:text-[#8A948D] focus:border-[#1B3B2B] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 max-w-full">
            {(['All', 'Personal', 'Group'] as const).map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  setClassTypeFilter(type);
                  setPage(1);
                }}
                className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  classTypeFilter === type
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                {type === 'All' ? 'All Types' : type}
              </button>
            ))}
          </div>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 max-w-full">
            {(['All', 'Active', 'Paused', 'Inactive'] as const).map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setStatusFilter(status);
                  setPage(1);
                }}
                className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  statusFilter === status
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={
            students.length === 0
              ? 'No student information available yet.'
              : 'No matching students'
          }
          description={
            students.length === 0
              ? 'Create your first student account to manage enrollments, attendance, fees, and monthly progress.'
              : 'Adjust your search filter or onboard a new student account.'
          }
          actionLabel="Create Student Account"
          onAction={openCreate}
        />
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-4 py-3 font-medium">Student ID</th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('name')}
                      className="inline-flex items-center gap-1 hover:text-[#163324] cursor-pointer"
                    >
                      Name
                      <ArrowUpDown className="h-3 w-3 opacity-70" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">Phone</th>
                  <th className="px-4 py-3 font-medium">Class Type</th>
                  <th className="px-4 py-3 font-medium">Assigned Batch</th>
                  <th className="px-4 py-3 font-medium">
                    <button
                      type="button"
                      onClick={() => toggleSort('joinedDate')}
                      className="inline-flex items-center gap-1 hover:text-[#163324] cursor-pointer"
                    >
                      Joining Date
                      <ArrowUpDown className="h-3 w-3 opacity-70" />
                    </button>
                  </th>
                  <th className="px-4 py-3 font-medium">Account Status</th>
                  <th className="px-4 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {paginated.map((student) => {
                  const batch = batches.find((b) => b.id === student.batchId);
                  const classType = getStudentClassType(student, batch?.mode);
                  const isInactive = student.status === 'Inactive';
                  return (
                    <tr key={student.id} className="hover:bg-[#FAF8F3]/70">
                      <td className="px-4 py-3.5 font-mono text-xs text-[#5D6B61] whitespace-nowrap">
                        {shortStudentId(student.id)}
                      </td>
                      <td className="px-4 py-3.5">
                        <button
                          type="button"
                          onClick={() => setViewing(student)}
                          className="text-left group cursor-pointer"
                        >
                          <p className="font-medium text-[#163324] group-hover:underline underline-offset-4">
                            {student.fullName}
                          </p>
                          <p className="text-xs text-[#6B776E]">
                            {student.email}
                            {student.age ? ` · ${student.age} yrs` : ''}
                          </p>
                        </button>
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#3A473E] tabular-nums whitespace-nowrap">
                        {student.phone}
                      </td>
                      <td className="px-4 py-3.5 text-xs font-medium text-[#3A473E] whitespace-nowrap">
                        {classType}
                      </td>
                      <td className="px-4 py-3.5 text-[#3A473E]">
                        <p className="text-sm">{batch?.name ?? 'Unassigned'}</p>
                        {batch && (
                          <p className="text-xs text-[#6B776E] tabular-nums">
                            {batch.startTime}–{batch.endTime} · Due {formatOrdinalDay(student.feeDueDay)}
                          </p>
                        )}
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-[#5D6B61] tabular-nums whitespace-nowrap">
                        {formatDate(student.joinedDate)}
                      </td>
                      <td className="px-4 py-3.5 whitespace-nowrap">
                        <StatusText label={student.status} tone={studentStatusTone(student.status)} />
                      </td>
                      <td className="px-4 py-3.5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-0.5">
                          <button
                            type="button"
                            onClick={() => setViewing(student)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#4B584F] hover:bg-[#EFEAE0] hover:text-[#163324] cursor-pointer"
                            aria-label={`View profile for ${student.fullName}`}
                            title="View profile"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEdit(student)}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#4B584F] hover:bg-[#EFEAE0] hover:text-[#163324] cursor-pointer"
                            aria-label={`Edit ${student.fullName}`}
                            title="Edit student"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setStatusToggleTarget({ student, nextActive: isInactive })
                            }
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-sm cursor-pointer ${
                              isInactive
                                ? 'text-[#1F6A45] hover:bg-[#E7F0EA]'
                                : 'text-[#8F5B16] hover:bg-[#F7EFE1]'
                            }`}
                            aria-label={`${isInactive ? 'Reactivate' : 'Deactivate'} ${student.fullName}`}
                            title={isInactive ? 'Reactivate account' : 'Deactivate account'}
                          >
                            {isInactive ? (
                              <UserCheck className="h-3.5 w-3.5" />
                            ) : (
                              <UserX className="h-3.5 w-3.5" />
                            )}
                          </button>
                          {!isLiveAuth && (
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(student)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#8F2D27] hover:bg-[#F4E3E1] cursor-pointer"
                              aria-label={`Delete ${student.fullName}`}
                              title="Remove student"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={page}
            totalItems={filtered.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* Create / Edit Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? `Edit ${editing.fullName}` : 'Onboard New Student'}
        description={
          editing
            ? 'Update personal details, batch assignment, and billing schedule. Fee due day changes apply only to future records.'
            : 'Creates the student auth account, profile, batch assignment, and initial fee records securely.'
        }
        size="lg"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)} disabled={submitting}>
              Cancel
            </Button>
            <Button type="submit" form="student-form" disabled={submitting}>
              {submitting
                ? 'Creating Account...'
                : editing
                ? 'Save Changes'
                : 'Create Student Account'}
            </Button>
          </>
        }
      >
        <form id="student-form" onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <div className="space-y-3">
            <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
              Personal &amp; Contact Information
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  label="Full name"
                  required
                  error={errors.fullName?.message}
                  {...register('fullName')}
                />
              </div>
              <Input
                label="Age"
                type="number"
                min={5}
                max={120}
                error={errors.age?.message}
                {...register('age')}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Phone number"
                required
                error={errors.phone?.message}
                {...register('phone')}
              />
              <Input
                label="Email / login identifier"
                type="email"
                required
                error={errors.email?.message}
                {...register('email')}
              />
            </div>

            {!editing && (
              <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="student-portal-password"
                    className="block text-xs font-medium text-[#163324]"
                  >
                    Initial student portal password <span className="text-[#8F2D27]">*</span>
                  </label>
                  <button
                    type="button"
                    onClick={generateTempPassword}
                    className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1B3B2B] hover:underline cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Generate strong password
                  </button>
                </div>
                <div className="relative">
                  <input
                    id="student-portal-password"
                    type={showPortalPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    placeholder="Minimum 8 characters"
                    className={`w-full rounded-sm border bg-[#FDFCF9] px-3.5 py-2.5 pr-10 text-sm text-[#1C261F] placeholder:text-[#8A948D] transition-colors focus:outline-none ${
                      errors.portalPassword
                        ? 'border-[#B6534C] focus:border-[#8F2D27]'
                        : 'border-[#D8D0C0] focus:border-[#1B3B2B]'
                    }`}
                    {...register('portalPassword')}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPortalPassword((prev) => !prev)}
                    aria-label={showPortalPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 inline-flex h-7 w-7 items-center justify-center rounded-sm text-[#5D6B61] hover:bg-[#EFEAE0] hover:text-[#163324] cursor-pointer"
                  >
                    {showPortalPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
                {errors.portalPassword?.message ? (
                  <p className="text-xs text-[#8F2D27]">{errors.portalPassword.message}</p>
                ) : (
                  <p className="text-xs text-[#6B776E]">
                    Used so this student can sign in at the Login page. Minimum 8 characters — shown
                    once after creation so you can share it securely.
                  </p>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Emergency contact name"
                required
                error={errors.emergencyContactName?.message}
                {...register('emergencyContactName')}
              />
              <Input
                label="Emergency contact number"
                required
                error={errors.emergencyContactPhone?.message}
                {...register('emergencyContactPhone')}
              />
            </div>
          </div>

          <div className="border-t border-[#ECE6DA] pt-4 space-y-3">
            <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
              Class Assignment
            </p>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Select
                label="Class type"
                required
                value={selectedClassType}
                onChange={(e) => handleClassTypeChange(e.target.value as 'Personal' | 'Group')}
                options={[
                  { label: 'Group Yoga', value: 'Group' },
                  { label: 'Personal Yoga', value: 'Personal' },
                ]}
                error={errors.classType?.message}
              />
              <Select
                label="Assigned batch"
                required
                options={matchingBatches.map((b) => ({
                  label: `${b.name} (${b.startTime}–${b.endTime})`,
                  value: b.id,
                }))}
                error={errors.batchId?.message}
                {...register('batchId')}
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Input
                label="Joining date"
                type="date"
                required
                error={errors.joinedDate?.message}
                {...register('joinedDate')}
              />
              <Select
                label="Account status"
                required
                options={[
                  { label: 'Active', value: 'Active' },
                  { label: 'Paused', value: 'Paused' },
                  { label: 'Inactive', value: 'Inactive' },
                ]}
                error={errors.status?.message}
                {...register('status')}
              />
            </div>
          </div>

          <div className="border-t border-[#ECE6DA] pt-4 space-y-3">
            <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
              Billing &amp; Onboarding Fees
            </p>
            {!editing && (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                <Input
                  label={`Admission fee (${settings.currencySymbol})`}
                  type="number"
                  min={0}
                  helper="Leave 0 to skip initial admission record."
                  error={errors.admissionFeeAmount?.message}
                  {...register('admissionFeeAmount')}
                />
                <Select
                  label="Admission fee status"
                  options={[
                    { label: 'Pending', value: 'Pending' },
                    { label: 'Paid', value: 'Paid' },
                  ]}
                  {...register('admissionFeeStatus')}
                />
                {selectedAdmissionStatus === 'Paid' ? (
                  <Select
                    label="Payment mode"
                    options={[
                      { label: 'UPI', value: 'UPI' },
                      { label: 'Cash', value: 'Cash' },
                      { label: 'Bank Transfer', value: 'Bank Transfer' },
                    ]}
                    {...register('admissionPaymentMethod')}
                  />
                ) : (
                  <div className="flex items-end pb-2 text-xs text-[#6B776E]">
                    Due on joining date.
                  </div>
                )}
              </div>
            )}

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Input
                label={`Monthly fee (${settings.currencySymbol})`}
                type="number"
                min={0}
                required
                error={errors.monthlyFeeAmount?.message}
                {...register('monthlyFeeAmount')}
              />
              <Input
                label="Monthly fee due day (1–31)"
                type="number"
                min={1}
                max={31}
                step={1}
                required
                helper="Adjusts automatically for shorter months."
                error={errors.feeDueDay?.message}
                {...register('feeDueDay')}
              />
              <Input
                label="Target weight (kg, optional)"
                type="number"
                step="0.1"
                {...register('targetWeightKg')}
              />
            </div>
          </div>

          <div className="border-t border-[#ECE6DA] pt-4 space-y-3">
            <Textarea
              label="Wellness goal"
              rows={2}
              required
              error={errors.wellnessGoal?.message}
              {...register('wellnessGoal')}
            />
            <Textarea label="Health & alignment notes" rows={2} {...register('healthNotes')} />
          </div>
        </form>
      </Modal>

      {/* One-time Login Instructions Modal */}
      <Modal
        open={Boolean(handoff)}
        onClose={() => setHandoff(null)}
        title="Student Login Instructions"
        description="Share these access details securely with the student. This temporary password is shown only once."
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={copyInstructions} leftIcon={copiedHandoff ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}>
              {copiedHandoff ? 'Copied' : 'Copy Instructions'}
            </Button>
            <Button onClick={() => setHandoff(null)}>Done</Button>
          </>
        }
      >
        {handoff && (
          <div className="space-y-4">
            <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-2.5 text-sm">
              <div className="flex justify-between gap-4">
                <span className="text-[#5D6B61]">Student</span>
                <span className="font-medium text-[#163324]">{handoff.fullName}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#5D6B61]">Student ID</span>
                <span className="font-mono text-xs text-[#163324]">{handoff.studentId}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#5D6B61]">Assigned class</span>
                <span className="text-[#163324]">{handoff.classLabel}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#5D6B61]">Initial fee records</span>
                <span className="font-mono text-xs text-[#163324]">{handoff.initialFeesCount} created</span>
              </div>
              <div className="border-t border-[#E3DDD0] pt-2.5 flex justify-between gap-4">
                <span className="text-[#5D6B61]">Login URL</span>
                <span className="font-mono text-xs text-[#163324]">{window.location.origin}/login</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#5D6B61]">Email</span>
                <span className="font-mono text-xs text-[#163324]">{handoff.email}</span>
              </div>
              <div className="flex justify-between gap-4">
                <span className="text-[#5D6B61]">Temporary password</span>
                <span className="font-mono text-xs font-medium text-[#163324]">
                  {handoff.tempPassword}
                </span>
              </div>
            </div>
            <div className="flex items-start gap-2.5 text-xs text-[#4F5D53]">
              <ShieldCheck className="h-4 w-4 shrink-0 text-[#5F7A61] mt-0.5" />
              <p>
                Plaintext passwords are never saved in student profile or user tables. Advise the
                student to keep their credentials private or reset their password via email recovery.
              </p>
            </div>
          </div>
        )}
      </Modal>

      {/* Detailed Student Profile Modal */}
      <Modal
        open={Boolean(viewingDetails)}
        onClose={() => setViewing(null)}
        title={viewingDetails?.student.fullName ?? 'Student Profile'}
        description={
          viewingDetails
            ? `${shortStudentId(viewingDetails.student.id)} · Joined ${formatDate(viewingDetails.student.joinedDate)}`
            : ''
        }
        size="xl"
        footer={
          viewingDetails ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <Button
                variant="outline"
                onClick={() =>
                  setStatusToggleTarget({
                    student: viewingDetails.student,
                    nextActive: viewingDetails.student.status === 'Inactive',
                  })
                }
                leftIcon={
                  viewingDetails.student.status === 'Inactive' ? (
                    <UserCheck className="h-4 w-4" />
                  ) : (
                    <UserX className="h-4 w-4" />
                  )
                }
              >
                {viewingDetails.student.status === 'Inactive'
                  ? 'Reactivate Portal Access'
                  : 'Deactivate Account'}
              </Button>
              <div className="flex items-center gap-2">
                <Button
                  variant="outline"
                  onClick={() => {
                    const target = viewingDetails.student;
                    setViewing(null);
                    openEdit(target);
                  }}
                  leftIcon={<Pencil className="h-4 w-4" />}
                >
                  Edit Profile &amp; Batch
                </Button>
                <Button onClick={() => setViewing(null)}>Close</Button>
              </div>
            </div>
          ) : null
        }
      >
        {viewingDetails && (
          <div className="space-y-6">
            {/* Personal, Emergency & Class Info */}
            <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
              <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
                    Personal Details
                  </p>
                  <StatusText
                    label={viewingDetails.student.status}
                    tone={studentStatusTone(viewingDetails.student.status)}
                  />
                </div>
                <p className="text-sm text-[#1C261F]">
                  {viewingDetails.student.age ? `${viewingDetails.student.age} years` : 'Age not set'}
                </p>
                <p className="text-xs text-[#4F5D53] font-mono tabular-nums">
                  {viewingDetails.student.phone}
                </p>
                <p className="text-xs text-[#4F5D53] break-all">{viewingDetails.student.email}</p>
                {viewingDetails.student.wellnessGoal && (
                  <p className="pt-1 text-xs text-[#5D6B61]">
                    <span className="font-medium text-[#3A473E]">Goal:</span>{' '}
                    {viewingDetails.student.wellnessGoal}
                  </p>
                )}
                {viewingDetails.student.healthNotes && (
                  <p className="text-xs text-[#5D6B61]">
                    <span className="font-medium text-[#3A473E]">Notes:</span>{' '}
                    {viewingDetails.student.healthNotes}
                  </p>
                )}
              </div>

              <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
                  Emergency Contact
                </p>
                <p className="text-sm font-medium text-[#1C261F]">
                  {viewingDetails.emergencyName || 'Not recorded'}
                </p>
                <p className="font-mono text-xs text-[#4F5D53] tabular-nums">
                  {viewingDetails.emergencyPhone || 'No phone number listed'}
                </p>
              </div>

              <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-2">
                <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
                  Class &amp; Billing
                </p>
                <p className="text-sm font-medium text-[#163324]">
                  {viewingDetails.batch?.name ?? 'Unassigned'}
                </p>
                <p className="text-xs text-[#4F5D53]">
                  {viewingDetails.classType} Yoga
                  {viewingDetails.batch
                    ? ` · ${viewingDetails.batch.days.join(', ')}`
                    : ''}
                </p>
                {viewingDetails.batch && (
                  <p className="font-mono text-xs text-[#4F5D53] tabular-nums">
                    {viewingDetails.batch.startTime}–{viewingDetails.batch.endTime} ·{' '}
                    {viewingDetails.batch.location}
                  </p>
                )}
                <p className="pt-1 font-mono text-xs text-[#1C261F] tabular-nums">
                  {formatCurrency(viewingDetails.student.monthlyFeeAmount, settings.currencySymbol)}/mo ·
                  Due {formatOrdinalDay(viewingDetails.student.feeDueDay)}
                </p>
              </div>
            </div>

            {/* Attendance History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-medium text-[#163324]">Attendance History</h3>
                <span className="font-mono text-xs text-[#5D6B61] tabular-nums">
                  {viewingDetails.attendance.length > 0
                    ? `${viewingDetails.attendanceRate}% rate (${viewingDetails.presentCount}/${viewingDetails.attendance.length} present)`
                    : 'No sessions logged yet'}
                </span>
              </div>
              {viewingDetails.attendance.length === 0 ? (
                <p className="rounded-sm border border-[#ECE6DA] p-3 text-xs text-[#6B776E]">
                  No attendance records logged for this student.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-sm border border-[#EAE4D7]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F3] text-[#5D6B61]">
                      <tr>
                        <th className="px-3 py-2 font-medium">Date</th>
                        <th className="px-3 py-2 font-medium">Class</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {viewingDetails.attendance.slice(0, 6).map((rec) => {
                        const b = batches.find((item) => item.id === rec.batchId);
                        return (
                          <tr key={rec.id}>
                            <td className="px-3 py-2 font-mono tabular-nums text-[#3A473E]">
                              {formatDate(rec.date)}
                            </td>
                            <td className="px-3 py-2 text-[#3A473E]">{b?.name ?? 'Studio Class'}</td>
                            <td className="px-3 py-2">
                              <StatusText label={rec.status} tone={attendanceTone(rec.status)} />
                            </td>
                            <td className="px-3 py-2 text-[#6B776E]">{rec.note ?? '—'}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Fee History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-medium text-[#163324]">Fee History</h3>
                <span className="font-mono text-xs text-[#5D6B61] tabular-nums">
                  {viewingDetails.fees.length} record(s)
                </span>
              </div>
              {viewingDetails.fees.length === 0 ? (
                <p className="rounded-sm border border-[#ECE6DA] p-3 text-xs text-[#6B776E]">
                  No admission or monthly fee records exist yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-sm border border-[#EAE4D7]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F3] text-[#5D6B61]">
                      <tr>
                        <th className="px-3 py-2 font-medium">Period / Type</th>
                        <th className="px-3 py-2 font-medium">Due Date</th>
                        <th className="px-3 py-2 font-medium text-right">Amount</th>
                        <th className="px-3 py-2 font-medium">Status</th>
                        <th className="px-3 py-2 font-medium">Paid On</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {viewingDetails.fees.slice(0, 8).map((fee) => (
                        <tr key={fee.id}>
                          <td className="px-3 py-2 text-[#1C261F]">
                            {fee.billingPeriod}
                            {fee.feeCategory === 'admission' ? (
                              <span className="ml-1.5 text-[11px] text-[#5F7A61]">(Admission)</span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums text-[#3A473E]">
                            {formatDate(fee.dueDate)}
                            {fee.dueDateOverridden ? (
                              <span className="ml-1.5 text-[10px] font-sans text-[#8F5B16]">
                                Custom date
                              </span>
                            ) : null}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#1C261F]">
                            {formatCurrency(fee.amount, settings.currencySymbol)}
                          </td>
                          <td className="px-3 py-2">
                            <StatusText label={fee.status} tone={feeStatusTone(fee.status)} />
                          </td>
                          <td className="px-3 py-2 font-mono tabular-nums text-[#5D6B61]">
                            {fee.paidDate
                              ? `${formatDate(fee.paidDate)}${fee.paymentMethod ? ` · ${fee.paymentMethod}` : ''}`
                              : '—'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            {/* Monthly Weight History */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <h3 className="font-serif text-lg font-medium text-[#163324]">
                  Monthly Weight History
                </h3>
                <span className="font-mono text-xs text-[#5D6B61] tabular-nums">
                  {viewingDetails.student.targetWeightKg
                    ? `Target ${viewingDetails.student.targetWeightKg} kg`
                    : ''}
                  {viewingDetails.weightDelta !== null
                    ? `${viewingDetails.student.targetWeightKg ? ' · ' : ''}Change ${
                        viewingDetails.weightDelta > 0 ? '+' : ''
                      }${viewingDetails.weightDelta} kg`
                    : ''}
                </span>
              </div>
              {viewingDetails.weights.length === 0 ? (
                <p className="rounded-sm border border-[#ECE6DA] p-3 text-xs text-[#6B776E]">
                  No monthly weight readings recorded yet.
                </p>
              ) : (
                <div className="overflow-x-auto rounded-sm border border-[#EAE4D7]">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF8F3] text-[#5D6B61]">
                      <tr>
                        <th className="px-3 py-2 font-medium">Date</th>
                        <th className="px-3 py-2 font-medium text-right">Weight (kg)</th>
                        <th className="px-3 py-2 font-medium">Note</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFEAE0]">
                      {viewingDetails.weights.slice(0, 6).map((w) => (
                        <tr key={w.id}>
                          <td className="px-3 py-2 font-mono tabular-nums text-[#3A473E]">
                            {formatDate(w.date)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#1C261F]">
                            {w.weightKg.toFixed(1)}
                          </td>
                          <td className="px-3 py-2 text-[#6B776E]">{w.notes ?? '—'}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Deactivate / Reactivate Confirmation */}
      <ConfirmDialog
        open={Boolean(statusToggleTarget)}
        onClose={() => setStatusToggleTarget(null)}
        title={
          statusToggleTarget?.nextActive
            ? 'Reactivate student account'
            : 'Deactivate student account'
        }
        description={
          statusToggleTarget?.nextActive
            ? `Restore Student Portal access for ${statusToggleTarget.student.fullName}?`
            : `Revoke Student Portal access for ${statusToggleTarget?.student.fullName ?? ''}?`
        }
        detail={
          statusToggleTarget?.nextActive
            ? 'All previous attendance, fee, and weight history will remain available.'
            : 'The student will no longer be able to sign in. All historical attendance, fee, and weight records will be preserved untouched.'
        }
        confirmLabel={statusToggleTarget?.nextActive ? 'Reactivate Account' : 'Deactivate Account'}
        variant={statusToggleTarget?.nextActive ? 'primary' : 'danger'}
        onConfirm={() => {
          void confirmStatusToggle();
        }}
      />

      {/* Delete Confirmation */}
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Remove student profile"
        description={`This will permanently remove ${deleteTarget?.fullName ?? ''} along with linked attendance, fee, and weight records.`}
        detail="To block portal access while preserving historical records, cancel and use Deactivate Account instead."
        confirmLabel="Remove Permanently"
        onConfirm={() => {
          if (deleteTarget) {
            deleteStudent(deleteTarget.id);
            if (viewing?.id === deleteTarget.id) setViewing(null);
            notify('Student removed', `${deleteTarget.fullName} has been removed.`);
          }
        }}
      />
    </div>
  );
}
