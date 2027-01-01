/**
 * Shared fee due-date calculation, validation, and status helpers.
 * No global FEE_DUE_DAY is used: every student has an individual fee_due_day (1–31),
 * and every monthly fee record stores its actual calendar due_date (YYYY-MM-DD).
 */

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

const MONTH_NAME_MAP = new Map<string, number>(
  MONTH_NAMES.flatMap((name, idx) => [
    [name.toLowerCase(), idx + 1],
    [name.slice(0, 3).toLowerCase(), idx + 1],
  ])
);

export function isValidFeeDueDay(day: number): boolean {
  return Number.isInteger(day) && day >= 1 && day <= 31;
}

export function getDaysInMonth(year: number, month1Based: number): number {
  if (!Number.isInteger(year) || !Number.isInteger(month1Based) || month1Based < 1 || month1Based > 12) {
    throw new Error(`Invalid year/month: ${year}-${month1Based}`);
  }
  return new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
}

export function isValidMonthYear(monthYear: string): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(monthYear);
}

/**
 * Validates that a YYYY-MM-DD string represents a real calendar date
 * (rejects impossible dates such as 2027-02-30 or 2027-04-31).
 */
export function isValidISODate(dateStr: string): boolean {
  const match = /^(\d{4})-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.exec(dateStr);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const maxDay = getDaysInMonth(year, month);
  return day <= maxDay;
}

/**
 * Returns today's date in YYYY-MM-DD using the local calendar day.
 */
export function getLocalTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Returns current YYYY-MM string using local calendar month.
 */
export function getCurrentMonthYear(): string {
  return getLocalTodayISO().slice(0, 7);
}

/**
 * Calculates the actual due date (YYYY-MM-DD) for a given billing month (YYYY-MM)
 * and a student's individual fee_due_day (1–31).
 * Shorter months automatically clamp to the last valid calendar day
 * (e.g., day 31 in Feb 2027 -> 2027-02-28; day 31 in Feb 2028 -> 2028-02-29).
 */
export function calculateMonthlyDueDate(monthYear: string, feeDueDay: number): string {
  if (!isValidMonthYear(monthYear)) {
    throw new Error('Billing month must be in YYYY-MM format.');
  }
  if (!isValidFeeDueDay(feeDueDay)) {
    throw new Error('Fee due day must be a whole number between 1 and 31.');
  }
  const [yearStr, monthStr] = monthYear.split('-');
  const year = Number(yearStr);
  const month = Number(monthStr);
  const maxDay = getDaysInMonth(year, month);
  const clampedDay = Math.min(feeDueDay, maxDay);
  return `${yearStr}-${monthStr}-${String(clampedDay).padStart(2, '0')}`;
}

/**
 * Returns true if the student's configured due day exceeds the number of days
 * in the target billing month (e.g., day 31 in February or April).
 */
export function isDueDateClampedForMonth(monthYear: string, feeDueDay: number): boolean {
  if (!isValidMonthYear(monthYear) || !isValidFeeDueDay(feeDueDay)) return false;
  const [yearStr, monthStr] = monthYear.split('-');
  const maxDay = getDaysInMonth(Number(yearStr), Number(monthStr));
  return feeDueDay > maxDay;
}

/**
 * Parses labels like "January 2027", "Jan 2027", or "2027-01" into "YYYY-MM".
 */
export function parseBillingPeriodToMonthYear(period: string): string | null {
  const trimmed = period.trim();
  if (isValidMonthYear(trimmed)) return trimmed;

  const match = /^([A-Za-z]+)\s+(\d{4})$/.exec(trimmed);
  if (!match) return null;
  const monthNum = MONTH_NAME_MAP.get(match[1].toLowerCase());
  if (!monthNum) return null;
  return `${match[2]}-${String(monthNum).padStart(2, '0')}`;
}

/**
 * Formats "2027-01" into "January 2027".
 */
export function formatMonthYearLabel(monthYear: string): string {
  if (!isValidMonthYear(monthYear)) return monthYear;
  const [yearStr, monthStr] = monthYear.split('-');
  const name = MONTH_NAMES[Number(monthStr) - 1];
  return `${name} ${yearStr}`;
}

/**
 * Formats day of month as ordinal, e.g., 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 15 -> "15th".
 */
export function formatOrdinalDay(day: number): string {
  const safe = Math.min(31, Math.max(1, Math.round(day)));
  const mod100 = safe % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${safe}th`;
  switch (safe % 10) {
    case 1:
      return `${safe}st`;
    case 2:
      return `${safe}nd`;
    case 3:
      return `${safe}rd`;
    default:
      return `${safe}th`;
  }
}

/**
 * Calculates the effective display status of a fee record strictly from its own
 * payment state and stored due_date (YYYY-MM-DD).
 */
export function computeFeeStatus(
  fee: { status: 'Paid' | 'Pending' | 'Overdue'; dueDate: string; paidDate?: string },
  todayISO = getLocalTodayISO()
): 'Paid' | 'Pending' | 'Overdue' {
  if (fee.status === 'Paid' || Boolean(fee.paidDate)) return 'Paid';
  if (isValidISODate(fee.dueDate) && todayISO > fee.dueDate) return 'Overdue';
  return 'Pending';
}

/**
 * Lowercase variant matching database status values ('paid' | 'pending' | 'overdue').
 */
export function computeDbFeeDisplayStatus(
  status: 'paid' | 'pending',
  dueDate: string,
  todayISO = getLocalTodayISO()
): 'paid' | 'pending' | 'overdue' {
  if (status === 'paid') return 'paid';
  if (isValidISODate(dueDate) && todayISO > dueDate) return 'overdue';
  return 'pending';
}

export function getFeeCategory(fee: { feeCategory?: 'admission' | 'monthly'; billingPeriod?: string }): 'admission' | 'monthly' {
  if (fee.feeCategory === 'admission') return 'admission';
  if (fee.billingPeriod && fee.billingPeriod.trim().toLowerCase() === 'admission fee') {
    return 'admission';
  }
  return 'monthly';
}

export interface FeeTotalsSummary {
  totalCollected: number;
  totalPending: number;
  totalOverdue: number;
  outstandingTotal: number;
  monthlyCollections: number;
  admissionCollection: number;
  studentsWithBalance: number;
}

/**
 * Computes financially accurate studio fee totals.
 * Only Paid records count toward collected revenue; Pending and Overdue are strictly excluded.
 */
export function computeFeeTotals(
  fees: Array<{
    studentId: string;
    feeCategory?: 'admission' | 'monthly';
    billingPeriod?: string;
    monthYear?: string;
    dueDate: string;
    paidDate?: string;
    amount: number;
    status: 'Paid' | 'Pending' | 'Overdue';
  }>,
  targetMonthYear = getCurrentMonthYear(),
  todayISO = getLocalTodayISO()
): FeeTotalsSummary {
  let totalCollected = 0;
  let totalPending = 0;
  let totalOverdue = 0;
  let monthlyCollections = 0;
  let admissionCollection = 0;
  const studentsWithUnpaid = new Set<string>();

  for (const fee of fees) {
    const amt = Number.isFinite(fee.amount) ? fee.amount : 0;
    const status = computeFeeStatus(fee, todayISO);
    const category = getFeeCategory(fee);

    if (status === 'Paid') {
      totalCollected += amt;
      if (category === 'admission') {
        admissionCollection += amt;
      } else {
        const feeMonth = fee.monthYear || fee.paidDate?.slice(0, 7) || fee.dueDate.slice(0, 7);
        if (feeMonth === targetMonthYear) {
          monthlyCollections += amt;
        }
      }
    } else if (status === 'Overdue') {
      totalOverdue += amt;
      studentsWithUnpaid.add(fee.studentId);
    } else {
      totalPending += amt;
      studentsWithUnpaid.add(fee.studentId);
    }
  }

  return {
    totalCollected,
    totalPending,
    totalOverdue,
    outstandingTotal: totalPending + totalOverdue,
    monthlyCollections,
    admissionCollection,
    studentsWithBalance: studentsWithUnpaid.size,
  };
}

export interface StudentBalanceRow {
  studentId: string;
  totalPaid: number;
  pendingAmount: number;
  overdueAmount: number;
  outstandingBalance: number;
  admissionStatus: 'Paid' | 'Pending' | 'Overdue' | 'Not Billed';
  admissionAmount: number;
}

export function computeStudentBalances(
  studentIds: string[],
  fees: Array<{
    studentId: string;
    feeCategory?: 'admission' | 'monthly';
    billingPeriod?: string;
    dueDate: string;
    paidDate?: string;
    amount: number;
    status: 'Paid' | 'Pending' | 'Overdue';
  }>,
  todayISO = getLocalTodayISO()
): StudentBalanceRow[] {
  const map = new Map<string, StudentBalanceRow>();
  for (const id of studentIds) {
    map.set(id, {
      studentId: id,
      totalPaid: 0,
      pendingAmount: 0,
      overdueAmount: 0,
      outstandingBalance: 0,
      admissionStatus: 'Not Billed',
      admissionAmount: 0,
    });
  }

  for (const fee of fees) {
    let row = map.get(fee.studentId);
    if (!row) {
      row = {
        studentId: fee.studentId,
        totalPaid: 0,
        pendingAmount: 0,
        overdueAmount: 0,
        outstandingBalance: 0,
        admissionStatus: 'Not Billed',
        admissionAmount: 0,
      };
      map.set(fee.studentId, row);
    }

    const amt = Number.isFinite(fee.amount) ? fee.amount : 0;
    const status = computeFeeStatus(fee, todayISO);
    const category = getFeeCategory(fee);

    if (category === 'admission') {
      row.admissionStatus = status;
      row.admissionAmount = amt;
    }

    if (status === 'Paid') {
      row.totalPaid += amt;
    } else if (status === 'Overdue') {
      row.overdueAmount += amt;
      row.outstandingBalance += amt;
    } else {
      row.pendingAmount += amt;
      row.outstandingBalance += amt;
    }
  }

  return Array.from(map.values()).sort(
    (a, b) => b.outstandingBalance - a.outstandingBalance || b.overdueAmount - a.overdueAmount
  );
}

