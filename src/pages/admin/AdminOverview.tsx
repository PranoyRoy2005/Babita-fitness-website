import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { formatCurrency, formatDate, formatShortDate, todayISO } from '../../lib/format';
import { formatMonthYearLabel, formatOrdinalDay } from '../../lib/fees';
import { computeAttendanceSummary } from '../../lib/attendance';
import { AttendanceLegend, getRecentDaysList } from '../../components/attendance/PerDayAttendance';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';
import { StatusText, feeStatusTone, inquiryTone } from '../../components/ui/StatusText';

const WEEKDAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export function AdminOverview() {
  const { students, batches, attendance, fees, inquiries, settings } = useData();

  const stats = useMemo(() => {
    const todayStr = todayISO();
    const todayDay = WEEKDAY_NAMES[new Date().getDay()];
    const batchModeMap = new Map(batches.map((b) => [b.id, b.mode]));

    const totalStudents = students.length;
    const activeStudents = students.filter((s) => s.status === 'Active').length;
    const personalStudents = students.filter((s) => batchModeMap.get(s.batchId) === 'Personal').length;
    const groupStudents = students.filter((s) => batchModeMap.get(s.batchId) === 'Group').length;
    const unassignedStudents = totalStudents - personalStudents - groupStudents;

    const todaysBatches = batches.filter((b) => b.active && b.days.includes(todayDay));
    const todaysAttendanceRows = attendance.filter((a) => a.date === todayStr);
    const todaysPresent = todaysAttendanceRows.filter((a) => a.status === 'Present').length;

    const summary = computeAttendanceSummary(attendance);
    const totalPresent = summary.present;
    const totalAbsent = summary.absent;
    const totalTrainerOff = summary.trainerOff;
    const attendanceRate = summary.percentage;

    const pendingFeesList = fees.filter((f) => f.status === 'Pending');
    const overdueFeesList = fees.filter((f) => f.status === 'Overdue');
    const pendingAmount = pendingFeesList.reduce((sum, f) => sum + f.amount, 0);
    const overdueAmount = overdueFeesList.reduce((sum, f) => sum + f.amount, 0);

    const newInquiries = inquiries.filter((i) => i.inquiry_status === 'New').length;

    const todaysAbsent = todaysAttendanceRows.filter((a) => a.status === 'Absent').length;
    const todaysOff = todaysAttendanceRows.filter((a) => a.status === 'Trainer Off').length;

    return {
      totalStudents,
      activeStudents,
      personalStudents,
      groupStudents,
      unassignedStudents,
      todaysBatchesCount: todaysBatches.length,
      todaysClassesNames: todaysBatches.map((b) => b.name),
      todaysAttendanceTotal: todaysAttendanceRows.length,
      todaysPresent,
      todaysAbsent,
      todaysOff,
      totalPresent,
      totalAbsent,
      totalTrainerOff,
      attendanceRate,
      pendingCount: pendingFeesList.length,
      pendingAmount,
      overdueCount: overdueFeesList.length,
      overdueAmount,
      newInquiries,
      todayDay,
    };
  }, [students, batches, attendance, fees, inquiries]);

  const classDistributionData = useMemo(() => {
    const items = [
      { name: 'Group Yoga', value: stats.groupStudents, color: '#1B3B2B' },
      { name: 'Personal Yoga', value: stats.personalStudents, color: '#6E8F72' },
    ];
    if (stats.unassignedStudents > 0) {
      items.push({ name: 'Unassigned', value: stats.unassignedStudents, color: '#C8BFA9' });
    }
    return items.filter((i) => i.value > 0);
  }, [stats.groupStudents, stats.personalStudents, stats.unassignedStudents]);

  const monthlyFeeData = useMemo(() => {
    const grouped = new Map<
      string,
      { key: string; period: string; collected: number; pending: number; overdue: number }
    >();
    fees.forEach((f) => {
      const key = f.monthYear || f.dueDate.slice(0, 7);
      const label = key
        ? `${formatMonthYearLabel(key).slice(0, 3)} ${key.slice(2, 4)}`
        : f.billingPeriod;
      const row = grouped.get(key) ?? { key, period: label, collected: 0, pending: 0, overdue: 0 };
      if (f.status === 'Paid') row.collected += f.amount;
      else if (f.status === 'Overdue') row.overdue += f.amount;
      else row.pending += f.amount;
      grouped.set(key, row);
    });
    return Array.from(grouped.values()).sort((a, b) => a.key.localeCompare(b.key));
  }, [fees]);

  const attendanceOverviewData = useMemo(
    () => [
      { name: 'Present', count: stats.totalPresent, color: '#1F5135' },
      { name: 'Absent', count: stats.totalAbsent, color: '#8F2D27' },
      { name: 'Trainer Off', count: stats.totalTrainerOff, color: '#8A918C' },
    ],
    [stats.totalPresent, stats.totalAbsent, stats.totalTrainerOff]
  );

  const dailyAttendanceData = useMemo(() => {
    const days = getRecentDaysList(14);
    const byDate = new Map<string, { present: number; absent: number; off: number }>();
    for (const d of days) byDate.set(d.date, { present: 0, absent: 0, off: 0 });
    for (const rec of attendance) {
      const bucket = byDate.get(rec.date);
      if (!bucket) continue;
      if (rec.status === 'Present') bucket.present += 1;
      else if (rec.status === 'Absent') bucket.absent += 1;
      else bucket.off += 1;
    }
    return days.map((d) => {
      const b = byDate.get(d.date)!;
      return {
        date: d.date,
        label: `${d.dayNum} ${d.weekdayShort.slice(0, 2)}`,
        present: b.present,
        absent: b.absent,
        off: b.off,
      };
    });
  }, [attendance]);

  const recentRegistrations = useMemo(
    () => [...students].sort((a, b) => b.joinedDate.localeCompare(a.joinedDate)).slice(0, 5),
    [students]
  );

  const recentPayments = useMemo(() => {
    return [...fees]
      .sort((a, b) => {
        const dateA = a.paidDate ?? a.dueDate;
        const dateB = b.paidDate ?? b.dueDate;
        return dateB.localeCompare(dateA);
      })
      .slice(0, 5);
  }, [fees]);

  const recentInquiries = useMemo(
    () => [...inquiries].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5),
    [inquiries]
  );

  const batchModeMap = useMemo(() => new Map(batches.map((b) => [b.id, b])), [batches]);
  const studentMap = useMemo(() => new Map(students.map((s) => [s.id, s])), [students]);

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Admin Overview</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Welcome back, {settings.founderName.split(' ')[0]}
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Live coaching metrics across students, batches, attendance, tuition, and admissions.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-4 text-xs">
          <Link
            to="/admin/attendance"
            className="font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
          >
            Mark Attendance
          </Link>
          <Link
            to="/admin/fees"
            className="font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
          >
            Manage Fees
          </Link>
          <Link
            to="/admin/students"
            className="font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
          >
            Add Student
          </Link>
        </div>
      </div>

      {/* 9 Statistical Cards (Balanced 3 × 3 Grid) */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Total Students</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.totalStudents}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">Registered coaching profiles</p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Active Students</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#1F5135] tabular-nums">
            {stats.activeStudents}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.totalStudents > 0
              ? `${Math.round((stats.activeStudents / stats.totalStudents) * 100)}% of total roster`
              : 'No students enrolled yet'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Personal Yoga Students</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.personalStudents}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">Assigned to 1-on-1 sessions</p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Group Yoga Students</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.groupStudents}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">Enrolled in structured batches</p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Today&apos;s Classes ({stats.todayDay})</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.todaysBatchesCount}
          </p>
          <p className="mt-1 truncate text-xs text-[#6B776E]">
            {stats.todaysClassesNames.length > 0
              ? stats.todaysClassesNames.join(', ')
              : 'No active batches scheduled today'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Today&apos;s Attendance</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.todaysAttendanceTotal > 0
              ? `${stats.todaysPresent} P · ${stats.todaysAbsent} A`
              : '0 logged'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.todaysOff > 0
              ? `${stats.todaysOff} trainer off · ${stats.attendanceRate}% overall`
              : attendance.length > 0
              ? `${stats.attendanceRate}% overall attendance rate`
              : 'No attendance records have been recorded.'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Pending Fees</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#8C5B18] tabular-nums">
            {formatCurrency(stats.pendingAmount, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.pendingCount} upcoming unpaid {stats.pendingCount === 1 ? 'record' : 'records'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Overdue Fees</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#8F2D27] tabular-nums">
            {formatCurrency(stats.overdueAmount, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {stats.overdueCount} past due {stats.overdueCount === 1 ? 'record' : 'records'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">New Inquiries</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {stats.newInquiries}
          </p>
          <p className="mt-1 text-xs text-[#6B776E] tabular-nums">
            {inquiries.length} total applications received
          </p>
        </Card>
      </div>

      {/* Analytics Charts Row */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Monthly Fee Collection */}
        <Card padding="md" className="lg:col-span-6">
          <CardHeader>
            <div>
              <CardTitle>Monthly Fee Collection</CardTitle>
              <CardDescription>
                Collected, pending, and overdue amounts grouped by billing month.
              </CardDescription>
            </div>
            <Link
              to="/admin/fees"
              className="text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
            >
              View ledger
            </Link>
          </CardHeader>
          {monthlyFeeData.length === 0 ? (
            <EmptyState
              title="No payment records available."
              description="Monthly fee records will appear here once added."
            />
          ) : (
            <div className="mt-5 h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyFeeData} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D7" vertical={false} />
                  <XAxis
                    dataKey="period"
                    tick={{ fill: '#5D6B61', fontSize: 12 }}
                    axisLine={{ stroke: '#E3DDD0' }}
                    tickLine={false}
                  />
                  <YAxis
                    tick={{ fill: '#5D6B61', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                    tickFormatter={(v) => `${settings.currencySymbol}${v}`}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FDFCF9',
                      border: '1px solid #DFD7C6',
                      borderRadius: '2px',
                      fontSize: '12px',
                    }}
                    formatter={(value) => formatCurrency(Number(value), settings.currencySymbol)}
                  />
                  <Bar dataKey="collected" name="Collected" fill="#1B3B2B" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="pending" name="Pending" fill="#C79F65" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="overdue" name="Overdue" fill="#A34842" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>

        {/* Student Distribution by Class Type */}
        <Card padding="md" className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Class Type Split</CardTitle>
              <CardDescription>Students by coaching format.</CardDescription>
            </div>
          </CardHeader>
          {classDistributionData.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#6B776E]">
              No student information available yet.
            </p>
          ) : (
            <div className="mt-4 flex flex-col items-center gap-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={classDistributionData}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      innerRadius={44}
                      outerRadius={68}
                      paddingAngle={2}
                      stroke="none"
                    >
                      {classDistributionData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FDFCF9',
                        border: '1px solid #DFD7C6',
                        borderRadius: '2px',
                        fontSize: '12px',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="w-full space-y-2 border-t border-[#EFEAE0] pt-3">
                {classDistributionData.map((item) => {
                  const pct =
                    stats.totalStudents > 0
                      ? Math.round((item.value / stats.totalStudents) * 100)
                      : 0;
                  return (
                    <div key={item.name} className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-2 text-[#3A473E]">
                        <span
                          className="h-2.5 w-2.5 rounded-sm shrink-0"
                          style={{ backgroundColor: item.color }}
                        />
                        {item.name}
                      </span>
                      <span className="font-mono text-[#163324] tabular-nums">
                        {item.value} ({pct}%)
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </Card>

        {/* Attendance Overview */}
        <Card padding="md" className="lg:col-span-3">
          <CardHeader>
            <div>
              <CardTitle>Attendance Overview</CardTitle>
              <CardDescription>Cumulative session records.</CardDescription>
            </div>
          </CardHeader>
          {attendance.length === 0 ? (
            <p className="py-16 text-center text-xs text-[#6B776E]">
              No attendance records have been recorded.
            </p>
          ) : (
            <div className="mt-4 flex flex-col gap-4">
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={attendanceOverviewData}
                    margin={{ top: 8, right: 8, left: -24, bottom: 0 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D7" vertical={false} />
                    <XAxis
                      dataKey="name"
                      tick={{ fill: '#5D6B61', fontSize: 11 }}
                      axisLine={{ stroke: '#E3DDD0' }}
                      tickLine={false}
                    />
                    <YAxis
                      allowDecimals={false}
                      tick={{ fill: '#5D6B61', fontSize: 11 }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#FDFCF9',
                        border: '1px solid #DFD7C6',
                        borderRadius: '2px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="count" name="Sessions" radius={[2, 2, 0, 0]}>
                      {attendanceOverviewData.map((entry) => (
                        <Cell key={entry.name} fill={entry.color} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="flex items-center justify-between border-t border-[#EFEAE0] pt-3 text-xs">
                <span className="text-[#5D6B61]">Consistency rate</span>
                <span className="font-mono font-medium text-[#1F5135] tabular-nums">
                  {stats.attendanceRate}%
                </span>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Per-Day Attendance (Last 14 Days) */}
      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Per-Day Attendance (Last 14 Days)</CardTitle>
            <CardDescription>
              Daily count of students marked Present, Absent, or Trainer Off across all batches.
            </CardDescription>
          </div>
          <Link
            to="/admin/attendance"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
          >
            Open daily matrix
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </CardHeader>
        {attendance.length === 0 ? (
          <div className="mt-4">
            <EmptyState
              title="No attendance records have been recorded."
              description="Daily attendance bars will appear here once sessions are logged."
            />
          </div>
        ) : (
          <>
            <div className="mt-3">
              <AttendanceLegend compact />
            </div>
            <div className="mt-4 h-56 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={dailyAttendanceData} margin={{ top: 8, right: 8, left: -20, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D7" vertical={false} />
                  <XAxis
                    dataKey="label"
                    tick={{ fill: '#5D6B61', fontSize: 11 }}
                    axisLine={{ stroke: '#E3DDD0' }}
                    tickLine={false}
                  />
                  <YAxis
                    allowDecimals={false}
                    tick={{ fill: '#5D6B61', fontSize: 11 }}
                    axisLine={false}
                    tickLine={false}
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#FDFCF9',
                      border: '1px solid #DFD7C6',
                      borderRadius: '2px',
                      fontSize: '12px',
                    }}
                  />
                  <Bar dataKey="present" name="Present" stackId="daily" fill="#1F5135" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="absent" name="Absent" stackId="daily" fill="#A34842" radius={[0, 0, 0, 0]} />
                  <Bar dataKey="off" name="Trainer Off" stackId="daily" fill="#9FA6A1" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </Card>

      {/* Recent Registrations + Recent Payments */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card padding="none">
          <div className="flex items-center justify-between gap-4 border-b border-[#EAE4D7] px-6 py-4">
            <div>
              <h2 className="font-serif text-lg font-medium text-[#163324]">
                Recent Student Registrations
              </h2>
              <p className="text-xs text-[#5D6B61]">Latest profiles added by the administrator.</p>
            </div>
            <Link
              to="/admin/students"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentRegistrations.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-[#6B776E]">
              No student information available yet.
            </p>
          ) : (
            <div className="divide-y divide-[#EFEAE0]">
              {recentRegistrations.map((student) => {
                const batch = batchModeMap.get(student.batchId);
                return (
                  <div
                    key={student.id}
                    className="flex items-center justify-between gap-4 px-6 py-3.5 text-sm hover:bg-[#FAF8F3]/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#1C261F]">{student.fullName}</p>
                      <p className="truncate text-xs text-[#6B776E]">
                        {batch ? `${batch.mode} · ${batch.name}` : 'Unassigned'} · Due{' '}
                        {formatOrdinalDay(student.feeDueDay)}
                      </p>
                    </div>
                    <span className="shrink-0 font-mono text-xs text-[#5D6B61] tabular-nums">
                      {formatDate(student.joinedDate)}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <Card padding="none">
          <div className="flex items-center justify-between gap-4 border-b border-[#EAE4D7] px-6 py-4">
            <div>
              <h2 className="font-serif text-lg font-medium text-[#163324]">
                Recent Payment Updates
              </h2>
              <p className="text-xs text-[#5D6B61]">Latest settlements and due status updates.</p>
            </div>
            <Link
              to="/admin/fees"
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
            >
              View all
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
          {recentPayments.length === 0 ? (
            <p className="px-6 py-10 text-center text-sm text-[#6B776E]">
              No payment records available.
            </p>
          ) : (
            <div className="divide-y divide-[#EFEAE0]">
              {recentPayments.map((fee) => {
                const student = studentMap.get(fee.studentId);
                return (
                  <div
                    key={fee.id}
                    className="flex items-center justify-between gap-4 px-6 py-3.5 text-sm hover:bg-[#FAF8F3]/70"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-medium text-[#1C261F]">
                        {student?.fullName ?? 'Student'}
                      </p>
                      <p className="truncate text-xs text-[#6B776E] tabular-nums">
                        {fee.billingPeriod} · Due {formatDate(fee.dueDate)}
                        {fee.paidDate ? ` · Paid ${formatDate(fee.paidDate)}` : ''}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="font-mono text-xs text-[#1C261F] tabular-nums">
                        {formatCurrency(fee.amount, settings.currencySymbol)}
                      </p>
                      <StatusText label={fee.status} tone={feeStatusTone(fee.status)} />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>
      </div>

      {/* Recent Coaching Inquiries */}
      <Card padding="none">
        <div className="flex items-center justify-between gap-4 border-b border-[#EAE4D7] px-6 py-4">
          <div>
            <h2 className="font-serif text-lg font-medium text-[#163324]">
              Recent Coaching Inquiries
            </h2>
            <p className="text-xs text-[#5D6B61]">
              Applications submitted from the public website.
            </p>
          </div>
          <Link
            to="/admin/inquiries"
            className="inline-flex items-center gap-1 text-xs font-medium text-[#1B3B2B] hover:underline whitespace-nowrap"
          >
            View all
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>
        {recentInquiries.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[#6B776E]">
            No new applications received.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-6 py-3 font-medium">Applicant</th>
                  <th className="px-6 py-3 font-medium">Program</th>
                  <th className="px-6 py-3 font-medium">Submitted</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {recentInquiries.map((inq) => (
                  <tr key={inq.id} className="hover:bg-[#FAF8F3]/70">
                    <td className="px-6 py-3.5">
                      <p className="font-medium text-[#1C261F]">{inq.full_name}</p>
                      <p className="text-xs text-[#6B776E] tabular-nums">
                        {inq.email || inq.phone_number}
                      </p>
                    </td>
                    <td className="px-6 py-3.5 text-[#3A473E]">{inq.preferred_class_type}</td>
                    <td className="px-6 py-3.5 font-mono text-xs text-[#5D6B61] tabular-nums">
                      {formatShortDate(inq.created_at)}
                    </td>
                    <td className="px-6 py-3.5">
                      <StatusText
                        label={inq.inquiry_status}
                        tone={inquiryTone(inq.inquiry_status)}
                      />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
