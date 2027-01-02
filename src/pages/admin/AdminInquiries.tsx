import { useMemo, useState } from 'react';
import { Check, Eye, Search, Trash2, UserPlus, X } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { inquiriesService, studentsService } from '../../lib/supabase/services';
import type { Inquiry, InquiryStatus } from '../../types';
import { formatDate } from '../../lib/format';
import { isValidFeeDueDay } from '../../lib/fees';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Select, Textarea } from '../../components/ui/Input';
import { Modal } from '../../components/ui/Modal';
import { Pagination } from '../../components/ui/Pagination';
import { EmptyState } from '../../components/ui/States';
import { StatusText, inquiryTone } from '../../components/ui/StatusText';
import { useToast } from '../../components/ui/Toast';

const STATUS_FILTERS: ReadonlyArray<'All' | InquiryStatus> = [
  'All',
  'New',
  'Under Review',
  'Accepted',
  'Rejected',
];

export function AdminInquiries() {
  const {
    inquiries,
    batches,
    isLiveAuth,
    refreshData,
    updateInquiry,
    deleteInquiry,
    createStudent,
  } = useData();
  const { notify } = useToast();

  const [filter, setFilter] = useState<'All' | InquiryStatus>('All');
  const [search, setSearch] = useState('');
  const [sortOrder, setSortOrder] = useState<'newest' | 'oldest' | 'name'>('newest');
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 8;
  const [activeInquiryId, setActiveInquiryId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Inquiry | null>(null);
  const [convertTarget, setConvertTarget] = useState<Inquiry | null>(null);
  const [studentEmail, setStudentEmail] = useState('');
  const [batchId, setBatchId] = useState(batches[0]?.id ?? '');
  const [monthlyFee, setMonthlyFee] = useState('2500');
  const [feeDueDay, setFeeDueDay] = useState(String(new Date().getDate()));
  const [tempPassword, setTempPassword] = useState('');

  const activeInquiry = useMemo(
    () => inquiries.find((i) => i.id === activeInquiryId) ?? null,
    [inquiries, activeInquiryId]
  );

  const visible = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...inquiries]
      .filter((i) => {
        if (filter !== 'All' && i.inquiry_status !== filter) return false;
        if (!q) return true;
        return (
          i.full_name.toLowerCase().includes(q) ||
          i.phone_number.toLowerCase().includes(q) ||
          (i.email ?? '').toLowerCase().includes(q) ||
          i.preferred_class_type.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortOrder === 'name') return a.full_name.localeCompare(b.full_name);
        if (sortOrder === 'oldest') return a.created_at.localeCompare(b.created_at);
        return b.created_at.localeCompare(a.created_at);
      });
  }, [inquiries, filter, search, sortOrder]);

  const paginated = useMemo(() => {
    const maxPage = Math.max(1, Math.ceil(visible.length / PAGE_SIZE));
    const safePage = Math.min(page, maxPage);
    return visible.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);
  }, [visible, page]);

  const setStatus = async (inq: Inquiry, nextStatus: InquiryStatus) => {
    if (isLiveAuth) {
      const res = await inquiriesService.updateStatus(inq.id, { inquiry_status: nextStatus });
      if (res.error) {
        notify('Update failed', res.error, 'error');
        return;
      }
    }
    updateInquiry(inq.id, { inquiry_status: nextStatus });
    notify('Application updated', `${inq.full_name} marked as ${nextStatus}.`);
  };

  const openCreateStudent = (inq: Inquiry) => {
    setConvertTarget(inq);
    setStudentEmail(inq.email ?? '');
    const preferredMode = inq.preferred_class_type === 'Personal Yoga' ? 'Personal' : 'Group';
    setBatchId(batches.find((b) => b.mode === preferredMode)?.id ?? batches[0]?.id ?? '');
    setMonthlyFee('2500');
    setFeeDueDay(String(new Date().getDate()));
    setTempPassword('');
  };

  const handleCreateStudent = async () => {
    if (!convertTarget) return;
    if (!studentEmail.trim() || !studentEmail.includes('@')) {
      notify('Valid email required', 'Enter an email address for the student portal login.', 'error');
      return;
    }
    if (tempPassword.length < 8) {
      notify('Password required', 'Set an initial password of at least 8 characters.', 'error');
      return;
    }
    const fee = Math.max(0, Number(monthlyFee) || 0);
    const dueDayNum = Number(feeDueDay);
    if (!Number.isInteger(dueDayNum) || !isValidFeeDueDay(dueDayNum)) {
      notify('Invalid fee due day', 'Enter a whole number between 1 and 31.', 'error');
      return;
    }
    const classType: 'Personal' | 'Group' =
      convertTarget.preferred_class_type === 'Personal Yoga' ? 'Personal' : 'Group';

    if (isLiveAuth) {
      const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        batchId ?? ''
      );
      const apiRes = await studentsService.createViaAdminApi({
        email: studentEmail.trim(),
        password: tempPassword,
        full_name: convertTarget.full_name,
        age: convertTarget.age,
        phone_number: convertTarget.phone_number,
        emergency_contact_name: convertTarget.emergency_contact_name,
        emergency_contact_phone: convertTarget.emergency_contact_phone,
        class_type: classType === 'Personal' ? 'personal' : 'group',
        fee_due_day: dueDayNum,
        batch_id: isUuid ? batchId : undefined,
        monthly_fee_amount: fee > 0 ? fee : undefined,
      });
      if (apiRes.error) {
        notify('Could not create account', apiRes.error, 'error');
        return;
      }
      const inqPatchRes = await inquiriesService.updateStatus(convertTarget.id, {
        student_account_created: true,
      });
      if (inqPatchRes.error) {
        notify('Account created, inquiry flag warning', inqPatchRes.error, 'error');
      }
      await refreshData();
      notify(
        'Student account created',
        `${convertTarget.full_name} can now sign in to the Student Portal.`
      );
      setConvertTarget(null);
      setTempPassword('');
      return;
    }

    const result = createStudent({
      fullName: convertTarget.full_name,
      age: convertTarget.age,
      email: studentEmail.trim(),
      phone: convertTarget.phone_number,
      dateOfBirth: '',
      classType,
      batchId,
      status: 'Active',
      wellnessGoal: convertTarget.wellness_goals || 'General yoga & wellness practice.',
      healthNotes: [
        `Age: ${convertTarget.age}`,
        convertTarget.gender ? `Gender: ${convertTarget.gender}` : null,
        `Experience: ${convertTarget.previous_experience}`,
        `Preferred timing: ${convertTarget.preferred_class_timing}`,
        convertTarget.additional_information ? `Notes: ${convertTarget.additional_information}` : null,
      ]
        .filter(Boolean)
        .join(' · '),
      emergencyContact: `${convertTarget.emergency_contact_name} (${convertTarget.emergency_contact_phone})`,
      emergencyContactName: convertTarget.emergency_contact_name,
      emergencyContactPhone: convertTarget.emergency_contact_phone,
      monthlyFeeAmount: fee,
      feeDueDay: dueDayNum,
      portalPassword: tempPassword,
    });

    if (!result.ok) {
      notify('Could not create account', result.error, 'error');
      return;
    }

    updateInquiry(convertTarget.id, { student_account_created: true });
    notify('Student account created', `${convertTarget.full_name} can now sign in to the Student Portal.`);
    setConvertTarget(null);
    setTempPassword('');
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">
            Admissions &amp; Inquiries
          </p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Coaching Applications
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            Review incoming applications, update statuses, and create student accounts only after
            acceptance.
          </p>
        </div>
      </div>

      {/* Search + Status Filter */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative w-full lg:max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7C8980]" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search name, phone, email, or class type..."
            className="w-full rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] py-2 pl-9 pr-3 text-sm text-[#1C261F] placeholder:text-[#8A948D] focus:border-[#1B3B2B] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="Sort inquiries"
            value={sortOrder}
            onChange={(e) => {
              setSortOrder(e.target.value as 'newest' | 'oldest' | 'name');
              setPage(1);
            }}
            className="rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-xs text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none"
          >
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="name">Name (A–Z)</option>
          </select>

          <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1 w-fit max-w-full">
            {STATUS_FILTERS.map((status) => (
              <button
                key={status}
                type="button"
                onClick={() => {
                  setFilter(status);
                  setPage(1);
                }}
                className={`rounded-sm px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === status
                    ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                    : 'text-[#526056] hover:text-[#163324]'
                }`}
              >
                {status}
              </button>
            ))}
          </div>
        </div>
      </div>

      {visible.length === 0 ? (
        <EmptyState
          title={
            inquiries.length === 0
              ? 'No new applications received.'
              : 'No applications match this filter'
          }
          description="Applications submitted from the public Apply for Classes form will appear here."
        />
      ) : (
        <Card padding="none">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-5 py-3 font-medium">Applicant</th>
                  <th className="px-5 py-3 font-medium">Class Preference</th>
                  <th className="px-5 py-3 font-medium">Submitted</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {paginated.map((inq) => (
                  <tr key={inq.id} className="hover:bg-[#FAF8F3]/70">
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-[#1C261F]">{inq.full_name}</p>
                      <p className="text-xs text-[#6B776E] tabular-nums">
                        Age {inq.age} · {inq.phone_number}
                        {inq.email ? ` · ${inq.email}` : ''}
                      </p>
                    </td>
                    <td className="px-5 py-3.5 text-[#3A473E]">
                      <p className="text-sm">{inq.preferred_class_type}</p>
                      <p className="text-xs text-[#6B776E]">{inq.preferred_class_timing}</p>
                    </td>
                    <td className="px-5 py-3.5 font-mono text-xs text-[#5D6B61] tabular-nums whitespace-nowrap">
                      {formatDate(inq.created_at)}
                    </td>
                    <td className="px-5 py-3.5">
                      <StatusText label={inq.inquiry_status} tone={inquiryTone(inq.inquiry_status)} />
                      {inq.student_account_created && (
                        <p className="mt-0.5 text-[11px] text-[#1F5135]">Account created</p>
                      )}
                    </td>
                    <td className="px-5 py-3.5 text-right">
                      <div className="inline-flex items-center gap-2">
                        <Button
                          size="sm"
                          variant="outline"
                          leftIcon={<Eye className="h-3.5 w-3.5" />}
                          onClick={() => setActiveInquiryId(inq.id)}
                        >
                          Review
                        </Button>
                        {inq.inquiry_status === 'Accepted' && !inq.student_account_created && (
                          <Button
                            size="sm"
                            variant="secondary"
                            leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                            onClick={() => openCreateStudent(inq)}
                          >
                            Create Account
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <Pagination
            currentPage={page}
            totalItems={visible.length}
            pageSize={PAGE_SIZE}
            onPageChange={setPage}
          />
        </Card>
      )}

      {/* Individual Application Review Modal */}
      <Modal
        open={Boolean(activeInquiry)}
        onClose={() => setActiveInquiryId(null)}
        title={activeInquiry?.full_name ?? 'Application'}
        description={
          activeInquiry
            ? `Submitted ${formatDate(activeInquiry.created_at)} · ${activeInquiry.preferred_class_type}`
            : ''
        }
        size="lg"
        footer={
          activeInquiry && (
            <div className="flex w-full flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => setDeleteTarget(activeInquiry)}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#8F2D27] hover:underline cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Application
              </button>

              <div className="flex flex-wrap items-center gap-2">
                {activeInquiry.inquiry_status !== 'Rejected' && (
                  <Button
                    size="sm"
                    variant="outline"
                    leftIcon={<X className="h-3.5 w-3.5" />}
                    onClick={() => setStatus(activeInquiry, 'Rejected')}
                  >
                    Reject
                  </Button>
                )}
                {activeInquiry.inquiry_status !== 'Accepted' && (
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<Check className="h-3.5 w-3.5" />}
                    onClick={() => setStatus(activeInquiry, 'Accepted')}
                  >
                    Accept Applicant
                  </Button>
                )}
                {activeInquiry.inquiry_status === 'Accepted' && !activeInquiry.student_account_created && (
                  <Button
                    size="sm"
                    variant="primary"
                    leftIcon={<UserPlus className="h-3.5 w-3.5" />}
                    onClick={() => {
                      setActiveInquiryId(null);
                      openCreateStudent(activeInquiry);
                    }}
                  >
                    Create Student Account
                  </Button>
                )}
              </div>
            </div>
          )
        }
      >
        {activeInquiry && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE4D7] pb-4">
              <div>
                <p className="text-xs text-[#6B776E]">Current Status</p>
                <StatusText
                  label={activeInquiry.inquiry_status}
                  tone={inquiryTone(activeInquiry.inquiry_status)}
                  className="mt-1 text-sm"
                />
              </div>

              <select
                aria-label="Change application status"
                value={activeInquiry.inquiry_status}
                onChange={(e) => setStatus(activeInquiry, e.target.value as InquiryStatus)}
                className="rounded-sm border border-[#D8D0C0] bg-[#FDFCF9] px-3 py-2 text-xs text-[#1C261F] focus:border-[#1B3B2B] focus:outline-none"
              >
                <option value="New">New</option>
                <option value="Under Review">Under Review</option>
                <option value="Accepted">Accepted</option>
                <option value="Rejected">Rejected</option>
              </select>
            </div>

            <dl className="grid grid-cols-1 gap-x-6 gap-y-4 text-sm sm:grid-cols-2">
              <div>
                <dt className="text-xs text-[#6B776E]">Age / Gender</dt>
                <dd className="mt-0.5 text-[#1C261F] tabular-nums">
                  {activeInquiry.age} years
                  {activeInquiry.gender ? ` · ${activeInquiry.gender}` : ' · Not specified'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B776E]">Phone Number</dt>
                <dd className="mt-0.5 font-mono text-xs text-[#1C261F] tabular-nums">
                  {activeInquiry.phone_number}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B776E]">Email Address</dt>
                <dd className="mt-0.5 text-[#1C261F]">
                  {activeInquiry.email || 'Not provided'}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B776E]">Emergency Contact</dt>
                <dd className="mt-0.5 text-[#1C261F] tabular-nums">
                  {activeInquiry.emergency_contact_name} · {activeInquiry.emergency_contact_phone}
                </dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B776E]">Preferred Class Type</dt>
                <dd className="mt-0.5 text-[#1C261F]">{activeInquiry.preferred_class_type}</dd>
              </div>
              <div>
                <dt className="text-xs text-[#6B776E]">Preferred Timing</dt>
                <dd className="mt-0.5 text-[#1C261F]">{activeInquiry.preferred_class_timing}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#6B776E]">Previous Yoga Experience</dt>
                <dd className="mt-0.5 text-[#1C261F]">{activeInquiry.previous_experience}</dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#6B776E]">Fitness / Wellness Goals</dt>
                <dd className="mt-0.5 leading-relaxed text-[#455349]">
                  {activeInquiry.wellness_goals || 'Not provided'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-xs text-[#6B776E]">Additional Information</dt>
                <dd className="mt-0.5 leading-relaxed text-[#455349]">
                  {activeInquiry.additional_information || 'None provided'}
                </dd>
              </div>
            </dl>

            <div className="border-t border-[#EAE4D7] pt-4 space-y-2">
              <Textarea
                label="Admin review notes"
                rows={3}
                value={activeInquiry.admin_notes ?? ''}
                onChange={(e) =>
                  updateInquiry(activeInquiry.id, { admin_notes: e.target.value })
                }
                placeholder="Add consultation notes, schedule match, or follow-up details..."
              />
              {isLiveAuth && (
                <div className="flex justify-end">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      const target = activeInquiry;
                      void (async () => {
                        const res = await inquiriesService.updateStatus(target.id, {
                          admin_notes: target.admin_notes ?? '',
                        });
                        if (res.error) {
                          notify('Could not save notes', res.error, 'error');
                          return;
                        }
                        await refreshData();
                        notify('Notes saved', `Review notes updated for ${target.full_name}.`);
                      })();
                    }}
                  >
                    Save Notes
                  </Button>
                </div>
              )}
            </div>

            {activeInquiry.student_account_created && (
              <p className="text-xs font-medium text-[#1F5135]">
                A private student portal account has already been created for this applicant.
              </p>
            )}
          </div>
        )}
      </Modal>

      {/* Create Student Account Modal (ONLY accessible after accepting) */}
      <Modal
        open={Boolean(convertTarget)}
        onClose={() => setConvertTarget(null)}
        title="Create Student Account"
        description={
          convertTarget
            ? `Provision a private Student Portal login for accepted applicant ${convertTarget.full_name}.`
            : ''
        }
        size="sm"
        footer={
          <>
            <Button variant="outline" onClick={() => setConvertTarget(null)}>
              Cancel
            </Button>
            <Button onClick={handleCreateStudent}>Create Student Account</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Input
            label="Student login email"
            type="email"
            required
            placeholder="Enter student email address"
            helper={
              convertTarget && !convertTarget.email
                ? 'Applicant did not provide an email — please enter one to enable portal sign-in.'
                : undefined
            }
            value={studentEmail}
            onChange={(e) => setStudentEmail(e.target.value)}
          />
          <Select
            label="Assign batch"
            value={batchId}
            onChange={(e) => setBatchId(e.target.value)}
            options={batches.map((b) => ({ label: `${b.name} (${b.startTime})`, value: b.id }))}
          />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Input
              label="Monthly fee amount"
              type="number"
              min={0}
              value={monthlyFee}
              onChange={(e) => setMonthlyFee(e.target.value)}
            />
            <Input
              label="Fee due day (1–31)"
              type="number"
              min={1}
              max={31}
              step={1}
              required
              helper="Shorter months adjust automatically."
              value={feeDueDay}
              onChange={(e) => setFeeDueDay(e.target.value)}
            />
          </div>
          <Input
            label="Initial student portal password"
            type="password"
            required
            placeholder="Minimum 8 characters"
            value={tempPassword}
            onChange={(e) => setTempPassword(e.target.value)}
          />
        </div>
      </Modal>
      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onClose={() => setDeleteTarget(null)}
        title="Delete application"
        description={`Permanently delete ${deleteTarget?.full_name ?? ''}'s coaching inquiry?`}
        detail="Consider setting the status to Rejected if you prefer to retain admission history."
        confirmLabel="Delete Application"
        onConfirm={() => {
          if (!deleteTarget) return;
          const target = deleteTarget;
          void (async () => {
            if (isLiveAuth) {
              const res = await inquiriesService.delete(target.id);
              if (res.error) {
                notify('Could not delete application', res.error, 'error');
                return;
              }
              await refreshData();
            } else {
              deleteInquiry(target.id);
            }
            setActiveInquiryId(null);
            notify('Application deleted', `${target.full_name} removed.`);
          })();
        }}
      />
    </div>
  );
}
