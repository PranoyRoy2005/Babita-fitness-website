import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { useData } from '../../store/DataContext';
import type { WeightLog } from '../../types';
import { formatDate, todayISO } from '../../lib/format';
import { formatMonthYearLabel, getCurrentMonthYear, isValidISODate, isValidMonthYear } from '../../lib/fees';
import { weightsService } from '../../lib/supabase/services';
import {
  WeightTrendChart,
  computeWeightSummary,
  getWeightMonthYear,
} from '../../components/weight/WeightTrendChart';
import { Button } from '../../components/ui/Button';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/States';
import { useToast } from '../../components/ui/Toast';

export function AdminWeight() {
  const {
    students,
    weightLogs,
    isLiveAuth,
    refreshData,
    addWeightLog,
    updateWeightLog,
    deleteWeightLog,
  } = useData();
  const { notify } = useToast();

  const [selectedStudentId, setSelectedStudentId] = useState(students[0]?.id ?? '');

  useEffect(() => {
    if (!selectedStudentId && students.length > 0) {
      setSelectedStudentId(students[0].id);
    } else if (selectedStudentId && !students.some((s) => s.id === selectedStudentId)) {
      setSelectedStudentId(students[0]?.id ?? '');
    }
  }, [students, selectedStudentId]);
  const [monthYear, setMonthYear] = useState(getCurrentMonthYear());
  const [recordedDate, setRecordedDate] = useState(todayISO());
  const [weightInput, setWeightInput] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  // Edit modal state
  const [editing, setEditing] = useState<WeightLog | null>(null);
  const [editMonthYear, setEditMonthYear] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editWeight, setEditWeight] = useState('');
  const [editNotes, setEditNotes] = useState('');

  // Delete confirmation
  const [deleteTarget, setDeleteTarget] = useState<WeightLog | null>(null);

  const student = students.find((s) => s.id === selectedStudentId);

  const studentLogs = useMemo(
    () => weightLogs.filter((w) => w.studentId === selectedStudentId),
    [weightLogs, selectedStudentId]
  );

  const summary = useMemo(() => computeWeightSummary(studentLogs), [studentLogs]);

  const monthAlreadyExists = useMemo(
    () => studentLogs.some((w) => getWeightMonthYear(w) === monthYear),
    [studentLogs, monthYear]
  );

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedStudentId) {
      notify('Select student', 'Choose a student first.', 'error');
      return;
    }
    if (!isValidMonthYear(monthYear)) {
      notify('Invalid month', 'Select a valid month and year.', 'error');
      return;
    }
    if (!isValidISODate(recordedDate)) {
      notify('Invalid recorded date', 'Enter a valid calendar date.', 'error');
      return;
    }
    if (monthAlreadyExists) {
      notify(
        'Duplicate month entry',
        `A weight record for ${formatMonthYearLabel(monthYear)} already exists. Click Edit on that row to update it.`,
        'error'
      );
      return;
    }
    const val = Number(weightInput);
    if (Number.isNaN(val) || val < 15 || val > 350) {
      notify('Invalid weight', 'Enter a weight between 15 and 350 kg.', 'error');
      return;
    }

    setSaving(true);
    try {
      if (isLiveAuth) {
        const res = await weightsService.recordMonthly({
          student_id: selectedStudentId,
          month_year: monthYear,
          weight_kg: Number(val.toFixed(1)),
          recorded_date: recordedDate,
        });
        if (res.error) {
          notify('Could not save reading', res.error, 'error');
          return;
        }
        await refreshData();
      } else {
        const result = addWeightLog({
          studentId: selectedStudentId,
          monthYear,
          date: recordedDate,
          weightKg: Number(val.toFixed(1)),
          notes: notes.trim() || undefined,
        });

        if (!result.ok) {
          notify('Duplicate record prevented', result.error, 'error');
          return;
        }
      }

      setWeightInput('');
      setNotes('');
      notify(
        'Monthly weight recorded',
        `${formatMonthYearLabel(monthYear)}: ${val.toFixed(1)} kg saved for ${student?.fullName ?? 'student'}.`
      );
    } finally {
      setSaving(false);
    }
  };

  const openEdit = (log: WeightLog) => {
    setEditing(log);
    setEditMonthYear(getWeightMonthYear(log));
    setEditDate(log.date);
    setEditWeight(String(log.weightKg));
    setEditNotes(log.notes ?? '');
  };

  const handleSaveEdit = async () => {
    if (!editing) return;
    if (!isValidMonthYear(editMonthYear) || !isValidISODate(editDate)) {
      notify('Invalid date', 'Please enter a valid month and recorded date.', 'error');
      return;
    }
    const val = Number(editWeight);
    if (Number.isNaN(val) || val < 15 || val > 350) {
      notify('Invalid weight', 'Enter a weight between 15 and 350 kg.', 'error');
      return;
    }

    if (isLiveAuth) {
      const apiRes = await weightsService.updateMonthly(editing.id, {
        month_year: editMonthYear,
        weight_kg: Number(val.toFixed(1)),
        recorded_date: editDate,
      });
      if (apiRes.error) {
        notify('Update failed', apiRes.error, 'error');
        return;
      }
      await refreshData();
    } else {
      const res = updateWeightLog(editing.id, {
        monthYear: editMonthYear,
        date: editDate,
        weightKg: Number(val.toFixed(1)),
        notes: editNotes.trim() || undefined,
      });
      if (!res.ok) {
        notify('Could not update record', res.error, 'error');
        return;
      }
    }
    notify(
      'Weight record updated',
      `${formatMonthYearLabel(editMonthYear)} updated to ${val.toFixed(1)} kg.`
    );
    setEditing(null);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    if (isLiveAuth) {
      const apiRes = await weightsService.deleteMonthly(deleteTarget.id);
      if (apiRes.error) {
        notify('Delete failed', apiRes.error, 'error');
        return;
      }
      await refreshData();
    } else {
      deleteWeightLog(deleteTarget.id);
    }
    notify(
      'Reading removed',
      `Deleted entry for ${formatMonthYearLabel(getWeightMonthYear(deleteTarget))}.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Weight Monitoring</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Monthly Weight Tracking
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Record one monthly weight reading per student. Displayed neutrally without medical
            claims or value judgments.
          </p>
        </div>
        <div className="w-full sm:w-64">
          <select
            value={selectedStudentId}
            onChange={(e) => setSelectedStudentId(e.target.value)}
            className="w-full min-h-[42px] rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-sm text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none"
            aria-label="Select student"
          >
            {students.map((s) => (
              <option key={s.id} value={s.id}>
                {s.fullName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Neutral Summary Metrics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Latest Recorded Weight</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.latest ? `${summary.latest.weightKg.toFixed(1)} kg` : '—'}
          </p>
          {summary.latest && (
            <p className="mt-1 text-[11px] text-[#6B776E]">
              {formatMonthYearLabel(getWeightMonthYear(summary.latest))}
            </p>
          )}
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Previous Recorded Weight</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.previous ? `${summary.previous.weightKg.toFixed(1)} kg` : '—'}
          </p>
          {summary.previous && (
            <p className="mt-1 text-[11px] text-[#6B776E]">
              {formatMonthYearLabel(getWeightMonthYear(summary.previous))}
            </p>
          )}
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Overall Weight Change</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.overallChange !== null
              ? `${summary.overallChange > 0 ? '+' : ''}${summary.overallChange.toFixed(1)} kg`
              : '—'}
          </p>
          {summary.earliest && summary.latest && summary.overallChange !== null && (
            <p className="mt-1 text-[11px] text-[#6B776E]">
              Since {formatMonthYearLabel(getWeightMonthYear(summary.earliest))}
            </p>
          )}
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Months Recorded</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.sorted.length}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">One entry permitted per month</p>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-8">
          <CardHeader>
            <div>
              <CardTitle>{student?.fullName ?? 'Student'} — Monthly Weight History</CardTitle>
              <CardDescription>
                Informational overview of recorded monthly weight measurements in kilograms.
              </CardDescription>
            </div>
          </CardHeader>

          <div className="mt-5">
            <WeightTrendChart logs={summary.sorted} />
          </div>
        </Card>

        <Card padding="md" className="lg:col-span-4">
          <CardHeader>
            <div>
              <CardTitle>Record Monthly Weight</CardTitle>
              <CardDescription>Duplicate entries for the same month are blocked.</CardDescription>
            </div>
          </CardHeader>

          <form onSubmit={handleAdd} className="mt-5 space-y-4">
            <Input
              label="Month & year"
              type="month"
              required
              value={monthYear}
              onChange={(e) => setMonthYear(e.target.value)}
            />
            {monthAlreadyExists && (
              <p className="text-xs text-[#8C5B18]">
                A reading already exists for {formatMonthYearLabel(monthYear)}. Edit the existing
                row below to update it.
              </p>
            )}
            <Input
              label="Weight (kg)"
              type="number"
              step="0.1"
              min={15}
              max={350}
              required
              placeholder="e.g., 63.5"
              value={weightInput}
              onChange={(e) => setWeightInput(e.target.value)}
            />
            <Input
              label="Recorded date"
              type="date"
              required
              value={recordedDate}
              onChange={(e) => setRecordedDate(e.target.value)}
            />
            <Input
              label="Note (optional)"
              placeholder="Neutral check-in context"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
            <Button
              type="submit"
              className="w-full"
              disabled={saving || monthAlreadyExists}
              leftIcon={<Plus className="h-4 w-4" />}
            >
              {saving ? 'Saving...' : 'Save Monthly Record'}
            </Button>
          </form>
        </Card>
      </div>

      {/* History Table */}
      {summary.sorted.length === 0 ? (
        <EmptyState
          title="No monthly weight records available."
          description="Use the form above to record this student's first monthly reading."
        />
      ) : (
        <Card padding="none">
          <div className="border-b border-[#EAE4D7] px-6 py-4">
            <h2 className="font-serif text-lg font-medium text-[#163324]">
              Monthly Weight Records
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-6 py-3 font-medium">Month &amp; Year</th>
                  <th className="px-6 py-3 font-medium">Recorded Date</th>
                  <th className="px-6 py-3 font-medium text-right">Weight (kg)</th>
                  <th className="px-6 py-3 font-medium">Note</th>
                  <th className="px-6 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {[...summary.sorted].reverse().map((log) => (
                  <tr key={log.id} className="hover:bg-[#FAF8F3]/70">
                    <td className="px-6 py-3 font-medium text-[#163324]">
                      {formatMonthYearLabel(getWeightMonthYear(log))}
                    </td>
                    <td className="px-6 py-3 font-mono text-xs text-[#5D6B61] tabular-nums">
                      {formatDate(log.date)}
                    </td>
                    <td className="px-6 py-3 text-right font-mono text-xs font-medium text-[#1C261F] tabular-nums">
                      {log.weightKg.toFixed(1)} kg
                    </td>
                    <td className="px-6 py-3 text-xs text-[#6B776E]">{log.notes || '—'}</td>
                    <td className="px-6 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(log)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#4B584F] hover:bg-[#EFEAE0] hover:text-[#163324] cursor-pointer"
                          aria-label={`Edit ${formatMonthYearLabel(getWeightMonthYear(log))}`}
                          title="Edit record"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(log)}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#8F2D27] hover:bg-[#F4E3E1] cursor-pointer"
                          aria-label="Delete reading"
                          title="Delete record"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      {/* Edit Monthly Weight Record Modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title="Edit Monthly Weight Record"
        description={student ? `${student.fullName} — update an incorrect reading.` : ''}
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setEditing(null)}>
              Cancel
            </Button>
            <Button onClick={() => void handleSaveEdit()}>Save Changes</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Month & year"
            type="month"
            required
            value={editMonthYear}
            onChange={(e) => setEditMonthYear(e.target.value)}
          />
          <Input
            label="Weight (kg)"
            type="number"
            step="0.1"
            min={15}
            max={350}
            required
            value={editWeight}
            onChange={(e) => setEditWeight(e.target.value)}
          />
          <Input
            label="Recorded date"
            type="date"
            required
            value={editDate}
            onChange={(e) => setEditDate(e.target.value)}
          />
          <Input
            label="Note (optional)"
            value={editNotes}
            onChange={(e) => setEditNotes(e.target.value)}
          />
        </div>
      </Modal>

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete weight record"
        description={`Remove the ${
          deleteTarget ? formatMonthYearLabel(getWeightMonthYear(deleteTarget)) : ''
        } weight entry?`}
        detail="This will remove the reading from both the admin tracker and the student portal."
        confirmLabel="Delete Record"
        onConfirm={() => {
          void handleConfirmDelete();
        }}
      />
    </div>
  );
}
