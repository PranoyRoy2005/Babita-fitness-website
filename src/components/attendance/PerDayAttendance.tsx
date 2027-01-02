import { useMemo, useState } from 'react';
import { Check, Coffee, X } from 'lucide-react';
import type { AttendanceRecord, AttendanceStatus, Batch, Student } from '../../types';
import {
  computeAttendanceSummary,
  getMonthCalendarGrid,
} from '../../lib/attendance';
import { formatDate, todayISO } from '../../lib/format';

export function getAttendanceCellClasses(status?: AttendanceStatus, isToday = false) {
  const todayRing = isToday ? 'ring-1 ring-[#1B3B2B] ring-offset-1' : '';
  if (status === 'Present') {
    return `border-[#9EC4AA] bg-[#E2F0E6] text-[#17482C] hover:bg-[#D2E7D8] ${todayRing}`;
  }
  if (status === 'Absent') {
    return `border-[#DDAFA9] bg-[#F8E2DF] text-[#8A2922] hover:bg-[#F2D1CD] ${todayRing}`;
  }
  if (status === 'Trainer Off') {
    return `border-[#C9C9C2] bg-[#EAE9E4] text-[#4C544F] hover:bg-[#DEDDD7] ${todayRing}`;
  }
  return `border-[#E6E0D4] bg-[#FAF8F3] text-[#9AA39C] hover:border-[#CFC7B7] hover:bg-[#F2EDE4] ${todayRing}`;
}

export function AttendanceIcon({
  status,
  className = 'h-3 w-3',
}: {
  status: AttendanceStatus;
  className?: string;
}) {
  if (status === 'Present') return <Check className={className} strokeWidth={2.5} />;
  if (status === 'Absent') return <X className={className} strokeWidth={2.5} />;
  return <Coffee className={className} strokeWidth={2} />;
}

export function AttendanceLegend({ compact = false }: { compact?: boolean }) {
  return (
    <div
      className={`flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[#4F5D53] ${
        compact ? 'text-[11px]' : 'text-xs'
      }`}
    >
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-[2px] border border-[#9EC4AA] bg-[#E2F0E6] text-[#17482C]">
          <Check className="h-2.5 w-2.5" strokeWidth={2.5} />
        </span>
        Present (P)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-[2px] border border-[#DDAFA9] bg-[#F8E2DF] text-[#8A2922]">
          <X className="h-2.5 w-2.5" strokeWidth={2.5} />
        </span>
        Absent (A)
      </span>
      <span className="inline-flex items-center gap-1.5">
        <span className="inline-flex h-4 w-4 items-center justify-center rounded-[2px] border border-[#C9C9C2] bg-[#EAE9E4] text-[#4C544F]">
          <Coffee className="h-2.5 w-2.5" strokeWidth={2} />
        </span>
        Trainer Off (excluded from %)
      </span>
    </div>
  );
}

interface RecentDayItem {
  date: string;
  dayNum: number;
  weekdayShort: string;
}

const WEEKDAY_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function getRecentDaysList(daysCount = 14): RecentDayItem[] {
  const list: RecentDayItem[] = [];
  const today = new Date();
  for (let offset = daysCount - 1; offset >= 0; offset -= 1) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - offset);
    const iso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
      d.getDate()
    ).padStart(2, '0')}`;
    list.push({
      date: iso,
      dayNum: d.getDate(),
      weekdayShort: WEEKDAY_SHORT[d.getDay()],
    });
  }
  return list;
}

interface StudentDailyStripProps {
  records: AttendanceRecord[];
  batches: Batch[];
  monthYear?: string;
  recentDays?: number;
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  showDetail?: boolean;
}

export function StudentDailyStrip({
  records,
  batches,
  monthYear,
  recentDays = 14,
  selectedDate: controlledSelected,
  onSelectDate,
  showDetail = true,
}: StudentDailyStripProps) {
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const selectedDate = controlledSelected !== undefined ? controlledSelected : internalSelected;
  const setSelectedDate = onSelectDate ?? setInternalSelected;
  const today = todayISO();

  const days = useMemo(() => {
    if (monthYear) {
      return getMonthCalendarGrid(monthYear).days.map((d) => ({
        date: d.date,
        dayNum: d.dayNum,
        weekdayShort: d.weekdayShort,
      }));
    }
    return getRecentDaysList(recentDays);
  }, [monthYear, recentDays]);

  const recordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const r of records) {
      const list = map.get(r.date) ?? [];
      list.push(r);
      map.set(r.date, list);
    }
    return map;
  }, [records]);

  const activeRecords = selectedDate ? recordsByDate.get(selectedDate) ?? [] : [];

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-1">
        <div
          className={
            monthYear
              ? 'flex gap-1.5 min-w-max'
              : 'grid grid-cols-7 sm:grid-cols-[repeat(14,minmax(0,1fr))] gap-1.5 min-w-[280px]'
          }
        >
          {days.map((day) => {
            const dayRecords = recordsByDate.get(day.date) ?? [];
            const status = dayRecords[0]?.status;
            const isToday = day.date === today;
            const isSelected = selectedDate === day.date;
            return (
              <button
                key={day.date}
                type="button"
                onClick={() => setSelectedDate(isSelected ? null : day.date)}
                title={`${formatDate(day.date)} — ${status ?? 'No session logged'}`}
                className={`flex flex-col items-center justify-between rounded-sm border px-1.5 py-2 transition-colors cursor-pointer ${
                  monthYear ? 'w-10 shrink-0' : 'w-full'
                } ${getAttendanceCellClasses(status, isToday)} ${
                  isSelected ? 'ring-2 ring-[#163324] ring-offset-1' : ''
                }`}
              >
                <span className="text-[10px] font-medium opacity-75">
                  {day.weekdayShort.slice(0, 1)}
                </span>
                <span className="font-mono text-xs font-medium tabular-nums leading-tight mt-0.5">
                  {day.dayNum}
                </span>
                <span className="mt-1 flex h-4 items-center justify-center">
                  {status ? (
                    <AttendanceIcon status={status} className="h-3 w-3" />
                  ) : (
                    <span className="h-1 w-1 rounded-full bg-[#C9C2B3]" />
                  )}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {showDetail && selectedDate && (
        <div className="flex flex-col gap-1.5 rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] px-3.5 py-2.5 text-xs sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="font-medium text-[#163324]">{formatDate(selectedDate)}</span>
            {activeRecords.length === 0 ? (
              <span className="ml-2 text-[#6B776E]">No class attendance recorded for this date.</span>
            ) : (
              activeRecords.map((rec) => {
                const batch = batches.find((b) => b.id === rec.batchId);
                return (
                  <span key={rec.id} className="ml-2 text-[#3A473E]">
                    <strong className="font-medium">{rec.status}</strong>
                    {batch ? ` · ${batch.name}` : ''}
                    {rec.note ? ` — ${rec.note}` : ''}
                  </span>
                );
              })
            )}
          </div>
          <button
            type="button"
            onClick={() => setSelectedDate(null)}
            className="text-left text-[#5D6B61] underline underline-offset-4 hover:text-[#163324] cursor-pointer sm:text-right shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}
    </div>
  );
}

interface StudioDailyMatrixProps {
  monthYear: string;
  students: Student[];
  batches: Batch[];
  attendance: AttendanceRecord[];
  onCycleCell?: (student: Student, date: string, nextStatus: AttendanceStatus) => void;
  savingCellKey?: string | null;
}

const CYCLE_ORDER: AttendanceStatus[] = ['Present', 'Absent', 'Trainer Off'];

export function StudioDailyMatrix({
  monthYear,
  students,
  batches,
  attendance,
  onCycleCell,
  savingCellKey,
}: StudioDailyMatrixProps) {
  const grid = useMemo(() => getMonthCalendarGrid(monthYear), [monthYear]);
  const today = todayISO();

  const recordMap = useMemo(() => {
    const map = new Map<string, AttendanceRecord>();
    for (const r of attendance) {
      if (!r.date.startsWith(grid.monthYear)) continue;
      map.set(`${r.studentId}::${r.date}`, r);
    }
    return map;
  }, [attendance, grid.monthYear]);

  const sortedStudents = useMemo(
    () => [...students].sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [students]
  );

  const dayTotals = useMemo(() => {
    const totals: Record<string, { present: number; absent: number; off: number }> = {};
    for (const day of grid.days) {
      let present = 0;
      let absent = 0;
      let off = 0;
      for (const s of sortedStudents) {
        const rec = recordMap.get(`${s.id}::${day.date}`);
        if (!rec) continue;
        if (rec.status === 'Present') present += 1;
        else if (rec.status === 'Absent') absent += 1;
        else off += 1;
      }
      totals[day.date] = { present, absent, off };
    }
    return totals;
  }, [grid.days, sortedStudents, recordMap]);

  if (sortedStudents.length === 0) {
    return (
      <p className="py-10 text-center text-sm text-[#6B776E]">
        No students enrolled yet to display the monthly attendance grid.
      </p>
    );
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <AttendanceLegend compact />
        {onCycleCell && (
          <p className="text-[11px] text-[#6B776E]">
            Click any day cell to toggle Present → Absent → Trainer Off
          </p>
        )}
      </div>

      <div className="overflow-x-auto border border-[#E3DDD0] rounded-sm bg-[#FDFCF9]">
        <table className="w-full border-collapse text-xs">
          <thead>
            <tr className="border-b border-[#E3DDD0] bg-[#FAF8F3]">
              <th className="sticky left-0 z-10 min-w-[128px] sm:min-w-[168px] border-r border-[#E3DDD0] bg-[#FAF8F3] px-2.5 sm:px-3 py-2.5 text-left font-medium text-[#3A473E]">
                Student
              </th>
              {grid.days.map((day) => {
                const isToday = day.date === today;
                return (
                  <th
                    key={day.date}
                    className={`min-w-[30px] px-0.5 py-2 text-center font-medium ${
                      isToday ? 'bg-[#EBF0EB] text-[#163324]' : 'text-[#5D6B61]'
                    }`}
                    title={formatDate(day.date)}
                  >
                    <div className="text-[9px] font-normal uppercase opacity-75">
                      {day.weekdayShort.slice(0, 1)}
                    </div>
                    <div className="font-mono text-[11px] tabular-nums">{day.dayNum}</div>
                  </th>
                );
              })}
              <th className="border-l border-[#E3DDD0] bg-[#FAF8F3] px-2.5 py-2 text-right font-medium text-[#1F5135]">
                P
              </th>
              <th className="bg-[#FAF8F3] px-2.5 py-2 text-right font-medium text-[#8F2D27]">A</th>
              <th className="bg-[#FAF8F3] px-2.5 py-2 text-right font-medium text-[#5D6B61]">
                Off
              </th>
              <th className="bg-[#FAF8F3] px-3 py-2 text-right font-medium text-[#163324]">%</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-[#EFEAE0]">
            {sortedStudents.map((student) => {
              const batch = batches.find((b) => b.id === student.batchId);
              const studentMonthRecords = grid.days
                .map((d) => recordMap.get(`${student.id}::${d.date}`))
                .filter((r): r is AttendanceRecord => Boolean(r));
              const summary = computeAttendanceSummary(studentMonthRecords);

              return (
                <tr key={student.id} className="hover:bg-[#FAF8F3]/60">
                  <td className="sticky left-0 z-10 border-r border-[#EAE4D7] bg-[#FDFCF9] px-2.5 sm:px-3 py-2">
                    <p className="font-medium text-[#1C261F] truncate max-w-[116px] sm:max-w-[155px]">
                      {student.fullName}
                    </p>
                    <p className="text-[10px] text-[#6B776E] truncate max-w-[116px] sm:max-w-[155px]">
                      {batch?.name ?? 'Unassigned'}
                    </p>
                  </td>

                  {grid.days.map((day) => {
                    const key = `${student.id}::${day.date}`;
                    const rec = recordMap.get(key);
                    const isToday = day.date === today;
                    const isSaving = savingCellKey === key;
                    const nextStatus: AttendanceStatus = rec
                      ? CYCLE_ORDER[(CYCLE_ORDER.indexOf(rec.status) + 1) % CYCLE_ORDER.length]
                      : 'Present';
                    const shortLabel =
                      rec?.status === 'Present'
                        ? 'P'
                        : rec?.status === 'Absent'
                        ? 'A'
                        : rec?.status === 'Trainer Off'
                        ? 'O'
                        : '';

                    return (
                      <td
                        key={day.date}
                        className={`p-0.5 text-center ${isToday ? 'bg-[#F2F6F3]' : ''}`}
                      >
                        <button
                          type="button"
                          disabled={!onCycleCell || isSaving || !student.batchId}
                          onClick={() => onCycleCell?.(student, day.date, nextStatus)}
                          title={`${student.fullName} · ${formatDate(day.date)}: ${
                            rec ? rec.status : 'Unmarked'
                          }${rec?.note ? ` (${rec.note})` : ''}${
                            onCycleCell ? ` — Click to mark ${nextStatus}` : ''
                          }`}
                          className={`mx-auto inline-flex h-6 w-6 items-center justify-center rounded-[2px] border text-[10px] font-medium transition-colors ${
                            onCycleCell && student.batchId
                              ? 'cursor-pointer'
                              : 'cursor-default'
                          } ${isSaving ? 'opacity-50' : ''} ${getAttendanceCellClasses(
                            rec?.status,
                            false
                          )}`}
                        >
                          {shortLabel || '·'}
                        </button>
                      </td>
                    );
                  })}

                  <td className="border-l border-[#EAE4D7] px-2.5 py-2 text-right font-mono tabular-nums text-[#1F5135]">
                    {summary.present}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[#8F2D27]">
                    {summary.absent}
                  </td>
                  <td className="px-2.5 py-2 text-right font-mono tabular-nums text-[#5D6B61]">
                    {summary.trainerOff}
                  </td>
                  <td className="px-3 py-2 text-right font-mono font-medium tabular-nums text-[#163324]">
                    {summary.effectiveDenominator > 0 ? `${summary.percentage}%` : '—'}
                  </td>
                </tr>
              );
            })}
          </tbody>

          <tfoot>
            <tr className="border-t border-[#E3DDD0] bg-[#FAF8F3] text-[10px] text-[#5D6B61]">
              <td className="sticky left-0 z-10 border-r border-[#E3DDD0] bg-[#FAF8F3] px-3 py-2 font-medium text-[#3A473E]">
                Daily Present / Absent
              </td>
              {grid.days.map((day) => {
                const t = dayTotals[day.date];
                const total = t.present + t.absent + t.off;
                return (
                  <td
                    key={day.date}
                    className="px-0.5 py-2 text-center font-mono tabular-nums"
                    title={`${formatDate(day.date)}: ${t.present} Present, ${t.absent} Absent, ${t.off} Trainer Off`}
                  >
                    {total > 0 ? (
                      <div className="leading-tight">
                        <span className="text-[#1F5135]">{t.present}</span>
                        {t.absent > 0 && (
                          <span className="block text-[#8F2D27]">{t.absent}</span>
                        )}
                      </div>
                    ) : (
                      <span className="text-[#C4BCB0]">—</span>
                    )}
                  </td>
                );
              })}
              <td colSpan={4} className="border-l border-[#E3DDD0] px-3 py-2 text-right text-[#6B776E]">
                {grid.monthLabel}
              </td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}
