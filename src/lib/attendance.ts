import type { AttendanceRecord, AttendanceStatus } from '../types';
import type { DbAttendanceStatus } from './supabase/types';

export const TRAINER_OFF_REASONS = [
  'Personal Leave',
  'Festival Holiday',
  'Studio Holiday',
  'Personal Commitment',
  'Other',
] as const;

export type TrainerOffReason = (typeof TRAINER_OFF_REASONS)[number];

/**
 * Normalizes legacy local status values (e.g. "Excused") into the Division 7 union.
 */
export function normalizeAttendanceStatus(raw: string): AttendanceStatus {
  if (raw === 'Present' || raw === 'present') return 'Present';
  if (raw === 'Absent' || raw === 'absent') return 'Absent';
  if (raw === 'Trainer Off' || raw === 'trainer_off' || raw === 'Excused' || raw === 'excused') {
    return 'Trainer Off';
  }
  return 'Present';
}

export function toDbAttendanceStatus(status: AttendanceStatus): DbAttendanceStatus {
  if (status === 'Present') return 'present';
  if (status === 'Absent') return 'absent';
  return 'trainer_off';
}

export interface AttendanceSummary {
  totalScheduled: number;
  present: number;
  absent: number;
  trainerOff: number;
  effectiveDenominator: number;
  percentage: number;
}

/**
 * Computes monthly/overall attendance metrics.
 * Trainer-off classes are strictly excluded from the attendance percentage denominator.
 */
export function computeAttendanceSummary(
  records: Array<Pick<AttendanceRecord, 'status'>>
): AttendanceSummary {
  let present = 0;
  let absent = 0;
  let trainerOff = 0;

  for (const rec of records) {
    const normalized = normalizeAttendanceStatus(rec.status);
    if (normalized === 'Present') present += 1;
    else if (normalized === 'Absent') absent += 1;
    else trainerOff += 1;
  }

  const totalScheduled = present + absent + trainerOff;
  const effectiveDenominator = present + absent;
  const percentage =
    effectiveDenominator > 0 ? Math.round((present / effectiveDenominator) * 100) : 0;

  return {
    totalScheduled,
    present,
    absent,
    trainerOff,
    effectiveDenominator,
    percentage,
  };
}

export interface CalendarDayCell {
  date: string; // YYYY-MM-DD
  dayNum: number;
  weekdayShort: string;
}

export interface MonthCalendarGrid {
  monthYear: string; // YYYY-MM
  year: number;
  monthIndex: number; // 0..11
  monthLabel: string;
  leadingBlanks: number; // Monday-first offset (0=Mon..6=Sun)
  daysInMonth: number;
  days: CalendarDayCell[];
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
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
];

export function formatMonthYearFromDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

export function shiftMonthYear(monthYear: string, delta: number): string {
  const [y, m] = monthYear.split('-').map((n) => Number(n));
  if (!Number.isFinite(y) || !Number.isFinite(m)) return formatMonthYearFromDate(new Date());
  const next = new Date(y, m - 1 + delta, 1);
  return formatMonthYearFromDate(next);
}

export function getMonthCalendarGrid(monthYear: string): MonthCalendarGrid {
  const [rawY, rawM] = monthYear.split('-').map((n) => Number(n));
  const now = new Date();
  const year = Number.isFinite(rawY) && rawY >= 2000 ? rawY : now.getFullYear();
  const monthIndex = Number.isFinite(rawM) && rawM >= 1 && rawM <= 12 ? rawM - 1 : now.getMonth();

  const firstDay = new Date(year, monthIndex, 1);
  const sundayBased = firstDay.getDay(); // 0=Sun..6=Sat
  const leadingBlanks = (sundayBased + 6) % 7; // Monday=0..Sunday=6
  const daysInMonth = new Date(year, monthIndex + 1, 0).getDate();

  const days: CalendarDayCell[] = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dateObj = new Date(year, monthIndex, d);
    days.push({
      date: `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`,
      dayNum: d,
      weekdayShort: WEEKDAY_LABELS[dateObj.getDay()],
    });
  }

  return {
    monthYear: `${year}-${String(monthIndex + 1).padStart(2, '0')}`,
    year,
    monthIndex,
    monthLabel: `${MONTH_NAMES[monthIndex]} ${year}`,
    leadingBlanks,
    daysInMonth,
    days,
  };
}
