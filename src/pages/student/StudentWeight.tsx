import { useMemo } from 'react';
import { Lock } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { formatDate } from '../../lib/format';
import { formatMonthYearLabel } from '../../lib/fees';
import {
  WeightTrendChart,
  computeWeightSummary,
  getWeightMonthYear,
} from '../../components/weight/WeightTrendChart';
import { Card, CardDescription, CardHeader, CardTitle } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/States';

export function StudentWeight() {
  const { currentStudent, weightLogs, settings } = useData();

  const summary = useMemo(() => {
    if (!currentStudent) return computeWeightSummary([]);
    const myLogs = weightLogs.filter((w) => w.studentId === currentStudent.id);
    return computeWeightSummary(myLogs);
  }, [currentStudent, weightLogs]);

  if (!currentStudent) {
    return (
      <EmptyState
        title="Progress tracker unavailable"
        description="Sign in with a linked student account to view your weight progress."
      />
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">My Weight Progress</p>
          <h1 className="mt-1 font-serif text-3xl font-medium text-[#163324]">
            Monthly Weight History
          </h1>
        </div>
        <p className="inline-flex items-center gap-1.5 text-xs text-[#6B776E]">
          <Lock className="h-3.5 w-3.5" />
          Recorded monthly by {settings.founderName}
        </p>
      </div>

      {/* 4 Neutral Summary Cards */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Latest Recorded Weight</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.latest ? `${summary.latest.weightKg.toFixed(1)} kg` : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">
            {summary.latest ? formatMonthYearLabel(getWeightMonthYear(summary.latest)) : 'No record'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Previous Recorded Weight</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.previous ? `${summary.previous.weightKg.toFixed(1)} kg` : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">
            {summary.previous
              ? formatMonthYearLabel(getWeightMonthYear(summary.previous))
              : 'Requires 2+ months'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Overall Weight Change</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.overallChange !== null
              ? `${summary.overallChange > 0 ? '+' : ''}${summary.overallChange.toFixed(1)} kg`
              : '—'}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">
            {summary.earliest && summary.latest && summary.sorted.length >= 2
              ? `Since ${formatMonthYearLabel(getWeightMonthYear(summary.earliest))}`
              : 'First entry baseline'}
          </p>
        </Card>

        <Card padding="md">
          <p className="text-xs text-[#5D6B61]">Months Recorded</p>
          <p className="mt-2 font-mono text-2xl font-medium text-[#163324] tabular-nums">
            {summary.sorted.length}
          </p>
          <p className="mt-1 text-xs text-[#6B776E]">Monthly check-in log</p>
        </Card>
      </div>

      {/* Neutral Weight Progress Chart */}
      <Card padding="md">
        <CardHeader>
          <div>
            <CardTitle>Weight Progress Chart</CardTitle>
            <CardDescription>
              Neutral overview of your monthly recorded weights over time.
            </CardDescription>
          </div>
        </CardHeader>
        <div className="mt-5">
          <WeightTrendChart logs={summary.sorted} heightClass="h-72" />
        </div>
      </Card>

      {/* Monthly Weight Records Table */}
      <Card padding="none">
        <div className="border-b border-[#EAE4D7] px-6 py-4">
          <h2 className="font-serif text-lg font-medium text-[#163324]">Monthly Weight Records</h2>
        </div>
        {summary.sorted.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-[#6B776E]">
            No monthly weight readings have been recorded yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#EAE4D7] bg-[#FAF8F3] text-xs text-[#5D6B61]">
                <tr>
                  <th className="px-6 py-3 font-medium">Month &amp; Year</th>
                  <th className="px-6 py-3 font-medium">Recorded Date</th>
                  <th className="px-6 py-3 font-medium text-right">Weight (kg)</th>
                  <th className="px-6 py-3 font-medium">Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFEAE0]">
                {[...summary.sorted].reverse().map((entry) => (
                  <tr key={entry.id}>
                    <td className="px-6 py-3.5 font-medium text-[#1C261F]">
                      {formatMonthYearLabel(getWeightMonthYear(entry))}
                    </td>
                    <td className="px-6 py-3.5 font-mono text-xs text-[#5D6B61] tabular-nums">
                      {formatDate(entry.date)}
                    </td>
                    <td className="px-6 py-3.5 text-right font-mono text-xs font-medium text-[#1C261F] tabular-nums">
                      {entry.weightKg.toFixed(1)} kg
                    </td>
                    <td className="px-6 py-3.5 text-xs text-[#6B776E]">{entry.notes || '—'}</td>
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
