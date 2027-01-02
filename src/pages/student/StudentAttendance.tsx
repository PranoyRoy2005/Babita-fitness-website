import { useEffect, useMemo, useRef, useState } from 'react';
import { Lock } from 'lucide-react';
import { useData } from '../../store/DataContext';
import {
  computeAttendanceSummary,
  formatMonthYearFromDate,
} from '../../lib/attendance';
import { formatDate } from '../../lib/format';
import { AttendanceCalendar } from '../../components/attendance/AttendanceCalendar';
import { StudentDailyStrip } from '../../components/attendance/PerDayAttendance';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';
import { StatusText, attendanceTone } from '../../components/ui/StatusText';

export function StudentAttendance() {
  const { currentStudent, attendance, batches } = useData();

  const allStudentRecords = useMemo(() => {
    if (!currentStudent) return [];
    return [...attendance]
      .filter((a) => a.studentId === currentStudent.id)
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [currentStudent, attendance]);

  const [monthYear, setMonthYear] = useState<string>(() => formatMonthYearFromDate(new Date()));
  const [selectedDate, setSelectedDate] = useState<string | null>(null);
  const autoPickedRef = useRef(false);

  useEffect(() => {
    if (autoPickedRef.current || allStudentRecords.length === 0) return;
    autoPickedRef.current = true;
    const thisMonth = formatMonthYearFromDate(new Date());
    if (!allStudentRecords.some((r) => r.date.startsWith(thisMonth))) {
      setMonthYear(allStudentRecords[0].date.slice(0, 7));
    }
  }, [allStudentRecords]);

  const monthRecords = useMemo(
    () => allStudentRecords.filter((r) => r.date.startsWith(monthYear)),
    [allStudentRecords, monthYear]
  );

  const monthlySummary = useMemo(
    () => computeAttendanceSummary(monthRecords),
    [monthRecords]
  );

  if (!currentStudent) {
    return (
      <EmptyState
        title="Attendance unavailable"
        description="Sign in with a linked student account to view your records."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">My Attendance</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Session Consistency
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            View your monthly attendance calendar, class holidays, and attendance percentage.
          </p>
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs text-[#6B776E]">
          <Lock className="h-3.5 w-3.5" />
          Read-only — updated by your instructor
        </p>
      </div>

      {/* Monthly Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Total Scheduled</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {monthlySummary.totalScheduled}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Present Days</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#1F5135] tabular-nums">
            {monthlySummary.present}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Absent Days</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#8F2D27] tabular-nums">
            {monthlySummary.absent}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Trainer-Off Days</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#5D6B61] tabular-nums">
            {monthlySummary.trainerOff}
          </p>
        </Card>
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Attendance %</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {monthlySummary.effectiveDenominator > 0 ? `${monthlySummary.percentage}%` : '—'}
          </p>
          <p className="mt-0.5 text-[11px] text-[#6B776E]">Excludes trainer-off days</p>
        </Card>
      </div>

      {/* Full-Month Day-by-Day Strip */}
      <Card padding="md">
        <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#163324]">
              Per-Day Rhythm ({monthYear})
            </h2>
            <p className="text-xs text-[#5D6B61]">
              Every calendar day at a glance — click any day to highlight it below.
            </p>
          </div>
        </div>
        <StudentDailyStrip
          records={allStudentRecords}
          batches={batches}
          monthYear={monthYear}
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
          showDetail={false}
        />
      </Card>

      {/* Monthly Attendance Calendar */}
      <Card padding="lg">
        <AttendanceCalendar
          monthYear={monthYear}
          onMonthChange={(next) => {
            setSelectedDate(null);
            setMonthYear(next);
          }}
          records={allStudentRecords}
          batches={batches}
          title="My Monthly Attendance Calendar"
          subtitle="Select any marked day to see the batch details or holiday reason."
          selectedDate={selectedDate}
          onSelectDate={setSelectedDate}
        />
      </Card>

      {/* Monthly History Table */}
      {monthRecords.length === 0 ? (
        <EmptyState
          title="No attendance records have been recorded."
          description="Use the month arrows above to browse other months. Your instructor records attendance after each scheduled session."
        />
      ) : (
        <Card padding="none">
          <div className="border-b border-[#EAE4D7] px-6 py-4">
            <h2 className="font-serif text-lg font-medium text-[#163324]">
              Monthly Attendance Log ({monthYear})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-6 py-3 font-medium">Date</th>
                  <th className="px-6 py-3 font-medium">Batch</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                  <th className="px-6 py-3 font-medium">Reason / Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {monthRecords.map((rec) => {
                  const batch = batches.find((b) => b.id === rec.batchId);
                  return (
                    <tr key={rec.id}>
                      <td className="px-6 py-3.5 font-mono text-xs text-[#5D6B61] tabular-nums">
                        {formatDate(rec.date)}
                      </td>
                      <td className="px-6 py-3.5 text-[#1C261F]">
                        {batch?.name ?? 'Yoga Class'}
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusText label={rec.status} tone={attendanceTone(rec.status)} />
                      </td>
                      <td className="px-6 py-3.5 text-xs text-[#6B776E]">{rec.note || '—'}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
