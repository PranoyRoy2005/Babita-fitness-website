import type { Batch } from '../types';

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export type Weekday = (typeof WEEKDAYS)[number];

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => Number(n));
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return h * 60 + m;
}

export function getTodayWeekday(): Weekday {
  const idx = new Date().getDay(); // 0=Sun..6=Sat
  return idx === 0 ? 'Sun' : WEEKDAYS[idx - 1];
}

export interface ScheduleConflict {
  batchA: Batch;
  batchB: Batch;
  sharedDays: string[];
}

export function getOverlapBetween(
  a: Pick<Batch, 'days' | 'startTime' | 'endTime'>,
  b: Pick<Batch, 'days' | 'startTime' | 'endTime'>
): string[] {
  const aStart = timeToMinutes(a.startTime);
  const aEnd = timeToMinutes(a.endTime);
  const bStart = timeToMinutes(b.startTime);
  const bEnd = timeToMinutes(b.endTime);

  // Strict time overlap (back-to-back like 07:30 end and 07:30 start is allowed)
  if (!(aStart < bEnd && bStart < aEnd)) return [];

  const bDays = new Set(b.days);
  return a.days.filter((day) => bDays.has(day));
}

export function findAllScheduleOverlaps(batches: Batch[]): ScheduleConflict[] {
  const active = batches.filter((b) => b.active);
  const conflicts: ScheduleConflict[] = [];
  for (let i = 0; i < active.length; i += 1) {
    for (let j = i + 1; j < active.length; j += 1) {
      const sharedDays = getOverlapBetween(active[i], active[j]);
      if (sharedDays.length > 0) {
        conflicts.push({
          batchA: active[i],
          batchB: active[j],
          sharedDays,
        });
      }
    }
  }
  return conflicts;
}

export function findDraftConflicts(
  draft: Pick<Batch, 'days' | 'startTime' | 'endTime' | 'active'>,
  batches: Batch[],
  excludeId?: string
): Array<{ batch: Batch; sharedDays: string[] }> {
  if (!draft.active || draft.days.length === 0) return [];
  if (timeToMinutes(draft.endTime) <= timeToMinutes(draft.startTime)) return [];

  const result: Array<{ batch: Batch; sharedDays: string[] }> = [];
  for (const existing of batches) {
    if (!existing.active || existing.id === excludeId) continue;
    const sharedDays = getOverlapBetween(draft, existing);
    if (sharedDays.length > 0) {
      result.push({ batch: existing, sharedDays });
    }
  }
  return result;
}
