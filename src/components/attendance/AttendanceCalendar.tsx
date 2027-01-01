import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { AttendanceRecord, Batch } from '../../types';
import { getMonthCalendarGrid, shiftMonthYear } from '../../lib/attendance';
import { formatDate, todayISO } from '../../lib/format';

interface AttendanceCalendarProps {
  monthYear: string;
  onMonthChange: (nextMonthYear: string) => void;
  records: AttendanceRecord[];
  batches: Batch[];
  title?: string;
  subtitle?: string;
}

const WEEKDAY_HEADERS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function AttendanceCalendar({
  monthYear,
  onMonthChange,
  records,
  batches,
  title = 'Monthly Attendance Calendar',
  subtitle,
}: AttendanceCalendarProps) {
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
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
      ? 'border-[#1B3B2B]'
      : '';

    if (dayRecords.length === 0) {
      return `border-[#ECE6DA] bg-[#FDFCF9] text-[#5D6B61] hover:bg-[#FAF8F3] ${ring}`;
    }
    const primary = dayRecords[0].status;
    if (primary === 'Present') {
      return `border-[#B6D1BF] bg-[#E5F1E9] text-[#1A4B2F] hover:bg-[#DAEBDF] ${ring}`;
    }
    if (primary === 'Absent') {
      return `border-[#E2BCB8] bg-[#F7E5E3] text-[#8A2B25] hover:bg-[#F2D9D6] ${ring}`;
    }
    return `border-[#CFCFC9] bg-[#ECEBE6] text-[#4C544F] hover:bg-[#E2E1DC] ${ring}`;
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

      {/* Color Legend */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#4F5D53]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[2px] border border-[#B6D1BF] bg-[#E5F1E9]" />
          Present
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[2px] border border-[#E2BCB8] bg-[#F7E5E3]" />
          Absent
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-3 w-3 rounded-[2px] border border-[#CFCFC9] bg-[#ECEBE6]" />
          Trainer Off (excluded from %)
        </span>
      </div>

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
              <div key={`blank-${i}`} className="min-h-[68px] rounded-sm bg-[#FAF8F3]/60" />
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
                  className={`min-h-[68px] rounded-sm border p-2 text-left flex flex-col justify-between transition-colors cursor-pointer ${getCellStyle(
                    dayRecords,
                    isToday,
                    isSelected
                  )}`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="font-mono text-xs font-medium tabular-nums">{day.dayNum}</span>
                    {isToday && (
                      <span className="text-[9px] font-medium uppercase tracking-wide opacity-80">
                        Today
                      </span>
                    )}
                  </div>
                  {primary ? (
                    <div className="space-y-0.5">
                      <p className="text-[11px] font-medium leading-tight">{primary}</p>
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
                  <li key={rec.id} className="text-sm text-[#1C261F]">
                    <span className="font-medium">{rec.status}</span>
                    {' · '}
                    <span className="text-[#4F5D53]">{batch?.name ?? 'Yoga Class'}</span>
                    {rec.sessionLabel ? (
                      <span className="text-xs text-[#6B776E]"> ({rec.sessionLabel})</span>
                    ) : null}
                    {rec.note && (
                      <p className="mt-0.5 text-xs text-[#5D6B61]">Reason / Note: {rec.note}</p>
                    )}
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
