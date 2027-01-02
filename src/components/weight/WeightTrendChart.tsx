import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatMonthYearLabel } from '../../lib/fees';
import type { WeightLog } from '../../types';

interface WeightTrendChartProps {
  logs: WeightLog[];
  heightClass?: string;
  loading?: boolean;
}

export function getWeightMonthYear(log: WeightLog): string {
  return log.monthYear && /^\d{4}-\d{2}$/.test(log.monthYear)
    ? log.monthYear
    : log.date.slice(0, 7);
}

export function formatWeightMonthShort(monthYear: string): string {
  const full = formatMonthYearLabel(monthYear);
  const parts = full.split(' ');
  if (parts.length !== 2) return monthYear;
  return `${parts[0].slice(0, 3)} ${parts[1]}`;
}

export function computeWeightSummary(logs: WeightLog[]) {
  const sorted = [...logs].sort((a, b) =>
    getWeightMonthYear(a).localeCompare(getWeightMonthYear(b))
  );
  if (sorted.length === 0) {
    return {
      sorted,
      latest: null as WeightLog | null,
      previous: null as WeightLog | null,
      earliest: null as WeightLog | null,
      overallChange: null as number | null,
    };
  }
  const latest = sorted[sorted.length - 1];
  const previous = sorted.length >= 2 ? sorted[sorted.length - 2] : null;
  const earliest = sorted[0];
  const overallChange =
    sorted.length >= 2 ? Number((latest.weightKg - earliest.weightKg).toFixed(1)) : null;

  return { sorted, latest, previous, earliest, overallChange };
}

/**
 * Neutral, informative Recharts line chart for monthly weight history.
 * Intentionally avoids judgmental colors or medical claims.
 */
export function WeightTrendChart({
  logs,
  heightClass = 'h-72',
  loading = false,
}: WeightTrendChartProps) {
  if (loading) {
    return (
      <div
        className={`${heightClass} w-full rounded-sm border border-[#EAE4D7] bg-[#FAF8F3] p-5 flex flex-col justify-end gap-3 animate-pulse`}
        aria-busy="true"
        aria-label="Loading weight chart"
      >
        <div className="flex items-end gap-4 h-full">
          <div className="h-1/3 flex-1 rounded-sm bg-[#EAE4D7]" />
          <div className="h-1/2 flex-1 rounded-sm bg-[#E3DDD0]" />
          <div className="h-2/5 flex-1 rounded-sm bg-[#EAE4D7]" />
          <div className="h-3/4 flex-1 rounded-sm bg-[#E3DDD0]" />
        </div>
        <div className="h-2 w-full rounded-sm bg-[#E3DDD0]" />
      </div>
    );
  }

  const sorted = [...logs].sort((a, b) =>
    getWeightMonthYear(a).localeCompare(getWeightMonthYear(b))
  );
  const data = sorted.map((entry) => {
    const monthKey = getWeightMonthYear(entry);
    return {
      monthKey,
      label: formatWeightMonthShort(monthKey),
      fullLabel: formatMonthYearLabel(monthKey),
      weight: Number(entry.weightKg.toFixed(1)),
    };
  });

  if (data.length === 0) {
    return (
      <p className="py-12 text-center text-sm text-[#6B776E]">
        No monthly weight records available yet.
      </p>
    );
  }

  return (
    <div className={`${heightClass} w-full min-w-0`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 10, right: 16, left: -8, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="#EAE4D7" vertical={false} />
          <XAxis
            dataKey="label"
            tick={{ fill: '#5D6B61', fontSize: 12 }}
            axisLine={{ stroke: '#E3DDD0' }}
            tickLine={false}
          />
          <YAxis
            domain={['dataMin - 1', 'dataMax + 1']}
            tick={{ fill: '#5D6B61', fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v) => `${v} kg`}
          />
          <Tooltip
            contentStyle={{
              backgroundColor: '#FDFCF9',
              border: '1px solid #DFD7C6',
              borderRadius: '2px',
              fontSize: '12px',
            }}
            labelFormatter={(_label, payload) => {
              const item = payload?.[0]?.payload as { fullLabel?: string } | undefined;
              return item?.fullLabel ?? '';
            }}
            formatter={(val) => [`${Number(val).toFixed(1)} kg`, 'Recorded Weight']}
          />
          <Line
            type="monotone"
            dataKey="weight"
            name="Recorded Weight"
            stroke="#3B5245"
            strokeWidth={2}
            dot={{ r: 4, fill: '#3B5245', strokeWidth: 0 }}
            activeDot={{ r: 6, fill: '#1B3B2B' }}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
