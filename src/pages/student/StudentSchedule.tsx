import { CalendarDays, Clock, MapPin, User } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { getTodayWeekday, WEEKDAYS } from '../../lib/schedule';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';

export function StudentSchedule() {
  const { currentStudent, batches, programs, settings } = useData();
  const batch = currentStudent ? batches.find((b) => b.id === currentStudent.batchId) : null;
  const program = batch ? programs.find((p) => p.id === batch.programId) : null;
  const today = getTodayWeekday();

  if (!currentStudent || !batch) {
    return (
      <EmptyState
        title="No batch assigned yet"
        description="Your studio instructor will assign your class schedule shortly."
      />
    );
  }

  const coachingType = currentStudent.classType
    ? `${currentStudent.classType} Yoga`
    : `${batch.mode} Yoga`;

  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-medium tracking-wide text-[#5F7A61]">My Schedule</p>
        <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
          Weekly Class Timings
        </h1>
      </div>

      <Card padding="lg">
        <CardHeader>
          <div>
            <p className="text-xs text-[#6B776E]">
              {program?.name ?? 'Yoga Coaching'} · {program?.level ?? 'All Levels'}
            </p>
            <CardTitle className="mt-1 text-2xl">{batch.name}</CardTitle>
            {program?.summary && <CardDescription>{program.summary}</CardDescription>}
          </div>
        </CardHeader>

        <div className="mt-6 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4 text-sm">
          <div className="flex items-start gap-3">
            <User className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
            <div>
              <p className="text-xs text-[#6B776E]">Coaching Type</p>
              <p className="mt-0.5 text-[#1C261F]">{coachingType}</p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
            <div>
              <p className="text-xs text-[#6B776E]">Class Timing</p>
              <p className="mt-0.5 font-mono text-sm text-[#1C261F] tabular-nums">
                {batch.startTime} – {batch.endTime}
              </p>
            </div>
          </div>

          <div className="flex items-start gap-3">
            <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
            <div>
              <p className="text-xs text-[#6B776E]">Training Days</p>
              <p className="mt-0.5 text-[#1C261F]">{batch.days.join(', ')}</p>
            </div>
          </div>

          {batch.location ? (
            <div className="flex items-start gap-3">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
              <div>
                <p className="text-xs text-[#6B776E]">Location</p>
                <p className="mt-0.5 text-[#1C261F]">{batch.location}</p>
              </div>
            </div>
          ) : null}
        </div>

        {/* Clean Weekly Grid */}
        <div className="mt-8 border-t border-[#EAE4D7] pt-6">
          <p className="text-xs font-medium text-[#3A473E] mb-3">Weekly Rhythm</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 md:grid-cols-7">
            {WEEKDAYS.map((day) => {
              const active = batch.days.includes(day);
              const isToday = day === today;
              return (
                <div
                  key={day}
                  className={`rounded-sm border py-3 px-2 text-center ${
                    active
                      ? isToday
                        ? 'border-[#163324] bg-[#163324] text-[#FDFCF9] ring-1 ring-offset-2 ring-[#5F7A61]'
                        : 'border-[#1B3B2B] bg-[#1B3B2B] text-[#FDFCF9]'
                      : isToday
                      ? 'border-[#5F7A61] bg-[#F1ECE2] text-[#163324]'
                      : 'border-[#E5DFD2] bg-[#FAF8F3] text-[#7C8980]'
                  }`}
                >
                  <p className="text-xs font-medium">
                    {day}
                    {isToday ? ' ·' : ''}
                  </p>
                  <p className="mt-1 text-[10px] tabular-nums">
                    {active ? batch.startTime : 'Rest'}
                  </p>
                </div>
              );
            })}
          </div>
        </div>

        {batch.notes && (
          <div className="mt-6 border-t border-[#EAE4D7] pt-5">
            <p className="text-xs font-medium text-[#163324]">Notes from {settings.founderName}</p>
            <p className="mt-1 text-sm leading-relaxed text-[#4F5D53]">{batch.notes}</p>
          </div>
        )}
      </Card>
    </div>
  );
}
