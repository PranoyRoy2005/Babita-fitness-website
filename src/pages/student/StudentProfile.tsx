import { Lock } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { formatDate } from '../../lib/format';
import { formatOrdinalDay } from '../../lib/fees';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';
import { StatusText, studentStatusTone } from '../../components/ui/StatusText';

function computeAgeFromDob(dob?: string): number | null {
  if (!dob || !/^\d{4}-\d{2}-\d{2}$/.test(dob)) return null;
  const birth = new Date(`${dob}T00:00:00`);
  if (Number.isNaN(birth.getTime())) return null;
  const today = new Date();
  let age = today.getFullYear() - birth.getFullYear();
  const m = today.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && today.getDate() < birth.getDate())) {
    age -= 1;
  }
  return age >= 0 && age <= 120 ? age : null;
}

export function StudentProfile() {
  const { currentStudent, batches, programs, settings } = useData();

  if (!currentStudent) {
    return (
      <EmptyState
        title="No student information available yet."
        description="Contact your studio instructor to confirm your student enrollment."
      />
    );
  }

  const batch = batches.find((b) => b.id === currentStudent.batchId);
  const program = batch ? programs.find((p) => p.id === batch.programId) : null;
  const age = currentStudent.age ?? computeAgeFromDob(currentStudent.dateOfBirth);
  const classType = currentStudent.classType
    ? `${currentStudent.classType} Yoga`
    : batch
    ? `${batch.mode} Yoga`
    : 'Not assigned';

  const emergencyDisplay =
    currentStudent.emergencyContactName || currentStudent.emergencyContactPhone
      ? [currentStudent.emergencyContactName, currentStudent.emergencyContactPhone]
          .filter(Boolean)
          .join(' · ')
      : currentStudent.emergencyContact || '—';

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">My Profile</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Personal Coaching Details
          </h1>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-[#6B776E]">
          <Lock className="h-3.5 w-3.5" />
          Read-only record maintained by {settings.founderName}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Card padding="md" className="lg:col-span-6 space-y-5">
          <CardHeader>
            <div>
              <CardTitle>{currentStudent.fullName}</CardTitle>
              <CardDescription>{currentStudent.email}</CardDescription>
            </div>
            <StatusText label={currentStudent.status} tone={studentStatusTone(currentStudent.status)} />
          </CardHeader>

          <dl className="grid grid-cols-1 gap-4 pt-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#6B776E]">Full Name</dt>
              <dd className="mt-0.5 font-medium text-[#1C261F]">{currentStudent.fullName}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B776E]">Age</dt>
              <dd className="mt-0.5 font-mono text-xs text-[#1C261F] tabular-nums">
                {age !== null ? `${age} years` : '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B776E]">Phone Number</dt>
              <dd className="mt-0.5 font-mono text-xs text-[#1C261F] tabular-nums">
                {currentStudent.phone || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B776E]">Emergency Contact</dt>
              <dd className="mt-0.5 text-[#1C261F]">{emergencyDisplay}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-xs text-[#6B776E]">Email Address</dt>
              <dd className="mt-0.5 text-[#1C261F]">{currentStudent.email}</dd>
            </div>
          </dl>
        </Card>

        <Card padding="md" className="lg:col-span-6 space-y-5">
          <CardHeader>
            <div>
              <CardTitle>Enrollment Details</CardTitle>
              <CardDescription>Class assignment and billing schedule.</CardDescription>
            </div>
          </CardHeader>

          <dl className="grid grid-cols-1 gap-4 pt-2 text-sm sm:grid-cols-2">
            <div>
              <dt className="text-xs text-[#6B776E]">Class Type</dt>
              <dd className="mt-0.5 font-medium text-[#1C261F]">{classType}</dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B776E]">Assigned Batch</dt>
              <dd className="mt-0.5 text-[#1C261F]">
                {batch ? batch.name : 'Unassigned'}
                {program ? (
                  <span className="block text-xs text-[#6B776E]">{program.name}</span>
                ) : null}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B776E]">Joining Date</dt>
              <dd className="mt-0.5 font-mono text-xs text-[#1C261F] tabular-nums">
                {formatDate(currentStudent.joinedDate)}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-[#6B776E]">Monthly Fee Due Day</dt>
              <dd className="mt-0.5 text-[#1C261F] tabular-nums">
                {formatOrdinalDay(currentStudent.feeDueDay)} of each month
              </dd>
            </div>
          </dl>
        </Card>

        <Card padding="md" className="lg:col-span-12">
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div>
              <p className="text-xs text-[#6B776E]">Wellness Goal</p>
              <p className="mt-1 text-sm leading-relaxed text-[#1C261F]">
                {currentStudent.wellnessGoal || 'No wellness goal recorded yet.'}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#6B776E]">Instructor Alignment Notes</p>
              <p className="mt-1 text-sm leading-relaxed text-[#4F5D53]">
                {currentStudent.healthNotes || 'No special alignment notes recorded.'}
              </p>
            </div>
          </div>
          <p className="mt-6 border-t border-[#EAE4D7] pt-4 text-xs text-[#6B776E]">
            To update your phone number, emergency contact, or batch assignment, please contact{' '}
            {settings.founderName}
            {settings.phone ? (
              <>
                {' '}at <span className="font-mono text-[#1C261F]">{settings.phone}</span>
              </>
            ) : null}
            .
          </p>
        </Card>
      </div>
    </div>
  );
}
