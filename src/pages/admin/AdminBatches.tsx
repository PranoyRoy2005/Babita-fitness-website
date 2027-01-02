import { useMemo, useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  AlertTriangle,
  Calendar,
  Clock,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react';
import { useData } from '../../store/DataContext';
import { batchesService, enrollmentsService } from '../../lib/supabase/services';
import type { Batch } from '../../types';
import {
  WEEKDAYS,
  findAllScheduleOverlaps,
  findDraftConflicts,
  getTodayWeekday,
  timeToMinutes,
  type Weekday,
} from '../../lib/schedule';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Card } from '../../components/ui/Card';
import { Modal } from '../../components/ui/Modal';
import { EmptyState } from '../../components/ui/States';
import { StatusText } from '../../components/ui/StatusText';
import { useToast } from '../../components/ui/Toast';

type ViewTab = 'batches' | 'weekly' | 'daily';

const batchSchema = z.object({
  name: z.string().trim().min(2, 'Batch name is required'),
  programId: z.string().min(1, 'Select a program'),
  mode: z.enum(['Personal', 'Group']),
  startTime: z.string().min(1, 'Start time required'),
  endTime: z.string().min(1, 'End time required'),
  capacity: z.string().min(1, 'Capacity required'),
  location: z.string().trim().min(2, 'Location is required'),
  notes: z.string().optional(),
});

type BatchFormValues = z.infer<typeof batchSchema>;

export function AdminBatches() {
  const {
    batches,
    programs,
    students,
    isLiveAuth,
    refreshData,
    createBatch,
    updateBatch,
    deleteBatch,
    updateStudent,
  } = useData();
  const { notify } = useToast();

  const [viewTab, setViewTab] = useState<ViewTab>('batches');
  const [selectedDay, setSelectedDay] = useState<Weekday>(() => getTodayWeekday());

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Batch | null>(null);
  const [selectedDays, setSelectedDays] = useState<string[]>(['Mon', 'Wed', 'Fri']);
  const [search, setSearch] = useState('');
  const [modeFilter, setModeFilter] = useState<'All' | 'Group' | 'Personal'>('All');

  const [deleteTarget, setDeleteTarget] = useState<Batch | null>(null);
  const [rosterBatchId, setRosterBatchId] = useState<string | null>(null);
  const [assignStudentId, setAssignStudentId] = useState('');

  const {
    register,
    handleSubmit,
    reset,
    watch,
    formState: { errors },
  } = useForm<BatchFormValues>({ resolver: zodResolver(batchSchema) });

  const draftStart = watch('startTime') ?? '07:00';
  const draftEnd = watch('endTime') ?? '08:00';
  const draftMode = watch('mode') ?? 'Group';

  const allConflicts = useMemo(() => findAllScheduleOverlaps(batches), [batches]);

  const conflictDaysByBatch = useMemo(() => {
    const map = new Map<string, Set<string>>();
    for (const c of allConflicts) {
      if (!map.has(c.batchA.id)) map.set(c.batchA.id, new Set());
      if (!map.has(c.batchB.id)) map.set(c.batchB.id, new Set());
      for (const d of c.sharedDays) {
        map.get(c.batchA.id)!.add(d);
        map.get(c.batchB.id)!.add(d);
      }
    }
    return map;
  }, [allConflicts]);

  const draftConflicts = useMemo(
    () =>
      modalOpen
        ? findDraftConflicts(
            {
              days: selectedDays,
              startTime: draftStart,
              endTime: draftEnd,
              active: editing ? editing.active : true,
            },
            batches,
            editing?.id
          )
        : [],
    [modalOpen, selectedDays, draftStart, draftEnd, editing, batches]
  );

  const visibleBatches = useMemo(() => {
    return batches.filter((b) => {
      if (modeFilter !== 'All' && b.mode !== modeFilter) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      const assignedNames = students
        .filter((s) => s.batchId === b.id)
        .map((s) => s.fullName.toLowerCase())
        .join(' ');
      return (
        b.name.toLowerCase().includes(q) ||
        b.location.toLowerCase().includes(q) ||
        assignedNames.includes(q)
      );
    });
  }, [batches, students, modeFilter, search]);

  const personalBatches = useMemo(
    () => visibleBatches.filter((b) => b.mode === 'Personal'),
    [visibleBatches]
  );
  const groupBatches = useMemo(
    () => visibleBatches.filter((b) => b.mode === 'Group'),
    [visibleBatches]
  );

  const rosterBatch = useMemo(
    () => batches.find((b) => b.id === rosterBatchId) ?? null,
    [batches, rosterBatchId]
  );
  const rosterStudents = useMemo(
    () => (rosterBatch ? students.filter((s) => s.batchId === rosterBatch.id) : []),
    [students, rosterBatch]
  );
  const assignableStudents = useMemo(
    () =>
      rosterBatch
        ? students
            .filter((s) => s.batchId !== rosterBatch.id)
            .sort((a, b) => a.fullName.localeCompare(b.fullName))
        : [],
    [students, rosterBatch]
  );

  const deleteTargetStudents = useMemo(
    () => (deleteTarget ? students.filter((s) => s.batchId === deleteTarget.id) : []),
    [students, deleteTarget]
  );

  const openCreate = (defaultMode: 'Group' | 'Personal' = 'Group') => {
    setEditing(null);
    setSelectedDays(defaultMode === 'Personal' ? ['Tue', 'Thu', 'Sat'] : ['Mon', 'Wed', 'Fri']);
    reset({
      name: '',
      programId: programs[0]?.id ?? '',
      mode: defaultMode,
      startTime: '07:00',
      endTime: '08:00',
      capacity: defaultMode === 'Personal' ? '1' : '10',
      location: defaultMode === 'Personal' ? 'Private Studio' : 'Main Studio Room',
      notes: '',
    });
    setModalOpen(true);
  };

  const openEdit = (batch: Batch) => {
    setEditing(batch);
    setSelectedDays(batch.days);
    reset({
      name: batch.name,
      programId: batch.programId,
      mode: batch.mode,
      startTime: batch.startTime,
      endTime: batch.endTime,
      capacity: String(batch.capacity),
      location: batch.location,
      notes: batch.notes,
    });
    setModalOpen(true);
  };

  const toggleDay = (day: string) => {
    setSelectedDays((prev) =>
      prev.includes(day) ? prev.filter((d) => d !== day) : [...prev, day]
    );
  };

  const onSubmit = async (values: BatchFormValues) => {
    if (selectedDays.length === 0) {
      notify('Select days', 'Please pick at least one training day.', 'error');
      return;
    }
    if (timeToMinutes(values.endTime) <= timeToMinutes(values.startTime)) {
      notify('Invalid class timing', 'End time must be after start time.', 'error');
      return;
    }
    const capacity =
      values.mode === 'Personal' ? 1 : Math.max(1, Number(values.capacity) || 1);
    const payload = {
      name: values.name,
      programId: values.programId,
      mode: values.mode,
      days: selectedDays,
      startTime: values.startTime,
      endTime: values.endTime,
      capacity,
      location: values.location,
      notes: values.notes ?? '',
      active: editing ? editing.active : true,
    };

    if (isLiveAuth) {
      const dbPatch = {
        batch_name: values.name.trim(),
        class_type: (values.mode === 'Personal' ? 'personal' : 'group') as 'personal' | 'group',
        start_time: values.startTime,
        end_time: values.endTime,
        days_of_week: selectedDays,
      };
      if (editing) {
        const res = await batchesService.update(editing.id, dbPatch);
        if (res.error) {
          notify('Could not update batch', res.error, 'error');
          return;
        }
      } else {
        const res = await batchesService.create(dbPatch);
        if (res.error) {
          notify('Could not create batch', res.error, 'error');
          return;
        }
      }
      await refreshData();
      notify(
        editing ? 'Batch updated' : 'Batch created',
        draftConflicts.length > 0
          ? `${values.name} saved with ${draftConflicts.length} schedule overlap warning(s).`
          : `${values.name} has been saved to the studio schedule.`
      );
      setModalOpen(false);
      return;
    }

    if (editing) {
      updateBatch(editing.id, payload);
      notify(
        'Batch updated',
        draftConflicts.length > 0
          ? `${values.name} saved with ${draftConflicts.length} schedule overlap warning(s).`
          : `${values.name} schedule has been saved.`
      );
    } else {
      createBatch(payload);
      notify(
        'Batch created',
        draftConflicts.length > 0
          ? `${values.name} created with ${draftConflicts.length} schedule overlap warning(s).`
          : `${values.name} is now available for assignment.`
      );
    }
    setModalOpen(false);
  };

  const handleAssignStudent = async () => {
    if (!rosterBatch || !assignStudentId) return;
    const student = students.find((s) => s.id === assignStudentId);
    if (!student) return;
    if (isLiveAuth) {
      const res = await enrollmentsService.replaceStudentBatch(student.id, rosterBatch.id);
      if (res.error) {
        notify('Assignment failed', res.error, 'error');
        return;
      }
      await refreshData();
    } else {
      updateStudent(student.id, {
        batchId: rosterBatch.id,
        classType: rosterBatch.mode,
      });
    }
    setAssignStudentId('');
    notify('Student assigned', `${student.fullName} added to ${rosterBatch.name}.`);
  };

  const handleRemoveStudent = async (studentId: string, studentName: string) => {
    if (!rosterBatch) return;
    if (isLiveAuth) {
      const res = await enrollmentsService.unenroll(rosterBatch.id, studentId);
      if (res.error) {
        notify('Removal failed', res.error, 'error');
        return;
      }
      await refreshData();
    } else {
      updateStudent(studentId, { batchId: '' });
    }
    notify('Student removed', `${studentName} was removed from ${rosterBatch.name}.`);
  };

  const getClassesForDay = (day: Weekday) =>
    batches
      .filter((b) => b.active && b.days.includes(day))
      .sort((a, b) => timeToMinutes(a.startTime) - timeToMinutes(b.startTime));

  const renderBatchCard = (batch: Batch) => {
    const program = programs.find((p) => p.id === batch.programId);
    const assigned = students.filter((s) => s.batchId === batch.id);
    const activeAssigned = assigned.filter((s) => s.status === 'Active');
    const pct = Math.min(100, Math.round((activeAssigned.length / Math.max(1, batch.capacity)) * 100));
    const conflictingDays = conflictDaysByBatch.get(batch.id);
    const hasConflict = Boolean(conflictingDays && conflictingDays.size > 0);

    return (
      <Card key={batch.id} padding="md" className="flex flex-col justify-between gap-4">
        <div>
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs text-[#6B776E]">
                {batch.mode === 'Personal' ? 'Personal Yoga' : 'Group Yoga'} ·{' '}
                {program?.name ?? 'Yoga Program'}
              </p>
              <h3 className="mt-1 font-serif text-xl font-medium text-[#163324]">{batch.name}</h3>
            </div>
            <StatusText
              label={batch.active ? 'Active' : 'Paused'}
              tone={batch.active ? 'positive' : 'neutral'}
            />
          </div>

          <div className="mt-3 space-y-1 text-sm text-[#4F5D53] tabular-nums">
            <p>
              {batch.days.join(', ')} · {batch.startTime}–{batch.endTime}
            </p>
            <p className="text-xs text-[#6B776E]">{batch.location}</p>
          </div>

          {hasConflict && (
            <div className="mt-3 flex items-start gap-2 rounded-sm border border-[#E5C99A] bg-[#FBF5EA] px-3 py-2 text-xs text-[#7D4F12]">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
              <span>
                Time overlap on {Array.from(conflictingDays!).join(', ')}. Review schedule to avoid
                double-booking.
              </span>
            </div>
          )}

          {/* Enrolled students preview */}
          <div className="mt-3 rounded-sm border border-[#ECE6DA] bg-[#FAF8F3] px-3 py-2.5">
            {batch.mode === 'Personal' ? (
              <div className="text-xs">
                <p className="font-medium text-[#3A473E]">Assigned student</p>
                {assigned.length === 0 ? (
                  <p className="mt-0.5 text-[#7C8980]">No student assigned yet</p>
                ) : (
                  <p className="mt-0.5 text-[#163324]">
                    {assigned.map((s) => `${s.fullName}${s.status !== 'Active' ? ` (${s.status})` : ''}`).join(', ')}
                  </p>
                )}
              </div>
            ) : (
              <div className="text-xs">
                <p className="font-medium text-[#3A473E]">
                  Enrolled students ({assigned.length})
                </p>
                {assigned.length === 0 ? (
                  <p className="mt-0.5 text-[#7C8980]">No students enrolled yet</p>
                ) : (
                  <p className="mt-0.5 text-[#4F5D53] leading-relaxed">
                    {assigned.map((s) => s.fullName).join(', ')}
                  </p>
                )}
              </div>
            )}
          </div>

          {batch.notes && (
            <p className="mt-3 text-xs leading-relaxed text-[#5D6B61]">{batch.notes}</p>
          )}
        </div>

        <div className="border-t border-[#ECE6DA] pt-3.5 space-y-3">
          {batch.mode === 'Group' && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs text-[#5D6B61] tabular-nums">
                <span>Capacity utilization</span>
                <span>
                  {activeAssigned.length} / {batch.capacity} active
                </span>
              </div>
              <div className="h-1.5 w-full rounded-sm bg-[#EFEAE0] overflow-hidden">
                <div className="h-full bg-[#1B3B2B]" style={{ width: `${pct}%` }} />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => {
                  setRosterBatchId(batch.id);
                  setAssignStudentId('');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#163324] hover:underline underline-offset-4 cursor-pointer"
              >
                <Users className="h-3.5 w-3.5" />
                Manage Students ({assigned.length})
              </button>
              {!isLiveAuth && (
                <button
                  type="button"
                  onClick={() => {
                    updateBatch(batch.id, { active: !batch.active });
                    notify(
                      'Batch updated',
                      `${batch.name} marked ${!batch.active ? 'active' : 'paused'}.`
                    );
                  }}
                  className="text-xs font-medium text-[#526056] hover:text-[#163324] underline underline-offset-4 cursor-pointer"
                >
                  {batch.active ? 'Pause' : 'Activate'}
                </button>
              )}
            </div>
            <div className="flex items-center gap-0.5">
              <button
                type="button"
                onClick={() => openEdit(batch)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#4B584F] hover:bg-[#EFEAE0] cursor-pointer"
                aria-label={`Edit ${batch.name}`}
                title="Edit batch"
              >
                <Pencil className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(batch)}
                className="inline-flex h-8 w-8 items-center justify-center rounded-sm text-[#8F2D27] hover:bg-[#F4E3E1] cursor-pointer"
                aria-label={`Delete ${batch.name}`}
                title="Delete batch"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>
      </Card>
    );
  };

  const dailyClasses = getClassesForDay(selectedDay);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Classes &amp; Batches</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Yoga Class Scheduling
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Separate personal sessions from group batches, manage rosters, and catch time overlaps.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" onClick={() => openCreate('Personal')}>
            Add Personal Session
          </Button>
          <Button leftIcon={<Plus className="h-4 w-4" />} onClick={() => openCreate('Group')}>
            Add Group Batch
          </Button>
        </div>
      </div>

      {/* Global Overlap Warning Banner */}
      {allConflicts.length > 0 && (
        <div className="flex items-start gap-3 rounded-sm border border-[#E5C99A] bg-[#FBF5EA] px-4 py-3 text-sm text-[#7D4F12]">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-medium">
              {allConflicts.length} schedule overlap{allConflicts.length > 1 ? 's' : ''} detected
              across active classes
            </p>
            <ul className="space-y-0.5 text-xs">
              {allConflicts.map((c, idx) => (
                <li key={`${c.batchA.id}-${c.batchB.id}-${idx}`}>
                  <strong>{c.batchA.name}</strong> ({c.batchA.startTime}–{c.batchA.endTime}) overlaps
                  with <strong>{c.batchB.name}</strong> ({c.batchB.startTime}–{c.batchB.endTime}) on{' '}
                  {c.sharedDays.join(', ')}.
                </li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* View Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit max-w-full">
          {(
            [
              { id: 'batches', label: 'Batches', icon: Users },
              { id: 'weekly', label: 'Weekly Schedule', icon: Calendar },
              { id: 'daily', label: 'Daily Schedule', icon: Clock },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setViewTab(tab.id)}
                className={`inline-flex items-center gap-1.5 rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  viewTab === tab.id
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        {viewTab === 'batches' && (
          <div className="flex flex-wrap items-center gap-3">
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C8980]" />
              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search batch, room, student..."
                className="w-full rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] py-2 pl-9 pr-3 text-sm text-[#1C261F] placeholder:text-[#8A948D] focus:border-[#1B3B2B] focus:outline-none"
              />
            </div>
            <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit max-w-full">
              {(['All', 'Personal', 'Group'] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setModeFilter(mode)}
                  className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    modeFilter === mode
                      ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                      : 'text-[#526056] hover:text-[#163324]'
                  }`}
                >
                  {mode}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* TAB 1: Batches */}
      {viewTab === 'batches' && (
        <>
          {visibleBatches.length === 0 ? (
            <EmptyState
              title="No matching classes or batches"
              description="Adjust your search filter or create a new coaching batch."
              actionLabel="Add Group Batch"
              onAction={() => openCreate('Group')}
            />
          ) : (
            <div className="space-y-8">
              {(modeFilter === 'All' || modeFilter === 'Personal') && (
                <section className="space-y-3">
                  <div className="flex items-baseline justify-between border-b border-[#E3DDD0] pb-2">
                    <h2 className="font-serif text-xl font-medium text-[#163324]">
                      Personal Yoga Sessions
                    </h2>
                    <span className="font-mono text-xs text-[#5D6B61] tabular-nums">
                      {personalBatches.length} session(s)
                    </span>
                  </div>
                  {personalBatches.length === 0 ? (
                    <p className="text-sm text-[#6B776E]">
                      No personal yoga sessions match the current filter.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      {personalBatches.map(renderBatchCard)}
                    </div>
                  )}
                </section>
              )}

              {(modeFilter === 'All' || modeFilter === 'Group') && (
                <section className="space-y-3">
                  <div className="flex items-baseline justify-between border-b border-[#E3DDD0] pb-2">
                    <h2 className="font-serif text-xl font-medium text-[#163324]">
                      Group Yoga Classes
                    </h2>
                    <span className="font-mono text-xs text-[#5D6B61] tabular-nums">
                      {groupBatches.length} batch(es)
                    </span>
                  </div>
                  {groupBatches.length === 0 ? (
                    <p className="text-sm text-[#6B776E]">
                      No group yoga classes match the current filter.
                    </p>
                  ) : (
                    <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                      {groupBatches.map(renderBatchCard)}
                    </div>
                  )}
                </section>
              )}
            </div>
          )}
        </>
      )}

      {/* TAB 2: Weekly Schedule */}
      {viewTab === 'weekly' && (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-7">
          {WEEKDAYS.map((day) => {
            const classes = getClassesForDay(day);
            const isToday = day === getTodayWeekday();
            return (
              <div
                key={day}
                className={`rounded-sm border ${
                  isToday ? 'border-[#1B3B2B] bg-[#F6F9F6]' : 'border-[#E3DDD0] bg-[#FDFCF9]'
                } p-3 flex flex-col gap-2.5 min-h-[96px] xl:min-h-[200px]`}
              >
                <div className="flex items-center justify-between border-b border-[#ECE6DA] pb-2">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedDay(day);
                      setViewTab('daily');
                    }}
                    className="font-medium text-sm text-[#163324] hover:underline underline-offset-4 cursor-pointer"
                  >
                    {day}
                  </button>
                  <span className="font-mono text-[11px] text-[#5D6B61] tabular-nums">
                    {classes.length}
                  </span>
                </div>

                {classes.length === 0 ? (
                  <p className="text-xs text-[#8A948D] py-4 text-center">No active classes</p>
                ) : (
                  <div className="space-y-2">
                    {classes.map((batch) => {
                      const assigned = students.filter((s) => s.batchId === batch.id);
                      const hasConflict = Boolean(conflictDaysByBatch.get(batch.id)?.has(day));
                      return (
                        <div
                          key={`${day}-${batch.id}`}
                          className={`rounded-sm border p-2.5 text-xs space-y-1 ${
                            hasConflict
                              ? 'border-[#E5C99A] bg-[#FBF5EA]'
                              : 'border-[#E8E2D5] bg-[#FAF8F3]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-1">
                            <span className="font-mono text-[11px] font-medium text-[#163324] tabular-nums">
                              {batch.startTime}–{batch.endTime}
                            </span>
                            {hasConflict && (
                              <AlertTriangle
                                className="h-3.5 w-3.5 text-[#8F5B16] shrink-0"
                                aria-label="Time overlap warning"
                              />
                            )}
                          </div>
                          <p className="font-medium text-[#1C261F] leading-snug">{batch.name}</p>
                          <p className="text-[11px] text-[#5F7A61]">
                            {batch.mode} · {assigned.length} student{assigned.length === 1 ? '' : 's'}
                          </p>
                          {assigned.length > 0 && (
                            <p className="text-[11px] text-[#5D6B61] leading-snug">
                              {assigned.map((s) => s.fullName).join(', ')}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: Daily Schedule */}
      {viewTab === 'daily' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-1.5">
            {WEEKDAYS.map((day) => {
              const count = getClassesForDay(day).length;
              const active = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-sm border px-3.5 py-2 text-xs font-medium transition-colors cursor-pointer ${
                    active
                      ? 'border-[#1B3B2B] bg-[#1B3B2B] text-[#FDFCF9]'
                      : 'border-[#D8D0C0] bg-[#FDFCF9] text-[#4B584F] hover:border-[#1B3B2B]'
                  }`}
                >
                  {day}
                  <span className={`ml-1.5 font-mono ${active ? 'text-[#DCE5DF]' : 'text-[#7C8980]'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>

          {dailyClasses.length === 0 ? (
            <EmptyState
              title={`No classes scheduled on ${selectedDay}`}
              description="Create a new batch or update an existing class's training days."
              actionLabel="Add Group Batch"
              onAction={() => openCreate('Group')}
            />
          ) : (
            <Card padding="none">
              <div className="divide-y divide-[#EFEAE0]">
                {dailyClasses.map((batch) => {
                  const assigned = students.filter((s) => s.batchId === batch.id);
                  const hasConflict = Boolean(conflictDaysByBatch.get(batch.id)?.has(selectedDay));
                  return (
                    <div
                      key={batch.id}
                      className={`p-5 flex flex-col gap-3 md:flex-row md:items-center md:justify-between ${
                        hasConflict ? 'bg-[#FBF5EA]/60' : ''
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start gap-4">
                        <div className="w-28 shrink-0">
                          <p className="font-mono text-sm font-medium text-[#163324] tabular-nums">
                            {batch.startTime}–{batch.endTime}
                          </p>
                          <p className="text-xs text-[#6B776E]">{batch.mode} Yoga</p>
                        </div>
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-serif text-lg font-medium text-[#163324]">
                              {batch.name}
                            </h3>
                            {hasConflict && (
                              <span className="inline-flex items-center gap-1 text-xs font-medium text-[#8F5B16]">
                                <AlertTriangle className="h-3.5 w-3.5" />
                                Overlap conflict
                              </span>
                            )}
                          </div>
                          <p className="text-xs text-[#5D6B61]">
                            {batch.location} · {assigned.length} student
                            {assigned.length === 1 ? '' : 's'} enrolled
                          </p>
                          <p className="text-xs text-[#3A473E]">
                            {assigned.length > 0
                              ? assigned.map((s) => s.fullName).join(', ')
                              : 'No students assigned yet'}
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-3">
                        <Button
                          variant="outline"
                          onClick={() => {
                            setRosterBatchId(batch.id);
                            setAssignStudentId('');
                          }}
                        >
                          Manage Students
                        </Button>
                        <button
                          type="button"
                          onClick={() => openEdit(batch)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-sm text-[#4B584F] hover:bg-[#EFEAE0] cursor-pointer"
                          aria-label={`Edit ${batch.name}`}
                        >
                          <Pencil className="h-4 w-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </div>
      )}

      {/* Create / Edit Batch Modal */}
      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Class / Batch' : 'Create Class / Batch'}
        size="md"
        footer={
          <>
            <Button variant="outline" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" form="batch-form">
              {editing ? 'Save Changes' : 'Create Batch'}
            </Button>
          </>
        }
      >
        <form id="batch-form" onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <Input label="Batch name" required error={errors.name?.message} {...register('name')} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Select
              label="Program"
              required
              options={programs.map((p) => ({ label: p.name, value: p.id }))}
              error={errors.programId?.message}
              {...register('programId')}
            />
            <Select
              label="Class type"
              required
              options={[
                { label: 'Group Yoga', value: 'Group' },
                { label: 'Personal Yoga', value: 'Personal' },
              ]}
              error={errors.mode?.message}
              {...register('mode')}
            />
          </div>

          <div className="space-y-1.5">
            <p className="text-xs font-medium text-[#3A473E]">Training days *</p>
            <div className="flex flex-wrap gap-1.5">
              {WEEKDAYS.map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => toggleDay(day)}
                  className={`rounded-sm border px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer ${
                    selectedDays.includes(day)
                      ? 'border-[#1B3B2B] bg-[#1B3B2B] text-[#FDFCF9]'
                      : 'border-[#D8D0C0] bg-[#FDFCF9] text-[#4B584F] hover:border-[#1B3B2B]'
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <Input label="Start time" type="time" required {...register('startTime')} />
            <Input label="End time" type="time" required {...register('endTime')} />
            <Input
              label="Capacity"
              type="number"
              min={1}
              disabled={draftMode === 'Personal'}
              required
              {...register('capacity')}
            />
          </div>

          {draftConflicts.length > 0 && (
            <div className="flex items-start gap-2.5 rounded-sm border border-[#E5C99A] bg-[#FBF5EA] px-3 py-2.5 text-xs text-[#7D4F12]">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-medium">Schedule overlap warning</p>
                {draftConflicts.map(({ batch, sharedDays }) => (
                  <p key={batch.id}>
                    Overlaps with <strong>{batch.name}</strong> ({batch.startTime}–{batch.endTime})
                    on {sharedDays.join(', ')}.
                  </p>
                ))}
              </div>
            </div>
          )}

          <Input label="Location" required error={errors.location?.message} {...register('location')} />
          <Textarea label="Notes" rows={2} {...register('notes')} />
        </form>
      </Modal>

      {/* Manage Enrolled Students Roster Modal */}
      <Modal
        open={Boolean(rosterBatch)}
        onClose={() => setRosterBatchId(null)}
        title={rosterBatch ? `${rosterBatch.name} — Roster` : 'Batch Roster'}
        description={
          rosterBatch
            ? `${rosterBatch.mode} Yoga · ${rosterBatch.days.join(', ')} · ${rosterBatch.startTime}–${rosterBatch.endTime}`
            : ''
        }
        size="md"
        footer={<Button onClick={() => setRosterBatchId(null)}>Done</Button>}
      >
        {rosterBatch && (
          <div className="space-y-5">
            {/* Assign student */}
            <div className="space-y-2">
              <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
                Assign Student to Batch
              </p>
              {assignableStudents.length === 0 ? (
                <p className="text-xs text-[#6B776E]">
                  Every student is already assigned to this batch.
                </p>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <select
                    value={assignStudentId}
                    onChange={(e) => setAssignStudentId(e.target.value)}
                    className="flex-1 rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-sm text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none"
                  >
                    <option value="">Select a student to assign...</option>
                    {assignableStudents.map((s) => {
                      const currentBatch = batches.find((b) => b.id === s.batchId);
                      return (
                        <option key={s.id} value={s.id}>
                          {s.fullName} ({currentBatch ? `Currently: ${currentBatch.name}` : 'Unassigned'})
                        </option>
                      );
                    })}
                  </select>
                  <Button
                    leftIcon={<UserPlus className="h-4 w-4" />}
                    disabled={!assignStudentId}
                    onClick={handleAssignStudent}
                  >
                    Assign
                  </Button>
                </div>
              )}
            </div>

            {/* Enrolled list */}
            <div className="space-y-2 border-t border-[#ECE6DA] pt-4">
              <p className="text-xs font-medium uppercase tracking-wider text-[#5F7A61]">
                Currently Enrolled ({rosterStudents.length})
              </p>
              {rosterStudents.length === 0 ? (
                <p className="rounded-sm border border-[#ECE6DA] bg-[#FAF8F3] p-4 text-xs text-[#6B776E]">
                  No students are assigned to this batch yet.
                </p>
              ) : (
                <ul className="divide-y divide-[#EFEAE0] rounded-sm border border-[#EAE4D7]">
                  {rosterStudents.map((s) => (
                    <li
                      key={s.id}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
                    >
                      <div>
                        <p className="font-medium text-[#163324]">{s.fullName}</p>
                        <p className="text-xs text-[#6B776E]">
                          {s.phone} · {s.status}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveStudent(s.id, s.fullName)}
                        className="inline-flex items-center gap-1 rounded-sm px-2.5 py-1.5 text-xs font-medium text-[#8F2D27] hover:bg-[#F4E3E1] cursor-pointer"
                      >
                        <UserMinus className="h-3.5 w-3.5" />
                        Remove
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </Modal>

      {/* Safe Delete Confirmation / Blocked Notice */}
      {deleteTarget && deleteTargetStudents.length > 0 ? (
        <Modal
          open
          onClose={() => setDeleteTarget(null)}
          title="Cannot delete batch yet"
          description={`${deleteTarget.name} still has ${deleteTargetStudents.length} assigned student(s).`}
          size="sm"
          footer={
            <>
              <Button variant="outline" onClick={() => setDeleteTarget(null)}>
                Close
              </Button>
              <Button
                onClick={() => {
                  const id = deleteTarget.id;
                  setDeleteTarget(null);
                  setRosterBatchId(id);
                }}
              >
                Manage Students
              </Button>
            </>
          }
        >
          <p className="text-sm leading-relaxed text-[#4F5D53]">
            To keep enrollments and attendance history safe, reassign or remove{' '}
            <strong>{deleteTargetStudents.map((s) => s.fullName).join(', ')}</strong> before
            deleting this batch — or pause it instead.
          </p>
        </Modal>
      ) : (
        <ConfirmDialog
          open={Boolean(deleteTarget)}
          onClose={() => setDeleteTarget(null)}
          title="Delete class batch"
          description={`Remove ${deleteTarget?.name ?? ''} from the studio schedule?`}
          detail="No students are currently assigned to this batch. Consider pausing it instead if you want to retain past class records."
          confirmLabel="Delete Batch"
          onConfirm={() => {
            if (!deleteTarget) return;
            const target = deleteTarget;
            void (async () => {
              if (isLiveAuth) {
                const res = await batchesService.delete(target.id);
                if (res.error) {
                  notify('Cannot delete batch', res.error, 'error');
                  return;
                }
                await refreshData();
              } else {
                deleteBatch(target.id);
              }
              notify('Batch deleted', `${target.name} removed.`);
            })();
          }}
        />
      )}
    </div>
  );
}
