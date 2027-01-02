import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useData } from '../../store/DataContext';
import { formatCurrency, formatDate } from '../../lib/format';
import { computeAttendanceSummary } from '../../lib/attendance';
import {
  computeFeeStatus,
  formatMonthYearLabel,
  getFeeCategory,
} from '../../lib/fees';
import { getTodayWeekday, WEEKDAYS } from '../../lib/schedule';
import {
  WeightTrendChart,
  computeWeightSummary,
  getWeightMonthYear,
} from '../../components/weight/WeightTrendChart';
import {
  AttendanceLegend,
  StudentDailyStrip,
} from '../../components/attendance/PerDayAttendance';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';
import { StatusText, feeStatusTone } from '../../components/ui/StatusText';

function getNextSessionInfo(days: string[], startTime: string, endTime: string) {
  if (days.length === 0) return { label: 'Unscheduled', detail: 'Awaiting class days' };
  const today = getTodayWeekday();
  if (days.includes(today)) {
    return {
      label: 'Today',
      detail: `${startTime}–${endTime}`,
    };
  }
  const todayIdx = WEEKDAYS.indexOf(today);
  for (let offset = 1; offset <= 7; offset += 1) {
    const candidate = WEEKDAYS[(todayIdx + offset) % 7];
    if (days.includes(candidate)) {
      return {
        label: offset === 1 ? 'Tomorrow' : candidate,
        detail: `${candidate} · ${startTime}–${endTime}`,
      };
    }
  }
  return { label: days[0], detail: `${startTime}–${endTime}` };
}

export function StudentDashboard() {
  const { currentStudent, batches, programs, attendance, fees, weightLogs, settings } = useData();

  const stats = useMemo(() => {
    if (!currentStudent) return null;
    const myAttendance = attendance.filter((a) => a.studentId === currentStudent.id);
    const attendanceSummary = computeAttendanceSummary(myAttendance);

    const myFees = fees.filter((f) => f.studentId === currentStudent.id);
    const monthlyFees = myFees
      .filter((f) => getFeeCategory(f) === 'monthly')
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
    const currentMonthlyFee = monthlyFees[0] ?? null;

    const admissionFee =
      myFees
        .filter((f) => getFeeCategory(f) === 'admission')
        .sort((a, b) => b.dueDate.localeCompare(a.dueDate))[0] ?? null;

    const myWeights = weightLogs.filter((w) => w.studentId === currentStudent.id);
    const weightSummary = computeWeightSummary(myWeights);

    return {
      myAttendance,
      attendanceSummary,
      myFees,
      currentMonthlyFee,
      admissionFee,
      weightSummary,
    };
  }, [currentStudent, attendance, fees, weightLogs]);

  if (!currentStudent || !stats) {
    return (
      <EmptyState
        title="No student information available yet."
        description="Please contact the studio administrator to link your account."
      />
    );
  }

  const batch = batches.find((b) => b.id === currentStudent.batchId);
  const program = batch ? programs.find((p) => p.id === batch.programId) : null;
  const coachingType = currentStudent.classType
    ? `${currentStudent.classType} Yoga`
    : batch
    ? `${batch.mode} Yoga`
    : 'Not assigned';
  const nextSession = batch
    ? getNextSessionInfo(batch.days, batch.startTime, batch.endTime)
    : null;

  const monthlyStatus = stats.currentMonthlyFee
    ? computeFeeStatus(stats.currentMonthlyFee)
    : null;
  const admissionStatus = stats.admissionFee
    ? computeFeeStatus(stats.admissionFee)
    : null;

  const latestWeightMonth = stats.weightSummary.latest
    ? formatMonthYearLabel(getWeightMonthYear(stats.weightSummary.latest))
    : null;
  const prevWeight = stats.weightSummary.previous;
  const weightDelta =
    stats.weightSummary.latest && prevWeight
      ? Number((stats.weightSummary.latest.weightKg - prevWeight.weightKg).toFixed(1))
      : null;

  return (
    <div className="space-y-8">
      {/* Welcome & Profile Summary */}
      <div className="border-b border-[#EAE4D7] pb-6">
        <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Student Portal</p>
        <div className="mt-1 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <h1 className="font-serif text-3xl font-medium text-[#163324]">
              Welcome, {currentStudent.fullName}
            </h1>
            <p className="mt-1 text-sm text-[#5D6B61] break-words">
              {currentStudent.email} · {currentStudent.phone} · Joined{' '}
              {formatDate(currentStudent.joinedDate)}
            </p>
          </div>
          <div className="flex flex-wrap gap-x-6 gap-y-2 text-xs text-[#4F5D53]">
            <div>
              <span className="text-[#6B776E]">Assigned Class: </span>
              <span className="font-medium text-[#163324]">
                {batch ? `${batch.name}${program ? ` (${program.name})` : ''}` : 'Unassigned'}
              </span>
            </div>
            <div>
              <span className="text-[#6B776E]">Coaching Type: </span>
              <span className="font-medium text-[#163324]">{coachingType}</span>
            </div>
          </div>
        </div>
      </div>

      {/* 5 Dashboard Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {/* 1. Upcoming or Today's Class */}
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">
            {nextSession?.label === 'Today' ? "Today's Class" : 'Upcoming Class'}
          </p>
          <p className="mt-2 font-serif text-2xl font-medium text-[#163324]">
            {nextSession ? nextSession.label : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {nextSession ? nextSession.detail : 'No batch assigned'}
          </p>
        </Card>

        {/* 2. Attendance Summary */}
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Attendance Summary</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.attendanceSummary.effectiveDenominator > 0
              ? `${stats.attendanceSummary.percentage}%`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.myAttendance.length > 0
              ? `${stats.attendanceSummary.present} P · ${stats.attendanceSummary.absent} A · ${stats.attendanceSummary.trainerOff} Off`
              : 'No attendance records'}
          </p>
        </Card>

        {/* 3. Current Monthly Fee Status */}
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Current Monthly Fee</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-medium text-[#163324] tabular-nums">
              {stats.currentMonthlyFee
                ? formatCurrency(stats.currentMonthlyFee.amount, settings.currencySymbol)
                : '—'}
            </p>
            {monthlyStatus && (
              <StatusText label={monthlyStatus} tone={feeStatusTone(monthlyStatus)} />
            )}
          </div>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.currentMonthlyFee
              ? `Due ${formatDate(stats.currentMonthlyFee.dueDate)}`
              : 'No monthly fee billed'}
          </p>
        </Card>

        {/* 4. Admission Fee Status */}
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Admission Fee</p>
          <div className="mt-2 flex items-baseline justify-between gap-2">
            <p className="font-mono text-2xl font-medium text-[#163324] tabular-nums">
              {stats.admissionFee
                ? formatCurrency(stats.admissionFee.amount, settings.currencySymbol)
                : '—'}
            </p>
            {admissionStatus && (
              <StatusText label={admissionStatus} tone={feeStatusTone(admissionStatus)} />
            )}
          </div>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.admissionFee
              ? stats.admissionFee.paidDate
                ? `Paid ${formatDate(stats.admissionFee.paidDate)}`
                : `Due ${formatDate(stats.admissionFee.dueDate)}`
              : 'Not billed'}
          </p>
        </Card>

        {/* 5. Latest Recorded Weight (neutral styling) */}
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Latest Recorded Weight</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.weightSummary.latest
              ? `${stats.weightSummary.latest.weightKg.toFixed(1)} kg`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {latestWeightMonth
              ? weightDelta !== null
                ? `${latestWeightMonth} · ${weightDelta > 0 ? `+${weightDelta}` : weightDelta} kg vs prev`
                : latestWeightMonth
              : 'No entry recorded'}
          </p>
        </Card>
      </div>

      {/* Per-Day Attendance Visual Strip (Last 14 Days) */}
      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>My Day-by-Day Attendance (Last 14 Days)</CardTitle>
            <CardDescription>
              Tap any day to see whether you were marked Present, Absent, or Trainer Off.
            </CardDescription>
          </div>
          <Link
            to="/student/attendance"
            className="text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
          >
            Full monthly calendar
          </Link>
        </CardHeader>
        {stats.myAttendance.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No attendance records have been recorded."
              description="Your daily attendance strip will appear once your instructor marks sessions."
            />
          </div>
        ) : (
          <div className="mt-3 space-y-3">
            <AttendanceLegend compact />
            <StudentDailyStrip
              records={stats.myAttendance}
              batches={batches}
              recentDays={14}
            />
          </div>
        )}
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-7">
          <CardHeader>
            <div>
              <CardTitle>Weight Progress</CardTitle>
              <CardDescription>
                Monthly weight entries recorded by {settings.founderName}.
              </CardDescription>
            </div>
            <Link
              to="/student/weight"
              className="text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
            >
              View full log
            </Link>
          </CardHeader>
          <div className="mt-5">
            <WeightTrendChart logs={stats.weightSummary.sorted} heightClass="h-64" />
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-5">
          <CardHeader>
            <div>
              <CardTitle>Recent Fee History</CardTitle>
              <CardDescription>Latest admission and monthly records.</CardDescription>
            </div>
            <Link
              to="/student/fees"
              className="text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
            >
              View all
            </Link>
          </CardHeader>
          {stats.myFees.length === 0 ? (
            <p className="py-10 text-center text-sm text-[#6B776E]">
              No payment records available.
            </p>
          ) : (
            <div className="mt-3 divide-y divide-[#EFEAE0]">
              {[...stats.myFees]
                .sort((a, b) => b.dueDate.localeCompare(a.dueDate))
                .slice(0, 4)
                .map((fee) => {
                  const status = computeFeeStatus(fee);
                  return (
                    <div key={fee.id} className="flex items-center justify-between py-3.5 text-sm">
                      <div>
                        <p className="font-medium text-[#1C261F]">{fee.billingPeriod}</p>
                        <p className="text-xs text-[#6B776E] tabular-nums">
                          {status === 'Paid' && fee.paidDate
                            ? `Paid ${formatDate(fee.paidDate)}`
                            : `Due ${formatDate(fee.dueDate)}`}
                          {fee.dueDateOverridden ? ' · Custom' : ''}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="font-mono text-xs text-[#1C261F] tabular-nums">
                          {formatCurrency(fee.amount, settings.currencySymbol)}
                        </p>
                        <StatusText label={status} tone={feeStatusTone(status)} />
                      </div>
                    </div>
                  );
                })}
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
