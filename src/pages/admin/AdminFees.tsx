import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  CalendarClock,
  History,
  LayoutList,
  Plus,
  Search,
  Trash2,
  Users,
} from 'lucide-react';
import { useData } from '../../store/DataContext';
import type { FeeRecord, FeeStatus } from '../../types';
import { formatCurrency, formatDate, todayISO } from '../../lib/format';
import {
  calculateMonthlyDueDate,
  computeFeeStatus,
  computeFeeTotals,
  computeStudentBalances,
  formatMonthYearLabel,
  formatOrdinalDay,
  getCurrentMonthYear,
  getFeeCategory,
  isDueDateClampedForMonth,
  isValidISODate,
  isValidMonthYear,
} from '../../lib/fees';
import { feesService } from '../../lib/supabase/services';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Select } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState } from '../../components/ui/States';
import { StatusText, feeStatusTone } from '../../components/ui/StatusText';
import { useToast } from '../../components/ui/Toast';

type AdminFeeTab = 'ledger' | 'balances' | 'history';

const PAYMENT_MODES = ['UPI', 'Cash', 'Bank Transfer'] as const;
type StudioPaymentMode = (typeof PAYMENT_MODES)[number];

const MONTH_OPTIONS = [
  { label: 'All Months', value: 'All' },
  { label: 'January', value: '01' },
  { label: 'February', value: '02' },
  { label: 'March', value: '03' },
  { label: 'April', value: '04' },
  { label: 'May', value: '05' },
  { label: 'June', value: '06' },
  { label: 'July', value: '07' },
  { label: 'August', value: '08' },
  { label: 'September', value: '09' },
  { label: 'October', value: '10' },
  { label: 'November', value: '11' },
  { label: 'December', value: '12' },
];

export function AdminFees() {
  const {
    fees,
    students,
    settings,
    isLiveAuth,
    refreshData,
    createFeeRecord,
    overrideFeeDueDate,
    markFeePaid,
    deleteFeeRecord,
  } = useData();
  const { notify } = useToast();

  const [tab, setTab] = useState<AdminFeeTab>('ledger');

  // Ledger state
  const [filter, setFilter] = useState<'All' | FeeStatus>('All');
  const [categoryFilter, setCategoryFilter] = useState<'All' | 'admission' | 'monthly'>('All');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<'dueDate' | 'amount' | 'status'>('dueDate');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  // Collection month selector for KPI card
  const defaultCollectionMonth = useMemo(() => {
    const current = getCurrentMonthYear();
    const hasCurrentPaid = fees.some(
      (f) =>
        f.status === 'Paid' &&
        getFeeCategory(f) === 'monthly' &&
        (f.monthYear || f.dueDate.slice(0, 7)) === current
    );
    if (hasCurrentPaid) return current;
    const latestPaid = [...fees]
      .filter((f) => f.status === 'Paid' && getFeeCategory(f) === 'monthly')
      .sort((a, b) => (b.monthYear || b.dueDate).localeCompare(a.monthYear || a.dueDate))[0];
    return latestPaid ? latestPaid.monthYear || latestPaid.dueDate.slice(0, 7) : current;
  }, [fees]);
  const [collectionMonth, setCollectionMonth] = useState<string>(defaultCollectionMonth);

  // Payment History filters (8.5)
  const [historyStudentId, setHistoryStudentId] = useState('All');
  const [historyMonth, setHistoryMonth] = useState('All');
  const [historyYear, setHistoryYear] = useState('All');
  const [historyStatus, setHistoryStatus] = useState<'All' | FeeStatus>('All');
  const [historyMode, setHistoryMode] = useState<'All' | StudioPaymentMode>('All');
  const [historyPage, setHistoryPage] = useState(1);

  // Create form modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [feeCategory, setFeeCategory] = useState<'monthly' | 'admission'>('monthly');
  const [studentId, setStudentId] = useState('');
  const [monthYear, setMonthYear] = useState(getCurrentMonthYear());
  const [amount, setAmount] = useState('');
  const [useOverride, setUseOverride] = useState(false);
  const [overrideDate, setOverrideDate] = useState('');
  const [status, setStatus] = useState<'Pending' | 'Paid'>('Pending');
  const [paidDate, setPaidDate] = useState(todayISO());
  const [paymentMethod, setPaymentMethod] = useState<StudioPaymentMode>('UPI');
  const [notes, setNotes] = useState('');

  // Record Payment modal state (8.3)
  const [payTarget, setPayTarget] = useState<FeeRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState<StudioPaymentMode>('UPI');
  const [payDate, setPayDate] = useState(todayISO());
  const [payNote, setPayNote] = useState('');
  const [savingPay, setSavingPay] = useState(false);

  // Override existing record due date modal state
  const [dueEditTarget, setDueEditTarget] = useState<FeeRecord | null>(null);
  const [dueEditValue, setDueEditValue] = useState('');

  // Delete confirmation target
  const [deleteTarget, setDeleteTarget] = useState<FeeRecord | null>(null);

  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  const totals = useMemo(
    () => computeFeeTotals(fees, collectionMonth),
    [fees, collectionMonth]
  );

  const studentBalances = useMemo(
    () => computeStudentBalances(students.map((s) => s.id), fees),
    [students, fees]
  );

  const availableYears = useMemo(() => {
    const years = new Set<string>();
    for (const f of fees) {
      if (f.dueDate?.length >= 4) years.add(f.dueDate.slice(0, 4));
      if (f.paidDate && f.paidDate.length >= 4) years.add(f.paidDate.slice(0, 4));
      if (f.monthYear && f.monthYear.length >= 4) years.add(f.monthYear.slice(0, 4));
    }
    return Array.from(years).sort((a, b) => b.localeCompare(a));
  }, [fees]);

  const toggleSort = (field: 'dueDate' | 'amount' | 'status') => {
    if (sortBy === field) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortBy(field);
      setSortDir(field === 'dueDate' ? 'desc' : 'asc');
    }
    setPage(1);
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const base = fees.filter((f) => {
      if (filter !== 'All' && f.status !== filter) return false;
      if (categoryFilter !== 'All' && getFeeCategory(f) !== categoryFilter) return false;
      if (!q) return true;
      const name = studentMap.get(f.studentId)?.fullName.toLowerCase() ?? '';
      return name.includes(q) || f.billingPeriod.toLowerCase().includes(q);
    });
    const mult = sortDir === 'asc' ? 1 : -1;
    return [...base].sort((a, b) => {
      if (sortBy === 'amount') return (a.amount - b.amount) * mult;
      if (sortBy === 'status') return a.status.localeCompare(b.status) * mult;
      return a.dueDate.localeCompare(b.dueDate) * mult;
    });
  }, [fees, studentMap, filter, categoryFilter, search, sortBy, sortDir]);

  const paginated = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
    const safePage = Math.min(page, maxPage);
    return filtered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  }, [filtered, page]);

  // Payment History filtered list (8.5)
  const historyFiltered = useMemo(() => {
    return [...fees]
      .filter((f) => {
        if (historyStudentId !== 'All' && f.studentId !== historyStudentId) return false;
        if (historyStatus !== 'All' && f.status !== historyStatus) return false;
        if (historyMode !== 'All' && f.paymentMethod !== historyMode) return false;

        const refDate = f.paidDate || f.monthYear || f.dueDate;
        const yearPart = refDate.slice(0, 4);
        const monthPart = refDate.slice(5, 7);
        if (historyYear !== 'All' && yearPart !== historyYear) return false;
        if (historyMonth !== 'All' && monthPart !== historyMonth) return false;
        return true;
      })
      .sort((a, b) => {
        const aKey = a.paidDate || a.dueDate;
        const bKey = b.paidDate || b.dueDate;
        return bKey.localeCompare(aKey);
      });
  }, [fees, historyStudentId, historyStatus, historyMode, historyYear, historyMonth]);

  const historySummary = useMemo(
    () => computeFeeTotals(historyFiltered, collectionMonth),
    [historyFiltered, collectionMonth]
  );

  const historyPaginated = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(historyFiltered.length / PAGE_SIZE));
    const safePage = Math.min(historyPage, maxPage);
    return historyFiltered.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  }, [historyFiltered, historyPage]);

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === studentId) ?? null,
    [students, studentId]
  );

  const calculatedDueDate = useMemo(() => {
    if (!selectedStudent || !isValidMonthYear(monthYear)) return '';
    if (feeCategory === 'admission') return todayISO();
    return calculateMonthlyDueDate(monthYear, selectedStudent.feeDueDay);
  }, [selectedStudent, monthYear, feeCategory]);

  const isClamped = useMemo(() => {
    if (feeCategory === 'admission' || !selectedStudent || !isValidMonthYear(monthYear)) {
      return false;
    }
    return isDueDateClampedForMonth(monthYear, selectedStudent.feeDueDay);
  }, [feeCategory, selectedStudent, monthYear]);

  const effectiveCreateDueDate = useOverride ? overrideDate : calculatedDueDate;

  const predictedStatus = useMemo(() => {
    if (status === 'Paid') return 'Paid' as const;
    if (!isValidISODate(effectiveCreateDueDate)) return 'Pending' as const;
    return computeFeeStatus({ status: 'Pending', dueDate: effectiveCreateDueDate });
  }, [status, effectiveCreateDueDate]);

  const openCreate = (presetStudentId?: string, presetCategory: 'monthly' | 'admission' = 'monthly') => {
    const targetStudent =
      (presetStudentId ? students.find((s) => s.id === presetStudentId) : undefined) ?? students[0];
    const defaultMonth = getCurrentMonthYear();
    setFeeCategory(presetCategory);
    setStudentId(targetStudent?.id ?? '');
    setMonthYear(defaultMonth);
    setAmount(
      presetCategory === 'admission'
        ? '1000'
        : String(targetStudent?.monthlyFeeAmount ?? 2500)
    );
    setUseOverride(false);
    setOverrideDate(
      targetStudent
        ? presetCategory === 'admission'
          ? todayISO()
          : calculateMonthlyDueDate(defaultMonth, targetStudent.feeDueDay)
        : ''
    );
    setStatus('Pending');
    setPaidDate(todayISO());
    setPaymentMethod('UPI');
    setNotes('');
    setCreateOpen(true);
  };

  const openPayModal = (fee: FeeRecord) => {
    setPayTarget(fee);
    setPayAmount(String(fee.amount));
    setPayMethod(
      fee.paymentMethod === 'Cash' || fee.paymentMethod === 'Bank Transfer'
        ? fee.paymentMethod
        : 'UPI'
    );
    setPayDate(todayISO());
    setPayNote('');
  };

  const handleStudentChange = (nextId: string) => {
    setStudentId(nextId);
    const stu = students.find((s) => s.id === nextId);
    if (stu && feeCategory === 'monthly') {
      setAmount(String(stu.monthlyFeeAmount));
      if (!useOverride && isValidMonthYear(monthYear)) {
        setOverrideDate(calculateMonthlyDueDate(monthYear, stu.feeDueDay));
      }
    }
  };

  const handleCategoryChange = (nextCat: 'monthly' | 'admission') => {
    setFeeCategory(nextCat);
    setUseOverride(false);
    if (nextCat === 'admission') {
      setAmount('1000');
      setOverrideDate(todayISO());
    } else if (selectedStudent) {
      setAmount(String(selectedStudent.monthlyFeeAmount));
      setOverrideDate(calculateMonthlyDueDate(monthYear, selectedStudent.feeDueDay));
    }
  };

  const handleMonthChange = (nextMonth: string) => {
    setMonthYear(nextMonth);
    if (!useOverride && selectedStudent && isValidMonthYear(nextMonth)) {
      setOverrideDate(calculateMonthlyDueDate(nextMonth, selectedStudent.feeDueDay));
    }
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudent) {
      notify('Select a student', 'Choose a student before creating a fee record.', 'error');
      return;
    }
    if (feeCategory === 'monthly' && !isValidMonthYear(monthYear)) {
      notify('Invalid billing month', 'Please choose a valid month and year.', 'error');
      return;
    }
    const numericAmount = Number(amount);
    if (Number.isNaN(numericAmount) || numericAmount <= 0) {
      notify('Invalid amount', 'Please enter a positive fee amount.', 'error');
      return;
    }
    if (useOverride && !isValidISODate(overrideDate)) {
      notify('Invalid due date', 'Please enter a valid calendar date for the override.', 'error');
      return;
    }
    if (status === 'Paid' && !isValidISODate(paidDate)) {
      notify('Invalid payment date', 'Please enter a valid calendar payment date.', 'error');
      return;
    }

    const targetMonthYear = feeCategory === 'admission' ? todayISO().slice(0, 7) : monthYear;
    const dueDateOverride =
      feeCategory === 'admission' ? todayISO() : useOverride ? overrideDate : undefined;

    if (isLiveAuth) {
      const apiRes = await feesService.create({
        student_id: selectedStudent.id,
        fee_category: feeCategory,
        month_year: targetMonthYear,
        amount: numericAmount,
        due_date: dueDateOverride,
        due_date_overridden: feeCategory === 'monthly' && Boolean(useOverride),
        status: status === 'Paid' ? 'paid' : 'pending',
        paid_on: status === 'Paid' ? paidDate : null,
        payment_mode: status === 'Paid' ? paymentMethod : null,
      });
      if (apiRes.error || !apiRes.data) {
        notify('Could not create fee record', apiRes.error ?? 'Save failed.', 'error');
        return;
      }
      await refreshData();
      notify(
        'Fee record added',
        feeCategory === 'admission'
          ? `Admission fee created for ${selectedStudent.fullName}.`
          : `${formatMonthYearLabel(monthYear)} due ${formatDate(apiRes.data.due_date)} created for ${selectedStudent.fullName}.`
      );
      setCreateOpen(false);
      return;
    }

    const res = createFeeRecord({
      studentId: selectedStudent.id,
      feeCategory,
      monthYear: targetMonthYear,
      billingPeriod:
        feeCategory === 'admission' ? 'Admission Fee' : formatMonthYearLabel(monthYear),
      amount: numericAmount,
      dueDateOverride,
      status,
      paidDate: status === 'Paid' ? paidDate : undefined,
      paymentMethod: status === 'Paid' ? paymentMethod : undefined,
      notes: notes.trim() || undefined,
    });

    if (!res.ok) {
      notify('Could not create fee record', res.error, 'error');
      return;
    }

    notify(
      'Fee record added',
      feeCategory === 'admission'
        ? `Admission fee created for ${selectedStudent.fullName}.`
        : `${formatMonthYearLabel(monthYear)} due ${formatDate(res.fee!.dueDate)} created for ${selectedStudent.fullName}.`
    );
    setCreateOpen(false);
  };

  const handleConfirmPaid = async () => {
    if (!payTarget) return;
    const numericReceived = Number(payAmount);
    if (Number.isNaN(numericReceived) || numericReceived <= 0) {
      notify('Invalid amount', 'Enter the positive amount received.', 'error');
      return;
    }
    if (!isValidISODate(payDate)) {
      notify('Invalid payment date', 'Enter a valid calendar date.', 'error');
      return;
    }

    setSavingPay(true);
    try {
      if (isLiveAuth) {
        const res = await feesService.markPaid(payTarget.id, payDate, payMethod);
        if (res.error) {
          notify('Payment update failed', res.error, 'error');
          return;
        }
        await refreshData();
      } else {
        markFeePaid(payTarget.id, {
          amountReceived: numericReceived,
          paymentMethod: payMethod,
          paidDate: payDate,
          notes: payNote.trim() || undefined,
        });
      }

      notify(
        'Payment verified & saved',
        `${payTarget.billingPeriod} marked Paid (${formatCurrency(numericReceived, settings.currencySymbol)} via ${payMethod}).`
      );
      setPayTarget(null);
    } finally {
      setSavingPay(false);
    }
  };

  const handleSaveDueDateOverride = async () => {
    if (!dueEditTarget) return;
    if (dueEditTarget.status === 'Paid') {
      notify('Locked record', 'Settled payment records cannot be modified.', 'error');
      return;
    }
    if (!isValidISODate(dueEditValue)) {
      notify('Invalid date', 'Please enter a valid calendar due date.', 'error');
      return;
    }
    if (isLiveAuth) {
      const apiRes = await feesService.overrideDueDate(dueEditTarget.id, dueEditValue);
      if (apiRes.error) {
        notify('Could not update due date', apiRes.error, 'error');
        return;
      }
      await refreshData();
    } else {
      const res = overrideFeeDueDate(dueEditTarget.id, dueEditValue);
      if (!res.ok) {
        notify('Could not update due date', res.error, 'error');
        return;
      }
    }
    notify(
      'Due date updated',
      `${dueEditTarget.billingPeriod} due date set to ${formatDate(dueEditValue)}.`
    );
    setDueEditTarget(null);
  };

  const clearHistoryFilters = () => {
    setHistoryStudentId('All');
    setHistoryMonth('All');
    setHistoryYear('All');
    setHistoryStatus('All');
    setHistoryMode('All');
    setHistoryPage(1);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">
            Fee &amp; Payment Management
          </p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">Tuition Ledger</h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Track one-time admission fees and monthly coaching fees with per-student due dates and
            manually verified payments.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => openCreate(undefined, 'admission')}>
            Add Admission Fee
          </Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openCreate(undefined, 'monthly')}>
            Add Monthly Fee
          </Button>
        </div>
      </div>

      {/* 8.4 Fee Dashboard KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Total Fee Collection</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#1F5135] tabular-nums">
            {formatCurrency(totals.totalCollected, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">Paid admission + monthly fees only</p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Total Pending Fees</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#8C5B18] tabular-nums">
            {formatCurrency(totals.totalPending, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">Excluded from collected revenue</p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Total Overdue Fees</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#8F2D27] tabular-nums">
            {formatCurrency(totals.totalOverdue, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">Calculated from each stored due date</p>
        </Card>

        <Card padding="md">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-[#5D6B61]">Monthly Collections</p>
            <input
              type="month"
              value={collectionMonth}
              onChange={(e) => {
                if (e.target.value) setCollectionMonth(e.target.value);
              }}
              aria-label="Filter monthly collection month"
              className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] px-1.5 py-0.5 font-mono text-[11px] text-[#3A473E] focus:border-[#1B3B2B] focus:outline-none"
            />
          </div>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {formatCurrency(totals.monthlyCollections, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">
            {formatMonthYearLabel(collectionMonth)}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Admission Fee Collection</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {formatCurrency(totals.admissionCollection, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">One-time onboarding fees received</p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Outstanding Balances</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {formatCurrency(totals.outstandingTotal, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">
            Across {totals.studentsWithBalance} student{totals.studentsWithBalance === 1 ? '' : 's'}
          </p>
        </Card>
      </div>

      {/* View Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit max-w-full">
        {(
          [
            { id: 'ledger', label: 'Fee Ledger', icon: LayoutList },
            { id: 'balances', label: 'Student Balances', icon: Users },
            { id: 'history', label: 'Payment History', icon: History },
          ] as const
        ).map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                  : 'text-[#526056] hover:text-[#163324]'
              }`}
            >
              <Icon className="h-3.5 w-3.5" />
              {item.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: FEE LEDGER */}
      {tab === 'ledger' && (
        <div className="space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <div className="relative w-full lg:max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C8980]" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search student or billing period..."
                className="w-full rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] py-2 pl-9 pr-3 text-sm text-[#1C261F] placeholder:text-[#8A948D] focus:border-[#1B3B2B] focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1">
                {(['All', 'monthly', 'admission'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => {
                      setCategoryFilter(cat);
                      setPage(1);
                    }}
                    className={`rounded-sm px-2.5 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      categoryFilter === cat
                        ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                        : 'text-[#526056] hover:text-[#163324]'
                    }`}
                  >
                    {cat === 'All' ? 'All Types' : cat === 'admission' ? 'Admission' : 'Monthly'}
                  </button>
                ))}
              </div>

              <div className="inline-flex items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1">
                {(['All', 'Paid', 'Pending', 'Overdue'] as const).map((item) => (
                  <button
                    key={item}
                    type="button"
                    onClick={() => {
                      setFilter(item);
                      setPage(1);
                    }}
                    className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                      filter === item
                        ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                        : 'text-[#526056] hover:text-[#163324]'
                    }`}
                  >
                    {item}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {filtered.length === 0 ? (
            <EmptyState
              title={fees.length === 0 ? 'No payment records available.' : 'No matching fee records'}
              description={
                fees.length === 0
                  ? 'Admission and monthly fee records will appear here once created.'
                  : 'Try another search query or filter, or add a new fee record.'
              }
              actionLabel="Add Monthly Fee"
              onAction={() => openCreate(undefined, 'monthly')}
            />
          ) : (
            <Card padding="none">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Type / Period</th>
                      <th className="px-5 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('dueDate')}
                          className="inline-flex items-center gap-1 hover:text-[#163324] cursor-pointer"
                        >
                          Due Date
                          <ArrowUpDown className="h-3 w-3 opacity-70" />
                        </button>
                      </th>
                      <th className="px-5 py-3 font-medium text-right">
                        <button
                          type="button"
                          onClick={() => toggleSort('amount')}
                          className="inline-flex items-center gap-1 hover:text-[#163324] cursor-pointer ml-auto"
                        >
                          Amount
                          <ArrowUpDown className="h-3 w-3 opacity-70" />
                        </button>
                      </th>
                      <th className="px-5 py-3 font-medium">
                        <button
                          type="button"
                          onClick={() => toggleSort('status')}
                          className="inline-flex items-center gap-1 hover:text-[#163324] cursor-pointer"
                        >
                          Status
                          <ArrowUpDown className="h-3 w-3 opacity-70" />
                        </button>
                      </th>
                      <th className="px-5 py-3 font-medium text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {paginated.map((fee) => {
                      const student = studentMap.get(fee.studentId);
                      const isAdmission = getFeeCategory(fee) === 'admission';
                      return (
                        <tr key={fee.id} className="hover:bg-[#FAF8F3]/70">
                          <td className="px-5 py-3.5">
                            <p className="font-medium text-[#1C261F]">
                              {student?.fullName ?? 'Student'}
                            </p>
                            {student && (
                              <p className="text-[11px] text-[#6B776E] tabular-nums">
                                Monthly due day: {formatOrdinalDay(student.feeDueDay)}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-[#3A473E]">
                            <p>{fee.billingPeriod}</p>
                            <p className="text-[11px] text-[#5F7A61]">
                              {isAdmission ? 'One-time admission' : 'Monthly coaching'}
                            </p>
                          </td>
                          <td className="px-5 py-3.5 whitespace-nowrap">
                            <p className="font-mono text-xs text-[#1C261F] tabular-nums">
                              {formatDate(fee.dueDate)}
                            </p>
                            {fee.dueDateOverridden && !isAdmission && (
                              <p className="text-[11px] text-[#8C5B18]">Custom date</p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right font-mono text-xs text-[#1C261F] tabular-nums whitespace-nowrap">
                            {formatCurrency(fee.amount, settings.currencySymbol)}
                          </td>
                          <td className="px-5 py-3.5">
                            <StatusText label={fee.status} tone={feeStatusTone(fee.status)} />
                            {fee.paidDate && (
                              <p className="text-[11px] text-[#6B776E] tabular-nums">
                                {fee.paymentMethod} · {formatDate(fee.paidDate)}
                              </p>
                            )}
                          </td>
                          <td className="px-5 py-3.5 text-right">
                            <div className="inline-flex items-center gap-2">
                              {fee.status !== 'Paid' && (
                                <>
                                  {!isAdmission && (
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setDueEditTarget(fee);
                                        setDueEditValue(fee.dueDate);
                                      }}
                                      className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#4B584F] hover:bg-[#EFEAE0] hover:text-[#163324] cursor-pointer"
                                      aria-label={`Override due date for ${fee.billingPeriod}`}
                                      title="Override due date"
                                    >
                                      <CalendarClock className="h-3.5 w-3.5" />
                                    </button>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => openPayModal(fee)}
                                    className="text-xs font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419] whitespace-nowrap cursor-pointer"
                                  >
                                    Record Payment
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setDeleteTarget(fee)}
                                    className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#8F2D27] hover:bg-[#F4E3E1] cursor-pointer"
                                    aria-label="Delete unpaid fee record"
                                    title="Delete unpaid record"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              {fee.status === 'Paid' && (
                                <span className="text-xs text-[#6B776E]">Settled</span>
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
        </div>
      )}

      {/* TAB 2: STUDENT-WISE BALANCES */}
      {tab === 'balances' && (
        studentBalances.length === 0 ? (
          <EmptyState
            title="No student information available yet."
            description="Student balances will appear once student profiles are added."
          />
        ) : (
        <Card padding="none">
          <div className="border-b border-[#EAE4D7] px-6 py-4">
            <h2 className="font-serif text-xl font-medium text-[#163324]">
              Student-wise Outstanding Balances
            </h2>
            <p className="text-xs text-[#5D6B61]">
              Sorted by highest outstanding balance. Pending and overdue amounts are excluded from
              collections until verified as paid.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-5 py-3 font-medium">Student</th>
                  <th className="px-5 py-3 font-medium">Admission Fee</th>
                  <th className="px-5 py-3 font-medium text-right">Total Paid</th>
                  <th className="px-5 py-3 font-medium text-right">Pending</th>
                  <th className="px-5 py-3 font-medium text-right">Overdue</th>
                  <th className="px-5 py-3 font-medium text-right">Outstanding</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {studentBalances.map((row) => {
                  const student = studentMap.get(row.studentId);
                  if (!student) return null;
                  const firstUnpaid = fees
                    .filter((f) => f.studentId === student.id && f.status !== 'Paid')
                    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))[0];
                  return (
                    <tr key={row.studentId} className="hover:bg-[#FAF8F3]/70">
                      <td className="px-5 py-3.5">
                        <p className="font-medium text-[#163324]">{student.fullName}</p>
                        <p className="text-[11px] text-[#6B776E]">
                          Due {formatOrdinalDay(student.feeDueDay)} monthly · {student.status}
                        </p>
                      </td>
                      <td className="px-5 py-3.5">
                        {row.admissionStatus === 'Not Billed' ? (
                          <span className="text-xs text-[#7C8980]">Not billed</span>
                        ) : (
                          <div>
                            <StatusText
                              label={row.admissionStatus}
                              tone={feeStatusTone(row.admissionStatus)}
                            />
                            <p className="font-mono text-[11px] text-[#6B776E] tabular-nums">
                              {formatCurrency(row.admissionAmount, settings.currencySymbol)}
                            </p>
                          </div>
                        )}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#1F5135] tabular-nums">
                        {formatCurrency(row.totalPaid, settings.currencySymbol)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#8C5B18] tabular-nums">
                        {formatCurrency(row.pendingAmount, settings.currencySymbol)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs text-[#8F2D27] tabular-nums">
                        {formatCurrency(row.overdueAmount, settings.currencySymbol)}
                      </td>
                      <td className="px-5 py-3.5 text-right font-mono text-xs font-medium text-[#163324] tabular-nums">
                        {formatCurrency(row.outstandingBalance, settings.currencySymbol)}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap">
                        {firstUnpaid ? (
                          <button
                            type="button"
                            onClick={() => openPayModal(firstUnpaid)}
                            className="text-xs font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419] cursor-pointer"
                          >
                            Record Payment
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => openCreate(student.id, 'monthly')}
                            className="text-xs font-medium text-[#526056] hover:text-[#163324] underline underline-offset-4 cursor-pointer"
                          >
                            Add Fee
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
        )
      )}

      {/* TAB 3: DETAILED PAYMENT HISTORY (8.5) */}
      {tab === 'history' && (
        <div className="space-y-4">
          <Card padding="md">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <Select
                label="Student"
                value={historyStudentId}
                onChange={(e) => {
                  setHistoryStudentId(e.target.value);
                  setHistoryPage(1);
                }}
                options={[
                  { label: 'All Students', value: 'All' },
                  ...students.map((s) => ({ label: s.fullName, value: s.id })),
                ]}
              />
              <Select
                label="Month"
                value={historyMonth}
                onChange={(e) => {
                  setHistoryMonth(e.target.value);
                  setHistoryPage(1);
                }}
                options={MONTH_OPTIONS}
              />
              <Select
                label="Year"
                value={historyYear}
                onChange={(e) => {
                  setHistoryYear(e.target.value);
                  setHistoryPage(1);
                }}
                options={[
                  { label: 'All Years', value: 'All' },
                  ...availableYears.map((y) => ({ label: y, value: y })),
                ]}
              />
              <Select
                label="Payment Status"
                value={historyStatus}
                onChange={(e) => {
                  setHistoryStatus(e.target.value as 'All' | FeeStatus);
                  setHistoryPage(1);
                }}
                options={[
                  { label: 'All Statuses', value: 'All' },
                  { label: 'Paid', value: 'Paid' },
                  { label: 'Pending', value: 'Pending' },
                  { label: 'Overdue', value: 'Overdue' },
                ]}
              />
              <Select
                label="Payment Mode"
                value={historyMode}
                onChange={(e) => {
                  setHistoryMode(e.target.value as 'All' | StudioPaymentMode);
                  setHistoryPage(1);
                }}
                options={[
                  { label: 'All Modes', value: 'All' },
                  ...PAYMENT_MODES.map((m) => ({ label: m, value: m })),
                ]}
              />
            </div>

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE6DA] pt-3 text-xs text-[#5D6B61]">
              <div className="flex flex-wrap items-center gap-x-5 gap-y-1 tabular-nums">
                <span>{historyFiltered.length} record(s)</span>
                <span>
                  Collected:{' '}
                  <strong className="text-[#1F5135]">
                    {formatCurrency(historySummary.totalCollected, settings.currencySymbol)}
                  </strong>
                </span>
                <span>
                  Pending:{' '}
                  <strong className="text-[#8C5B18]">
                    {formatCurrency(historySummary.totalPending, settings.currencySymbol)}
                  </strong>
                </span>
                <span>
                  Overdue:{' '}
                  <strong className="text-[#8F2D27]">
                    {formatCurrency(historySummary.totalOverdue, settings.currencySymbol)}
                  </strong>
                </span>
              </div>
              <button
                type="button"
                onClick={clearHistoryFilters}
                className="text-xs font-medium text-[#163324] underline underline-offset-4 cursor-pointer"
              >
                Reset filters
              </button>
            </div>
          </Card>

          {historyFiltered.length === 0 ? (
            <EmptyState
              title={
                fees.length === 0
                  ? 'No payment records available.'
                  : 'No payment history matches these filters'
              }
              description={
                fees.length === 0
                  ? 'Verified payments and invoices will appear here once recorded.'
                  : 'Reset or broaden your filters to inspect other fee transactions.'
              }
              actionLabel={fees.length === 0 ? undefined : 'Reset Filters'}
              onAction={fees.length === 0 ? undefined : clearHistoryFilters}
            />
          ) : (
            <Card padding="none">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                    <tr>
                      <th className="px-5 py-3 font-medium">Student</th>
                      <th className="px-5 py-3 font-medium">Type / Period</th>
                      <th className="px-5 py-3 font-medium">Payment Date</th>
                      <th className="px-5 py-3 font-medium">Payment Mode</th>
                      <th className="px-5 py-3 font-medium text-right">Amount</th>
                      <th className="px-5 py-3 font-medium">Status</th>
                      <th className="px-5 py-3 font-medium">Notes</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#EFEAE0]">
                    {historyPaginated.map((fee) => {
                      const student = studentMap.get(fee.studentId);
                      const isAdmission = getFeeCategory(fee) === 'admission';
                      return (
                        <tr key={fee.id} className="hover:bg-[#FAF8F3]/70">
                          <td className="px-5 py-3 font-medium text-[#163324]">
                            {student?.fullName ?? 'Student'}
                          </td>
                          <td className="px-5 py-3 text-[#3A473E]">
                            {fee.billingPeriod}
                            <span className="ml-1.5 text-[11px] text-[#5F7A61]">
                              ({isAdmission ? 'Admission' : 'Monthly'})
                            </span>
                          </td>
                          <td className="px-5 py-3 font-mono text-xs text-[#5D6B61] tabular-nums">
                            {fee.paidDate ? formatDate(fee.paidDate) : '—'}
                          </td>
                          <td className="px-5 py-3 text-xs text-[#4F5D53]">
                            {fee.paymentMethod ?? '—'}
                          </td>
                          <td className="px-5 py-3 text-right font-mono text-xs text-[#1C261F] tabular-nums">
                            {formatCurrency(fee.amount, settings.currencySymbol)}
                          </td>
                          <td className="px-5 py-3">
                            <StatusText label={fee.status} tone={feeStatusTone(fee.status)} />
                          </td>
                          <td className="px-5 py-3 text-xs text-[#6B776E]">
                            {fee.notes ?? '—'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <Pagination
                currentPage={historyPage}
                totalItems={historyFiltered.length}
                pageSize={PAGE_SIZE}
                onPageChange={setHistoryPage}
              />
            </Card>
          )}
        </div>
      )}

      {/* Add Fee Modal (Admission or Monthly) */}
      <Modal
        open={createOpen}
        onClose={() => setCreateOpen(false)}
        title={feeCategory === 'admission' ? 'Add Admission Fee' : 'Add Monthly Fee Record'}
        description={
          feeCategory === 'admission'
            ? 'Record a one-time admission fee for a student.'
            : "Automatically calculates the payment deadline from the selected student's monthly fee due day."
        }
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="fee-form">
              Save Record
            </Button>
          </>
        }
      >
        <form id="fee-form" onSubmit={handleCreateSubmit} className="space-y-4">
          <Select
            label="Fee type"
            required
            value={feeCategory}
            onChange={(e) => handleCategoryChange(e.target.value as 'monthly' | 'admission')}
            options={[
              { label: 'Monthly Coaching Fee', value: 'monthly' },
              { label: 'One-Time Admission Fee', value: 'admission' },
            ]}
          />

          <Select
            label="Student"
            required
            value={studentId}
            onChange={(e) => handleStudentChange(e.target.value)}
            options={students.map((s) => ({
              label:
                feeCategory === 'monthly'
                  ? `${s.fullName} (Due ${formatOrdinalDay(s.feeDueDay)})`
                  : s.fullName,
              value: s.id,
            }))}
          />

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {feeCategory === 'monthly' ? (
              <Input
                label="Month & year"
                type="month"
                required
                value={monthYear}
                onChange={(e) => handleMonthChange(e.target.value)}
              />
            ) : (
              <div className="flex items-end pb-2 text-xs text-[#6B776E]">
                One-time onboarding fee (no recurring cycle).
              </div>
            )}
            <Input
              label={`Amount (${settings.currencySymbol})`}
              type="number"
              min={1}
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
            />
          </div>

          {feeCategory === 'monthly' && (
            <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <p className="text-xs text-[#5D6B61]">Calculated Due Date</p>
                  <p className="mt-0.5 font-mono text-sm font-medium text-[#163324] tabular-nums">
                    {calculatedDueDate ? formatDate(calculatedDueDate) : '—'}
                  </p>
                  {selectedStudent && isClamped && calculatedDueDate && (
                    <p className="mt-1 text-xs text-[#8C5B18]">
                      Adjusted from the {formatOrdinalDay(selectedStudent.feeDueDay)} for this
                      shorter month.
                    </p>
                  )}
                </div>
                <div className="text-right">
                  <p className="text-xs text-[#5D6B61]">Auto Status</p>
                  <StatusText label={predictedStatus} tone={feeStatusTone(predictedStatus)} />
                </div>
              </div>

              <label className="flex items-center gap-2 text-xs text-[#3A473E] cursor-pointer pt-2 border-t border-[#EAE4D7]">
                <input
                  type="checkbox"
                  checked={useOverride}
                  onChange={(e) => {
                    const checked = e.target.checked;
                    setUseOverride(checked);
                    if (checked && !overrideDate && calculatedDueDate) {
                      setOverrideDate(calculatedDueDate);
                    }
                  }}
                  className="h-4 w-4 rounded-sm border-[#C9C1B0] accent-[#1B3B2B]"
                />
                Override due date for this month only
              </label>

              {useOverride && (
                <Input
                  label="Custom due date"
                  type="date"
                  required
                  value={overrideDate}
                  onChange={(e) => setOverrideDate(e.target.value)}
                  helper="Does not change the student's recurring monthly due day."
                />
              )}
            </div>
          )}

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Payment status"
              required
              value={status}
              onChange={(e) => setStatus(e.target.value as 'Pending' | 'Paid')}
              options={[
                { label: 'Pending', value: 'Pending' },
                { label: 'Paid', value: 'Paid' },
              ]}
            />
            {status === 'Paid' && (
              <Select
                label="Payment mode"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value as StudioPaymentMode)}
                options={PAYMENT_MODES.map((m) => ({ label: m, value: m }))}
              />
            )}
          </div>

          {status === 'Paid' && (
            <Input
              label="Payment date"
              type="date"
              required
              value={paidDate}
              onChange={(e) => setPaidDate(e.target.value)}
            />
          )}

          <Input
            label="Notes (optional)"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
          />
        </form>
      </Modal>

      {/* 8.3 Manual Payment Verification Modal */}
      <Modal
        open={Boolean(payTarget)}
        onClose={() => setPayTarget(null)}
        title="Record Verified Payment"
        description={
          payTarget
            ? `${studentMap.get(payTarget.studentId)?.fullName ?? 'Student'} · ${payTarget.billingPeriod}`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setPayTarget(null)} disabled={savingPay}>
              Cancel
            </Button>
            <Button onClick={() => void handleConfirmPaid()} disabled={savingPay}>
              {savingPay ? 'Saving...' : 'Mark as Paid'}
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label={`Amount received (${settings.currencySymbol})`}
            type="number"
            min={1}
            required
            value={payAmount}
            onChange={(e) => setPayAmount(e.target.value)}
          />
          <Select
            label="Payment mode"
            required
            value={payMethod}
            onChange={(e) => setPayMethod(e.target.value as StudioPaymentMode)}
            options={PAYMENT_MODES.map((m) => ({ label: m, value: m }))}
          />
          <Input
            label="Payment date"
            type="date"
            required
            value={payDate}
            onChange={(e) => setPayDate(e.target.value)}
          />
          <Input
            label="Verification note (optional)"
            placeholder="e.g., UTR reference or cash receipt"
            value={payNote}
            onChange={(e) => setPayNote(e.target.value)}
          />
        </div>
      </Modal>

      {/* Override Due Date Modal */}
      <Modal
        open={Boolean(dueEditTarget)}
        onClose={() => setDueEditTarget(null)}
        title="Override Due Date"
        description={
          dueEditTarget
            ? `${dueEditTarget.billingPeriod} · Updates only this month's record; status recalculates automatically.`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setDueEditTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleSaveDueDateOverride}>Save Due Date</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="New due date for this month"
            type="date"
            required
            value={dueEditValue}
            onChange={(e) => setDueEditValue(e.target.value)}
            helper="Does not alter the student's profile due day or other months."
          />
          {dueEditValue && isValidISODate(dueEditValue) && (
            <div className="flex items-center justify-between text-xs border-t border-[#EAE4D7] pt-3">
              <span className="text-[#5D6B61]">Updated status</span>
              <StatusText
                label={computeFeeStatus({ status: 'Pending', dueDate: dueEditValue })}
                tone={feeStatusTone(
                  computeFeeStatus({ status: 'Pending', dueDate: dueEditValue })
                )}
              />
            </div>
          )}
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete fee record"
        description={`Remove the ${deleteTarget?.billingPeriod ?? ''} fee entry permanently?`}
        detail="This action cannot be undone and will adjust the student's tuition ledger totals."
        confirmLabel="Delete Record"
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          void (async () => {
            if (isLiveAuth) {
              const res = await feesService.deletePending(target.id);
              if (res.error) {
                notify('Could not delete record', res.error, 'error');
                return;
              }
              await refreshData();
            } else {
              deleteFeeRecord(target.id);
            }
            notify('Fee record deleted', `${target.billingPeriod} removed.`);
          })();
        }}
      />
    </div>
  );
}
