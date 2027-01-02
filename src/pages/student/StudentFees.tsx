import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { formatCurrency, formatDate } from '../../lib/format';
import { formatOrdinalDay, getFeeCategory } from '../../lib/fees';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';
import { StatusText, feeStatusTone } from '../../components/ui/StatusText';

export function StudentFees() {
  const { currentStudent, fees, settings } = useData();

  const myFees = useMemo(() => {
    if (!currentStudent) return [];
    return [...fees]
      .filter((f) => f.studentId === currentStudent.id)
      .sort((a, b) => b.dueDate.localeCompare(a.dueDate));
  }, [currentStudent, fees]);

  if (!currentStudent) {
    return (
      <EmptyState
        title="Fee ledger unavailable"
        description="Sign in with a linked student account to view tuition records."
      />
    );
  }

  const admissionFee = myFees.find((f) => getFeeCategory(f) === 'admission') ?? null;
  const monthlyFees = myFees.filter((f) => getFeeCategory(f) === 'monthly');
  const latestMonthly = monthlyFees[0] ?? null;

  const paidTotal = myFees
    .filter((f) => f.status === 'Paid')
    .reduce((sum, f) => sum + f.amount, 0);
  const outstandingTotal = myFees
    .filter((f) => f.status !== 'Paid')
    .reduce((sum, f) => sum + f.amount, 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">My Fees</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Fee &amp; Payment History
          </h1>
          <p className="mt-1 text-sm text-[#5D6B61]">
            View your admission fee status, monthly coaching dues, and verified payment history.
          </p>
        </div>

        <p className="inline-flex items-center gap-1.5 text-xs text-[#6B776E]">
          <Lock className="h-3.5 w-3.5" />
          Read-only — verified by Babita Fitness
        </p>
      </div>

      {/* 8.6 Student Fee Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Admission Fee Status</p>
          {admissionFee ? (
            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <StatusText
                  label={admissionFee.status}
                  tone={feeStatusTone(admissionFee.status)}
                  className="text-sm"
                />
                <span className="font-mono text-sm font-medium text-[#163324] tabular-nums">
                  {formatCurrency(admissionFee.amount, settings.currencySymbol)}
                </span>
              </div>
              <p className="text-[11px] text-[#6B776E]">
                {admissionFee.paidDate
                  ? `Paid ${formatDate(admissionFee.paidDate)} · ${admissionFee.paymentMethod ?? ''}`
                  : `Due ${formatDate(admissionFee.dueDate)}`}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#6B776E]">Not billed</p>
          )}
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Monthly Fee Status</p>
          {latestMonthly ? (
            <div className="mt-2 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <StatusText
                  label={latestMonthly.status}
                  tone={feeStatusTone(latestMonthly.status)}
                  className="text-sm"
                />
                <span className="font-mono text-sm font-medium text-[#163324] tabular-nums">
                  {formatCurrency(latestMonthly.amount, settings.currencySymbol)}
                </span>
              </div>
              <p className="text-[11px] text-[#6B776E]">
                {latestMonthly.billingPeriod} · Due {formatDate(latestMonthly.dueDate)}
              </p>
            </div>
          ) : (
            <p className="mt-2 text-sm text-[#6B776E]">No monthly records</p>
          )}
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Outstanding Balance</p>
          <p
            className={`mt-2 font-mono text-2xl font-medium tabular-nums ${
              outstandingTotal > 0 ? 'text-[#8F2D27]' : 'text-[#163324]'
            }`}
          >
            {formatCurrency(outstandingTotal, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">
            {outstandingTotal > 0 ? 'Pending + overdue amount' : 'All dues settled'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Total Settled</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#1F5135] tabular-nums">
            {formatCurrency(paidTotal, settings.currencySymbol)}
          </p>
          <p className="mt-1 text-[11px] text-[#6B776E]">
            Monthly due day: {formatOrdinalDay(currentStudent.feeDueDay)}
          </p>
        </Card>
      </div>

      {/* Previous Payment History */}
      {myFees.length === 0 ? (
        <EmptyState
          title="No payment records available."
          description="Admission and monthly tuition records posted by the studio administrator will appear here."
        />
      ) : (
        <Card padding="none">
          <div className="border-b border-[#EAE4D7] px-6 py-4">
            <h2 className="font-serif text-lg font-medium text-[#163324]">
              Previous Payment History
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-6 py-3 font-medium">Type / Billing Period</th>
                  <th className="px-6 py-3 font-medium">Due Date</th>
                  <th className="px-6 py-3 font-medium">Payment Date</th>
                  <th className="px-6 py-3 font-medium">Payment Mode</th>
                  <th className="px-6 py-3 font-medium text-right">Amount</th>
                  <th className="px-6 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {myFees.map((fee) => {
                  const isAdmission = getFeeCategory(fee) === 'admission';
                  return (
                    <tr key={fee.id}>
                      <td className="px-6 py-3.5">
                        <p className="font-medium text-[#1C261F]">{fee.billingPeriod}</p>
                        <p className="text-[11px] text-[#5F7A61]">
                          {isAdmission ? 'One-time admission' : 'Monthly coaching'}
                        </p>
                      </td>
                      <td className="px-6 py-3.5 whitespace-nowrap">
                        <p className="font-mono text-xs text-[#1C261F] tabular-nums">
                          {formatDate(fee.dueDate)}
                        </p>
                        {fee.dueDateOverridden && !isAdmission && (
                          <p className="text-[11px] text-[#8C5B18]">Custom date</p>
                        )}
                      </td>
                      <td className="px-6 py-3.5 font-mono text-xs text-[#5D6B61] tabular-nums">
                        {fee.paidDate ? formatDate(fee.paidDate) : '—'}
                      </td>
                      <td className="px-6 py-3.5 text-xs text-[#6B776E]">
                        {fee.paymentMethod ?? '—'}
                      </td>
                      <td className="px-6 py-3.5 text-right font-mono text-xs text-[#1C261F] tabular-nums">
                        {formatCurrency(fee.amount, settings.currencySymbol)}
                      </td>
                      <td className="px-6 py-3.5">
                        <StatusText label={fee.status} tone={feeStatusTone(fee.status)} />
                      </td>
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
