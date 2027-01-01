import { cn } from '../../lib/format';

export type SemanticTone = 'positive' | 'warning' | 'danger' | 'neutral' | 'earth';

const toneClasses: Record<SemanticTone, string> = {
  positive: 'text-[#1F5135]',
  warning: 'text-[#8C5B18]',
  danger: 'text-[#8F2D27]',
  neutral: 'text-[#5D6B61]',
  earth: 'text-[#6E523B]',
};

/**
 * Clean, unboxed semantic status label adhering to strict zero-pill discipline.
 */
export function StatusText({
  label,
  tone = 'neutral',
  className,
}: {
  label: string;
  tone?: SemanticTone;
  className?: string;
}) {
  return (
    <span className={cn('inline-block text-xs font-medium whitespace-nowrap', toneClasses[tone], className)}>
      {label}
    </span>
  );
}

export function studentStatusTone(status: string): SemanticTone {
  if (status === 'Active') return 'positive';
  if (status === 'Paused') return 'warning';
  return 'neutral';
}

export function feeStatusTone(status: string): SemanticTone {
  if (status === 'Paid') return 'positive';
  if (status === 'Pending') return 'warning';
  return 'danger';
}

export function attendanceTone(status: string): SemanticTone {
  if (status === 'Present') return 'positive';
  if (status === 'Trainer Off' || status === 'Excused') return 'neutral';
  return 'danger';
}

export function inquiryTone(status: string): SemanticTone {
  if (status === 'New') return 'earth';
  if (status === 'Under Review') return 'warning';
  if (status === 'Accepted') return 'positive';
  if (status === 'Rejected') return 'danger';
  return 'neutral';
}
