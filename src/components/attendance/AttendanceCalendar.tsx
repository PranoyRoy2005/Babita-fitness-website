import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AttendanceRecord, Batch } from '../../types';
import { getMonthCalendarGrid, shiftMonthYear } from '../../lib/attendance';
import { formatDate, todayISO } from '../../lib/format';
import { AttendanceIcon, AttendanceLegend } from './PerDayAttendance';

interface AttendanceCalendarProps {
  monthYear: string;
  onMonthChange: (nextMonthYear: string) => void;
  records: AttendanceRecord[];
  batches: Batch[];
  title?: string;
  subtitle?: string;
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function AttendanceCalendar({
  monthYear,
  onMonthChange,
  records,
  batches,
  title = 'Monthly Attendance Calendar',
  subtitle,
  selectedDate: controlledSelected,
  onSelectDate,
}: AttendanceCalendarProps) {
  const [internalSelected, setInternalSelected] = useState<string | null>(null);
  const selectedDate = controlledSelected !== undefined ? controlledSelected : internalSelected;
  const setSelectedDate = onSelectDate ?? setInternalSelected;
  const grid = useMemo(() => getMonthCalendarGrid(monthYear), [monthYear]);
  const today = todayISO();

  const recordsByDate = useMemo(() => {
    const map = new Map<string, AttendanceRecord[]>();
    for (const rec of records) {
      if (!rec.date.startsWith(grid.monthYear)) continue;
      const list = map.get(rec.date) ?? [];
      list.push(rec);
      map.set(rec.date, list);
    }
    return map;
  }, [records, grid.monthYear]);

  const activeRecords = selectedDate ? recordsByDate.get(selectedDate) ?? [] : [];

  const getCellStyle = (dayRecords: AttendanceRecord[], isToday: boolean, isSelected: boolean) => {
    const ring = isSelected
      ? 'ring-2 ring-[#1B3B2B] ring-offset-1'
      : isToday
      ? 'border-[#1B3B2B] border-[1.5px]'
      : '';

    if (dayRecords.length === 0) {
      return `border-[#ECE6DA] bg-[#FDFCF9] text-[#5D6B61] hover:bg-[#FAF8F3] ${ring}`;
    }
    const primary = dayRecords[0].status;
    if (primary === 'Present') {
      return `border-[#9EC4AA] bg-[#E2F0E6] text-[#17482C] hover:bg-[#D5E9DB] ${ring}`;
    }
    if (primary === 'Absent') {
      return `border-[#DDAFA9] bg-[#F8E2DF] text-[#8A2922] hover:bg-[#F2D3CF] ${ring}`;
    }
    return `border-[#C9C9C2] bg-[#EAE9E4] text-[#4C544F] hover:bg-[#DFDED8] ${ring}`;
  };

  return (
    <div className="space-y-4">
      {/* Header & Month switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-serif text-xl font-medium text-[#163324]">{title}</h2>
          {subtitle && <p className="mt-0.5 text-xs text-[#5D6B61]">{subtitle}</p>}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setSelectedDate(null);
              onMonthChange(shiftMonthYear(grid.monthYear, -1));
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] text-[#3A473E] hover:border-[#1B3B2B] hover:text-[#163324] cursor-pointer"
            aria-label="Previous month"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
          <span className="min-w-[140px] text-center font-serif text-base font-medium text-[#163324]">
            {grid.monthLabel}
          </span>
          <button
            type="button"
            onClick={() => {
              setSelectedDate(null);
              onMonthChange(shiftMonthYear(grid.monthYear, 1));
            }}
            className="inline-flex h-9 w-9 items-center justify-center rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] text-[#3A473E] hover:border-[#1B3B2B] hover:text-[#163324] cursor-pointer"
            aria-label="Next month"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Color & Icon Legend */}
      <AttendanceLegend />

      {/* Calendar Grid */}
      <div className="overflow-x-auto">
        <div className="min-w-[440px]">
          <div className="grid grid-cols-7 gap-1.5 mb-1.5">
            {WEEKDAY_HEADERS.map((wd) => (
              <div
                key={wd}
                className="py-1 text-center text-[11px] font-medium uppercase tracking-wider text-[#6B776E]"
              >
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 gap-1.5">
            {Array.from({ length: grid.leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} className="min-h-[72px] rounded-sm bg-[#FAF8F3]/60" />
            ))}
            {grid.days.map((day) => {
              const dayRecords = recordsByDate.get(day.date) ?? [];
              const isToday = day.date === today;
              const isSelected = day.date === selectedDate;
              const primary = dayRecords[0]?.status;
              return (
                <button
                  key={day.date}
                  type="button"
                  onClick={() => setSelectedDate(isSelected ? null : day.date)}
                  className={`min-h-[72px] rounded-sm border p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${getCellStyle(
                    dayRecords,
                    isToday,
                    isSelected
                  )}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-medium tabular-nums">{day.dayNum}</span>
                    {primary ? (
                      <AttendanceIcon status={primary} className="h-3.5 w-3.5 shrink-0" />
                    ) : isToday ? (
                      <span className="text-[9px] font-medium uppercase tracking-wide opacity-80">
                        Today
                      </span>
                    ) : null}
                  </div>
                  {primary ? (
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-semibold leading-tight">{primary}</p>
                      {dayRecords[0].note && (
                        <p className="truncate text-[10px] opacity-80">{dayRecords[0].note}</p>
                      )}
                    </div>
                  ) : (
                    <span className="text-[10px] text-[#9AA39C]">—</span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Selected Day Detail */}
      {selectedDate && (
        <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-2">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
              {formatDate(selectedDate)}
            </p>
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              className="text-xs text-[#5D6B61] hover:text-[#163324] underline underline-offset-4 cursor-pointer"
            >
              Clear
            </button>
          </div>
          {activeRecords.length === 0 ? (
            <p className="text-xs text-[#6B776E]">No class attendance recorded for this date.</p>
          ) : (
            <ul className="space-y-2">
              {activeRecords.map((rec) => {
                const batch = batches.find((b) => b.id === rec.batchId);
                return (
                  <li key={rec.id} className="flex items-start gap-2 text-sm text-[#1C261F]">
                    <span className="mt-0.5">
                      <AttendanceIcon status={rec.status} className="h-3.5 w-3.5" />
                    </span>
                    <div>
                      <span className="font-medium">{rec.status}</span>
                      {' · '}
                      <span className="text-[#4F5D53]">{batch?.name ?? 'Yoga Class'}</span>
                      {rec.sessionLabel ? (
                        <span className="text-xs text-[#6B776E]"> ({rec.sessionLabel})</span>
                      ) : null}
                      {rec.note && (
                        <p className="mt-0.5 text-xs text-[#5D6B61]">Reason / Note: {rec.note}</p>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
