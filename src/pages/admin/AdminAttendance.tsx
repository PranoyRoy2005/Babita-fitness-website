import { useEffect, useMemo, useState } from 'react';
import { CalendarDays, CheckCheck, Coffee, LayoutGrid, Save, Users } from 'lucide-react';
import { useData } from '../../store/DataContext';
import type { AttendanceStatus, Student } from '../../types';
import {
  TRAINER_OFF_REASONS,
  computeAttendanceSummary,
  formatMonthYearFromDate,
  shiftMonthYear,
  toDbAttendanceStatus,
} from '../../lib/attendance';
import { attendanceService } from '../../lib/supabase/services';
import { formatDate, todayISO } from '../../lib/format';
import { AttendanceCalendar } from '../../components/attendance/AttendanceCalendar';
import { AttendanceIcon, StudioDailyMatrix } from '../../components/attendance/PerDayAttendance';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { EmptyState } from '../../components/ui/States';
import { StatusText, attendanceTone } from '../../components/ui/StatusText';
import { useToast } from '../../components/ui/Toast';

type AdminAttendanceTab = 'register' | 'trainer-off' | 'calendar';

const SESSION_OPTIONS = [
  'Regular Batch Session',
  'Morning Session',
  'Evening Session',
  'Personal Coaching Session',
  'Weekend Special Session',
  'Makeup / Extra Class',
] as const;

export function AdminAttendance() {
  const {
    batches,
    students,
    attendance,
    isLiveAuth,
    refreshData,
    saveBatchAttendance,
    markTrainerDayOff,
  } = useData();
  const { notify } = useToast();

  const [tab, setTab] = useState<AdminAttendanceTab>('register');

  // Daily Register state
  const [selectedBatchId, setSelectedBatchId] = useState(batches[0]?.id ?? '');
  const [date, setDate] = useState(todayISO());
  const [sessionLabel, setSessionLabel] = useState<string>('Regular Batch Session');
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<Record<string, { status: AttendanceStatus; note: string }>>({});

  // Trainer Day Off state
  const [offDate, setOffDate] = useState(todayISO());
  const [offScope, setOffScope] = useState<'batch' | 'all'>('all');
  const [offBatchId, setOffBatchId] = useState(batches[0]?.id ?? '');
  const [offReason, setOffReason] = useState<string>(TRAINER_OFF_REASONS[0]);
  const [offCustomNote, setOffCustomNote] = useState('');
  const [confirmOffOpen, setConfirmOffOpen] = useState(false);

  // Monthly Calendar & Report state
  const initialMonth = useMemo(() => {
    const thisMonth = formatMonthYearFromDate(new Date());
    if (attendance.some((a) => a.date.startsWith(thisMonth))) return thisMonth;
    const latest = [...attendance].sort((a, b) => b.date.localeCompare(a.date))[0];
    return latest ? latest.date.slice(0, 7) : thisMonth;
  }, [attendance]);

  const [reportMonth, setReportMonth] = useState<string>(initialMonth);
  const [selectedStudentId, setSelectedStudentId] = useState<string>(students[0]?.id ?? '');
  const [reportViewMode, setReportViewMode] = useState<'matrix' | 'calendar'>('matrix');
  const [savingCellKey, setSavingCellKey] = useState<string | null>(null);

  useEffect(() => {
    if (!selectedBatchId && batches.length > 0) {
      setSelectedBatchId(batches[0].id);
    } else if (selectedBatchId && !batches.some((b) => b.id === selectedBatchId)) {
      setSelectedBatchId(batches[0]?.id ?? '');
    }
    if (!offBatchId && batches.length > 0) {
      setOffBatchId(batches[0].id);
    } else if (offBatchId && !batches.some((b) => b.id === offBatchId)) {
      setOffBatchId(batches[0]?.id ?? '');
    }
  }, [batches, selectedBatchId, offBatchId]);

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(students[0].id);
    } else if (selectedStudentId && !students.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(students[0]?.id ?? '');
    }
  }, [students, selectedStudentId]);

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === selectedBatchId) ?? null,
    [batches, selectedBatchId]
  );

  const batchStudents = useMemo(
    () => students.filter((s) => s.batchId === selectedBatchId && s.status !== 'Inactive'),
    [students, selectedBatchId]
  );

  const existingForSelection = useMemo(
    () => attendance.filter((a) => a.batchId === selectedBatchId && a.date === date),
    [attendance, selectedBatchId, date]
  );

  const hasExistingRegister = existingForSelection.length > 0;

  useEffect(() => {
    const next: Record<string, { status: AttendanceStatus; note: string }> = {};
    batchStudents.forEach((student) => {
      const existing = attendance.find(
        (a) => a.batchId === selectedBatchId && a.date === date && a.studentId === student.id
      );
      next[student.id] = {
        status: existing?.status ?? 'Present',
        note: existing?.note ?? '',
      };
    });
    setDraft(next);
    if (existingForSelection[0]?.sessionLabel) {
      setSessionLabel(existingForSelection[0].sessionLabel);
    }
  }, [selectedBatchId, date, batchStudents, attendance, existingForSelection]);

  const draftSummary = useMemo(() => {
    const items = batchStudents.map((s) => ({
      status: draft[s.id]?.status ?? ('Present' as AttendanceStatus),
    }));
    return computeAttendanceSummary(items);
  }, [batchStudents, draft]);

  const setBulkStatus = (status: AttendanceStatus, defaultNote?: string) => {
    setDraft((prev) => {
      const next = { ...prev };
      batchStudents.forEach((s) => {
        const currentNote = prev[s.id]?.note ?? '';
        next[s.id] = {
          status,
          note: defaultNote && !currentNote ? defaultNote : currentNote,
        };
      });
      return next;
    });
  };

  const handleSaveRegister = async () => {
    if (batchStudents.length === 0 || !selectedBatchId) return;
    setSaving(true);
    try {
      const entries = batchStudents.map((s) => ({
        studentId: s.id,
        status: draft[s.id]?.status ?? ('Present' as AttendanceStatus),
        note: draft[s.id]?.note ?? '',
      }));

      if (isLiveAuth) {
        const res = await attendanceService.markBatchBulk(
          entries.map((e) => ({
            student_id: e.studentId,
            batch_id: selectedBatchId,
            date,
            status: toDbAttendanceStatus(e.status),
            note: e.note.trim() || null,
          }))
        );
        if (res.error) {
          notify('Save failed', res.error, 'error');
          return;
        }
        await refreshData();
      } else {
        const resolvedSession = selectedBatch
          ? `${sessionLabel} (${selectedBatch.startTime}–${selectedBatch.endTime})`
          : sessionLabel;
        saveBatchAttendance(selectedBatchId, date, entries, resolvedSession);
      }
      notify(
        hasExistingRegister ? 'Attendance updated' : 'Attendance saved',
        `${selectedBatch?.name ?? 'Batch'} saved for ${formatDate(date)} (${draftSummary.present} present, ${draftSummary.absent} absent, ${draftSummary.trainerOff} trainer off).`
      );
    } finally {
      setSaving(false);
    }
  };

  // Trainer Day Off preview
  const offPreview = useMemo(() => {
    const targetBatchIds =
      offScope === 'all'
        ? batches.filter((b) => b.active).map((b) => b.id)
        : offBatchId
        ? [offBatchId]
        : [];
    const targetSet = new Set(targetBatchIds);
    const affectedStudents = students.filter(
      (s) => s.status !== 'Inactive' && targetSet.has(s.batchId)
    );
    const existingCount = attendance.filter(
      (a) => a.date === offDate && targetSet.has(a.batchId)
    ).length;
    return {
      batchesCount: new Set(affectedStudents.map((s) => s.batchId)).size,
      targetBatchesCount: targetBatchIds.length,
      students: affectedStudents,
      existingCount,
    };
  }, [batches, students, attendance, offScope, offBatchId, offDate]);

  const handleConfirmTrainerOff = async () => {
    const combinedNote = [offReason.trim(), offCustomNote.trim()].filter(Boolean).join(' — ');
    if (isLiveAuth && offPreview.students.length > 0) {
      const res = await attendanceService.markBatchBulk(
        offPreview.students.map((s) => ({
          student_id: s.id,
          batch_id: s.batchId,
          date: offDate,
          status: 'trainer_off' as const,
          note: combinedNote || 'Trainer Day Off',
        }))
      );
      if (res.error) {
        notify('Could not record holiday', res.error, 'error');
        return;
      }
      await refreshData();
      setOffCustomNote('');
      notify(
        'Trainer Day Off recorded',
        `${offPreview.students.length} student(s) across ${offPreview.batchesCount} batch(es) marked Trainer Off for ${formatDate(offDate)}. No absences were added.`
      );
      return;
    }

    const result = markTrainerDayOff({
      date: offDate,
      scope: offScope,
      batchId: offScope === 'batch' ? offBatchId : undefined,
      reason: offReason,
      customNote: offCustomNote,
    });
    setOffCustomNote('');
    notify(
      'Trainer Day Off recorded',
      `${result.count} student(s) across ${result.batchesAffected} batch(es) marked Trainer Off for ${formatDate(offDate)}. No absences were added.`
    );
  };

  // Grouped history of Trainer-Off events
  const trainerOffHistory = useMemo(() => {
    const map = new Map<
      string,
      { date: string; batchId: string; count: number; note: string }
    >();
    for (const rec of attendance) {
      if (rec.status !== 'Trainer Off') continue;
      const key = `${rec.date}::${rec.batchId}`;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
        if (!existing.note && rec.note) existing.note = rec.note;
      } else {
        map.set(key, {
          date: rec.date,
          batchId: rec.batchId,
          count: 1,
          note: rec.note ?? 'Trainer Day Off',
        });
      }
    }
    return Array.from(map.values()).sort((a, b) => b.date.localeCompare(a.date));
  }, [attendance]);

  // Monthly report calculations
  const monthRecords = useMemo(
    () => attendance.filter((a) => a.date.startsWith(reportMonth)),
    [attendance, reportMonth]
  );

  const selectedStudent = useMemo(
    () => students.find((s) => s.id === selectedStudentId) ?? students[0] ?? null,
    [students, selectedStudentId]
  );

  const selectedStudentMonthRecords = useMemo(
    () =>
      selectedStudent
        ? monthRecords
            .filter((a) => a.studentId === selectedStudent.id)
            .sort((a, b) => b.date.localeCompare(a.date))
        : [],
    [monthRecords, selectedStudent]
  );

  const selectedStudentSummary = useMemo(
    () => computeAttendanceSummary(selectedStudentMonthRecords),
    [selectedStudentMonthRecords]
  );

  const monthlyStudentRows = useMemo(() => {
    return students
      .map((student) => {
        const recs = monthRecords.filter((r) => r.studentId === student.id);
        const batch = batches.find((b) => b.id === student.batchId);
        return {
          student,
          batch,
          summary: computeAttendanceSummary(recs),
        };
      })
      .sort((a, b) => a.student.fullName.localeCompare(b.student.fullName));
  }, [students, batches, monthRecords]);

  const recentLogs = useMemo(
    () =>
      [...attendance]
        .filter((a) => a.batchId === selectedBatchId)
        .sort((a, b) => b.date.localeCompare(a.date))
        .slice(0, 12),
    [attendance, selectedBatchId]
  );

  const handleCycleMatrixCell = async (
    student: Student,
    cellDate: string,
    nextStatus: AttendanceStatus
  ) => {
    if (!student.batchId) return;
    const key = `${student.id}::${cellDate}`;
    setSavingCellKey(key);
    try {
      const existing = attendance.find(
        (a) => a.studentId === student.id && a.batchId === student.batchId && a.date === cellDate
      );
      if (isLiveAuth) {
        const res = await attendanceService.mark({
          student_id: student.id,
          batch_id: student.batchId,
          date: cellDate,
          status: toDbAttendanceStatus(nextStatus),
          note: existing?.note ?? null,
        });
        if (res.error) {
          notify('Update failed', res.error, 'error');
          return;
        }
        await refreshData();
      } else {
        saveBatchAttendance(student.batchId, cellDate, [
          {
            studentId: student.id,
            status: nextStatus,
            note: existing?.note ?? '',
          },
        ]);
      }
      notify(
        'Attendance updated',
        `${student.fullName} marked ${nextStatus} on ${formatDate(cellDate)}.`
      );
    } finally {
      setSavingCellKey(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">
            Attendance &amp; Class Holidays
          </p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Daily Class Register
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Record daily attendance, mark trainer holidays fairly, and track monthly consistency.
          </p>
        </div>

        {tab === 'register' && (
          <Button
            leftIcon={<Save className="h-4 w-4" />}
            onClick={handleSaveRegister}
            disabled={batchStudents.length === 0 || saving}
          >
            {saving
              ? 'Saving...'
              : hasExistingRegister
              ? 'Update Attendance'
              : 'Save Attendance'}
          </Button>
        )}
      </div>

      {/* Tabs */}
      <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit max-w-full">
        {(
          [
            { id: 'register', label: 'Daily Register', icon: CheckCheck },
            { id: 'trainer-off', label: 'Trainer Day Off', icon: Coffee },
            { id: 'calendar', label: 'Monthly Calendar & Report', icon: CalendarDays },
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

      {/* TAB 1: DAILY REGISTER */}
      {tab === 'register' && (
        <div className="space-y-6">
          <Card padding="md">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <div className="space-y-1.5">
                <label htmlFor="att-date" className="block text-xs font-medium text-[#3A473E]">
                  Date
                </label>
                <input
                  id="att-date"
                  type="date"
                  value={date}
                  onChange={(e) => setDate(e.target.value)}
                  className="w-full min-h-[42px] rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-sm text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none tabular-nums"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="att-batch" className="block text-xs font-medium text-[#3A473E]">
                  Yoga batch
                </label>
                <select
                  id="att-batch"
                  value={selectedBatchId}
                  onChange={(e) => setSelectedBatchId(e.target.value)}
                  className="w-full min-h-[42px] rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-sm text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none"
                >
                  {batches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name} ({b.startTime}–{b.endTime})
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="att-session" className="block text-xs font-medium text-[#3A473E]">
                  Class session
                </label>
                <select
                  id="att-session"
                  value={sessionLabel}
                  onChange={(e) => setSessionLabel(e.target.value)}
                  className="w-full min-h-[42px] rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-sm text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none"
                >
                  {SESSION_OPTIONS.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {batchStudents.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 border-t border-[#ECE6DA] pt-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#5D6B61] tabular-nums">
                  <span className="font-medium text-[#163324]">
                    {hasExistingRegister
                      ? 'Editing existing attendance'
                      : 'New register entry'}
                  </span>
                  <span>
                    <strong className="text-[#1F5135]">{draftSummary.present}</strong> Present
                  </span>
                  <span>
                    <strong className="text-[#8F2D27]">{draftSummary.absent}</strong> Absent
                  </span>
                  <span>
                    <strong className="text-[#5D6B61]">{draftSummary.trainerOff}</strong> Trainer Off
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-[#6B776E]">Bulk mark:</span>
                  <button
                    type="button"
                    onClick={() => setBulkStatus('Present')}
                    className="rounded-sm border border-[#B6D1BF] bg-[#E5F1E9] px-2.5 py-1 text-xs font-medium text-[#1A4B2F] hover:bg-[#D5E9DB] cursor-pointer"
                  >
                    All Present
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkStatus('Absent')}
                    className="rounded-sm border border-[#E2BCB8] bg-[#F7E5E3] px-2.5 py-1 text-xs font-medium text-[#8A2B25] hover:bg-[#F0D6D3] cursor-pointer"
                  >
                    All Absent
                  </button>
                  <button
                    type="button"
                    onClick={() => setBulkStatus('Trainer Off', 'Studio Holiday')}
                    className="rounded-sm border border-[#CFCFC9] bg-[#ECEBE6] px-2.5 py-1 text-xs font-medium text-[#4C544F] hover:bg-[#DFDED8] cursor-pointer"
                  >
                    All Trainer Off
                  </button>
                </div>
              </div>
            )}
          </Card>

          {batchStudents.length === 0 ? (
            <EmptyState
              title="No active students enrolled in this batch"
              description="Assign students from Student Management or Classes & Batches to start taking attendance."
            />
          ) : (
            <Card padding="none">
              <div className="divide-y divide-[#EFEAE0]">
                {batchStudents.map((student) => {
                  const current = draft[student.id] ?? { status: 'Present', note: '' };
                  const rowTint =
                    current.status === 'Present'
                      ? 'bg-[#F8FBF9]'
                      : current.status === 'Absent'
                      ? 'bg-[#FCF7F6]'
                      : 'bg-[#F7F7F4]';
                  return (
                    <div
                      key={student.id}
                      className={`flex flex-col gap-3 px-6 py-4 transition-colors lg:flex-row lg:items-center lg:justify-between ${rowTint}`}
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-[#1C261F]">{student.fullName}</p>
                        <p className="text-xs text-[#6B776E]">
                          {student.classType ?? selectedBatch?.mode ?? 'Group'} Yoga ·{' '}
                          {student.phone}
                        </p>
                      </div>

                      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                        <div className="inline-flex rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1">
                          {(['Present', 'Absent', 'Trainer Off'] as AttendanceStatus[]).map(
                            (st) => {
                              const isSelected = current.status === st;
                              const activeStyle =
                                st === 'Present'
                                  ? 'bg-[#1F5135] text-[#FDFCF9]'
                                  : st === 'Absent'
                                  ? 'bg-[#8F2D27] text-[#FDFCF9]'
                                  : 'bg-[#68706B] text-[#FDFCF9]';
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() =>
                                    setDraft((prev) => ({
                                      ...prev,
                                      [student.id]: { ...current, status: st },
                                    }))
                                  }
                                  className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                                    isSelected
                                      ? activeStyle
                                      : 'text-[#526056] hover:text-[#163324]'
                                  }`}
                                >
                                  <AttendanceIcon status={st} className="h-3 w-3 shrink-0" />
                                  {st}
                                </button>
                              );
                            }
                          )}
                        </div>

                        <input
                          type="text"
                          value={current.note}
                          onChange={(e) =>
                            setDraft((prev) => ({
                              ...prev,
                              [student.id]: { ...current, note: e.target.value },
                            }))
                          }
                          placeholder={
                            current.status === 'Trainer Off'
                              ? 'Holiday / leave reason'
                              : 'Optional note'
                          }
                          className="w-full sm:w-48 rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-1.5 text-xs text-[#1C261F] placeholder:text-[#8A948D] focus:border-[#1B3B2B] focus:outline-none"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}

          {/* Recent history for selected batch */}
          <Card padding="none">
            <div className="border-b border-[#EAE4D7] px-6 py-4">
              <h2 className="font-serif text-lg font-medium text-[#163324]">
                Recent Entries — {selectedBatch?.name ?? 'Batch'}
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                  <tr>
                    <th className="px-6 py-3 font-medium">Date</th>
                    <th className="px-6 py-3 font-medium">Student</th>
                    <th className="px-6 py-3 font-medium">Status</th>
                    <th className="px-6 py-3 font-medium">Note / Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {recentLogs.map((log) => {
                    const student = students.find((s) => s.id === log.studentId);
                    return (
                      <tr key={log.id}>
                        <td className="px-6 py-3 font-mono text-xs text-[#5D6B61] tabular-nums">
                          {formatDate(log.date)}
                        </td>
                        <td className="px-6 py-3 text-[#1C261F]">
                          {student?.fullName ?? 'Student'}
                        </td>
                        <td className="px-6 py-3">
                          <StatusText label={log.status} tone={attendanceTone(log.status)} />
                        </td>
                        <td className="px-6 py-3 text-xs text-[#6B776E]">{log.note || '—'}</td>
                      </tr>
                    );
                  })}
                  {recentLogs.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-6 py-6 text-center text-xs text-[#6B776E]">
                        No attendance records have been recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 2: TRAINER DAY OFF */}
      {tab === 'trainer-off' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <Card padding="lg" className="lg:col-span-6 space-y-5">
            <div>
              <h2 className="font-serif text-2xl font-medium text-[#163324]">Trainer Day Off</h2>
              <p className="mt-1 text-sm text-[#5D6B61]">
                Mark a single batch or all active classes off for a date. Enrolled students are
                automatically marked <strong>Trainer Off</strong> — never absent — and these days
                are excluded from attendance percentages.
              </p>
            </div>

            <div className="space-y-4">
              <Input
                label="Holiday / Day-off date"
                type="date"
                required
                value={offDate}
                onChange={(e) => setOffDate(e.target.value)}
              />

              <div className="space-y-1.5">
                <p className="text-xs font-medium text-[#3A473E]">Scope *</p>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setOffScope('all')}
                    className={`rounded-sm border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                      offScope === 'all'
                        ? 'border-[#1B3B2B] bg-[#F2F6F3] text-[#163324] font-medium'
                        : 'border-[#D8D0C0] bg-[#FDFCF9] text-[#4F5D53] hover:border-[#1B3B2B]'
                    }`}
                  >
                    <p>All active batches</p>
                    <p className="text-xs font-normal text-[#6B776E]">Studio holiday or leave</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setOffScope('batch')}
                    className={`rounded-sm border px-3.5 py-2.5 text-left text-sm transition-colors cursor-pointer ${
                      offScope === 'batch'
                        ? 'border-[#1B3B2B] bg-[#F2F6F3] text-[#163324] font-medium'
                        : 'border-[#D8D0C0] bg-[#FDFCF9] text-[#4F5D53] hover:border-[#1B3B2B]'
                    }`}
                  >
                    <p>Particular batch</p>
                    <p className="text-xs font-normal text-[#6B776E]">Cancel one scheduled class</p>
                  </button>
                </div>
              </div>

              {offScope === 'batch' && (
                <Select
                  label="Select batch"
                  value={offBatchId}
                  onChange={(e) => setOffBatchId(e.target.value)}
                  options={batches.map((b) => ({
                    label: `${b.name} (${b.startTime}–${b.endTime})`,
                    value: b.id,
                  }))}
                />
              )}

              <Select
                label="Reason"
                value={offReason}
                onChange={(e) => setOffReason(e.target.value)}
                options={TRAINER_OFF_REASONS.map((r) => ({ label: r, value: r }))}
              />

              <Textarea
                label="Additional note (optional)"
                rows={2}
                value={offCustomNote}
                onChange={(e) => setOffCustomNote(e.target.value)}
                placeholder="e.g., Makar Sankranti — classes resume next scheduled day."
              />

              <div className="rounded-sm border border-[#E3DDD0] bg-[#FAF8F3] p-4 space-y-1 text-xs text-[#4F5D53]">
                <p className="font-medium text-[#163324] flex items-center gap-1.5">
                  <Users className="h-3.5 w-3.5 text-[#5F7A61]" />
                  Impact Preview for {formatDate(offDate)}
                </p>
                <p className="tabular-nums">
                  {offPreview.students.length} enrolled active student(s) across{' '}
                  {offPreview.batchesCount} batch(es) will be marked{' '}
                  <strong>Trainer Off</strong>.
                </p>
                {offPreview.existingCount > 0 && (
                  <p className="text-[#8C5B18]">
                    Note: {offPreview.existingCount} existing attendance record(s) on this date will
                    be updated to Trainer Off (no duplicates created).
                  </p>
                )}
              </div>

              <Button
                className="w-full"
                leftIcon={<Coffee className="h-4 w-4" />}
                disabled={offPreview.students.length === 0}
                onClick={() => setConfirmOffOpen(true)}
              >
                Mark Trainer Day Off
              </Button>
            </div>
          </Card>

          <Card padding="none" className="lg:col-span-6">
            <div className="border-b border-[#EAE4D7] px-6 py-4">
              <h2 className="font-serif text-xl font-medium text-[#163324]">
                Recorded Trainer-Off Days
              </h2>
              <p className="text-xs text-[#5D6B61]">
                History of holidays and cancelled sessions excluded from attendance calculations.
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Date</th>
                    <th className="px-5 py-3 font-medium">Batch</th>
                    <th className="px-5 py-3 font-medium text-right">Students</th>
                    <th className="px-5 py-3 font-medium">Reason</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {trainerOffHistory.map((item) => {
                    const batch = batches.find((b) => b.id === item.batchId);
                    return (
                      <tr key={`${item.date}-${item.batchId}`}>
                        <td className="px-5 py-3 font-mono text-xs text-[#5D6B61] tabular-nums whitespace-nowrap">
                          {formatDate(item.date)}
                        </td>
                        <td className="px-5 py-3 text-[#1C261F]">
                          {batch?.name ?? 'Studio Batch'}
                        </td>
                        <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-[#5D6B61]">
                          {item.count}
                        </td>
                        <td className="px-5 py-3 text-xs text-[#5D6B61]">{item.note}</td>
                      </tr>
                    );
                  })}
                  {trainerOffHistory.length === 0 && (
                    <tr>
                      <td colSpan={4} className="px-5 py-8 text-center text-xs text-[#6B776E]">
                        No attendance records have been recorded.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      {/* TAB 3: MONTHLY CALENDAR & REPORT */}
      {tab === 'calendar' && (
        <div className="space-y-6">
          <Card padding="md">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              <Select
                label="View student calendar"
                value={selectedStudentId}
                onChange={(e) => setSelectedStudentId(e.target.value)}
                options={students.map((s) => ({
                  label: `${s.fullName} (${s.status})`,
                  value: s.id,
                }))}
              />

              <div className="space-y-1.5">
                <label htmlFor="report-month" className="block text-xs font-medium text-[#3A473E]">
                  Billing / attendance month
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="report-month"
                    type="month"
                    value={reportMonth}
                    onChange={(e) => {
                      if (e.target.value) setReportMonth(e.target.value);
                    }}
                    className="w-full min-h-[42px] rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-sm text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none tabular-nums"
                  />
                  <Button
                    variant="outline"
                    onClick={() => setReportMonth(shiftMonthYear(reportMonth, 0))}
                  >
                    Go
                  </Button>
                </div>
              </div>

              <div className="flex items-end pb-1">
                <p className="text-xs text-[#5D6B61]">
                  Attendance % = Present ÷ (Present + Absent). Trainer-off days are excluded from
                  the denominator.
                </p>
              </div>
            </div>
          </Card>

          {/* 5 Monthly Summary Metrics for Selected Student */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
            <Card padding="md">
              <p className="text-xs text-[#5D6B61]">Total Scheduled</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
                {selectedStudentSummary.totalScheduled}
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[#5D6B61]">Present Classes</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#1F5135] tabular-nums">
                {selectedStudentSummary.present}
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[#5D6B61]">Absent Classes</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#8F2D27] tabular-nums">
                {selectedStudentSummary.absent}
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[#5D6B61]">Trainer-Off Classes</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#5D6B61] tabular-nums">
                {selectedStudentSummary.trainerOff}
              </p>
            </Card>
            <Card padding="md">
              <p className="text-xs text-[#5D6B61]">Attendance %</p>
              <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
                {selectedStudentSummary.percentage}%
              </p>
              <p className="mt-0.5 text-[11px] text-[#6B776E] tabular-nums">
                {selectedStudentSummary.present} / {selectedStudentSummary.effectiveDenominator}{' '}
                held
              </p>
            </Card>
          </div>

          {/* View switcher: Per-Day Matrix vs Single Student Calendar */}
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="inline-flex rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit">
              <button
                type="button"
                onClick={() => setReportViewMode('matrix')}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  reportViewMode === 'matrix'
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" />
                Per-Day Matrix (All Students)
              </button>
              <button
                type="button"
                onClick={() => setReportViewMode('calendar')}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                  reportViewMode === 'calendar'
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                <CalendarDays className="h-3.5 w-3.5" />
                Single Student Calendar
              </button>
            </div>
          </div>

          {reportViewMode === 'matrix' ? (
            <Card padding="md">
              <div className="mb-4">
                <h2 className="font-serif text-xl font-medium text-[#163324]">
                  Studio Per-Day Attendance Grid ({reportMonth})
                </h2>
                <p className="mt-0.5 text-xs text-[#5D6B61]">
                  View every student&apos;s Present (P), Absent (A), or Trainer Off (O) status day
                  by day. Click any square to update directly.
                </p>
              </div>
              <StudioDailyMatrix
                monthYear={reportMonth}
                students={students}
                batches={batches}
                attendance={attendance}
                onCycleCell={(student, cellDate, nextStatus) => {
                  void handleCycleMatrixCell(student, cellDate, nextStatus);
                }}
                savingCellKey={savingCellKey}
              />
            </Card>
          ) : (
            selectedStudent && (
              <Card padding="lg">
                <AttendanceCalendar
                  monthYear={reportMonth}
                  onMonthChange={setReportMonth}
                  records={attendance.filter((a) => a.studentId === selectedStudent.id)}
                  batches={batches}
                  title={`${selectedStudent.fullName} — Attendance Calendar`}
                  subtitle="Click any highlighted date to inspect the class and holiday reason."
                />
              </Card>
            )
          )}

          {/* All Students Monthly Summary Table */}
          <Card padding="none">
            <div className="border-b border-[#EAE4D7] px-6 py-4">
              <h2 className="font-serif text-lg font-medium text-[#163324]">
                Student Monthly Summary ({reportMonth})
              </h2>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                  <tr>
                    <th className="px-5 py-3 font-medium">Student</th>
                    <th className="px-5 py-3 font-medium">Batch</th>
                    <th className="px-5 py-3 font-medium text-right">Scheduled</th>
                    <th className="px-5 py-3 font-medium text-right">Present</th>
                    <th className="px-5 py-3 font-medium text-right">Absent</th>
                    <th className="px-5 py-3 font-medium text-right">Trainer Off</th>
                    <th className="px-5 py-3 font-medium text-right">Attendance %</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#EFEAE0]">
                  {monthlyStudentRows.map(({ student, batch, summary }) => (
                    <tr
                      key={student.id}
                      className={`hover:bg-[#FAF8F3]/70 cursor-pointer ${
                        student.id === selectedStudentId ? 'bg-[#F5F8F5]' : ''
                      }`}
                      onClick={() => setSelectedStudentId(student.id)}
                    >
                      <td className="px-5 py-3 font-medium text-[#163324]">{student.fullName}</td>
                      <td className="px-5 py-3 text-xs text-[#5D6B61]">
                        {batch?.name ?? 'Unassigned'}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums">
                        {summary.totalScheduled}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-[#1F5135]">
                        {summary.present}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-[#8F2D27]">
                        {summary.absent}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs tabular-nums text-[#5D6B61]">
                        {summary.trainerOff}
                      </td>
                      <td className="px-5 py-3 text-right font-mono text-xs font-medium tabular-nums text-[#163324]">
                        {summary.effectiveDenominator > 0 ? `${summary.percentage}%` : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmOffOpen}
        onClose={() => setConfirmOffOpen(false)}
        title="Confirm Trainer Day Off"
        description={`Mark ${offPreview.students.length} enrolled student(s) as Trainer Off on ${formatDate(offDate)}?`}
        detail={`Reason: ${offReason}${offCustomNote.trim() ? ` — ${offCustomNote.trim()}` : ''}. Students will not be marked absent, and this date will be excluded from attendance percentage calculations.`}
        confirmLabel="Confirm Day Off"
        variant="primary"
        onConfirm={() => {
          void handleConfirmTrainerOff();
        }}
      />
    </div>
  );
}
