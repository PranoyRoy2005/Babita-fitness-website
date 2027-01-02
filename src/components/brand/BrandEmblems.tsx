interface FounderEmblemProps {
  name: string;
  role: string;
  brandName: string;
}

function LotusMark({ className = 'h-12 w-12' }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M32 12c-6 9-9 17-9 24 0 5.5 4 10.5 9 12.5 5-2 9-7 9-12.5 0-7-3-15-9-24Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path
        d="M14 31c3 8.5 8.5 14 16 17-3-6.5-8.5-13-16-17Zm36 0c-7.5 4-13 10.5-16 17 7.5-3 13-8.5 16-17Z"
        stroke="currentColor"
        strokeWidth="1.4"
      />
      <path d="M18 52h28" stroke="currentColor" strokeWidth="1.2" strokeLinecap="round" />
    </svg>
  );
}

/**
 * Editorial portrait placeholder displayed until an authentic photograph
 * of Babita Roy is provided. Never substitutes stock imagery as the founder.
 */
export function FounderPortraitFrame({ name, role, brandName }: FounderEmblemProps) {
  return (
    <div className="flex aspect-[3/4] w-full flex-col items-center justify-between rounded-sm border border-[#DED6C6] bg-[#1B3B2B] p-8 text-center text-[#FDFCF9]">
      <p className="text-[11px] font-medium tracking-[0.2em] uppercase text-[#B9C8B9]">
        {brandName}
      </p>

      <div className="flex flex-col items-center gap-5">
        <div className="flex h-24 w-24 items-center justify-center rounded-full border border-[#476B55] bg-[#142D20] text-[#DCE5DC]">
          <LotusMark className="h-12 w-12" />
        </div>
        <div className="space-y-1.5">
          <p className="font-serif text-3xl font-medium tracking-tight text-[#FDFCF9]">{name}</p>
          <p className="text-xs tracking-wide text-[#DCE5DC]">{role}</p>
        </div>
      </div>

      <p className="text-[11px] text-[#B9C8B9]">
        Official studio portrait will be added soon.
      </p>
    </div>
  );
}

interface ProgramVisualPanelProps {
  category: 'Personal Coaching' | 'Group Class' | 'Restorative';
  label: string;
  compact?: boolean;
}

/**
 * Serene architectural graphic panel for yoga programs so illustrative
 * stock people are never presented as Babita Fitness students.
 */
export function ProgramVisualPanel({ category, label, compact = false }: ProgramVisualPanelProps) {
  const isPersonal = category === 'Personal Coaching';
  const isRestorative = category === 'Restorative';

  const surface = isPersonal
    ? 'bg-[#1B3B2B] text-[#FDFCF9] border-[#1B3B2B]'
    : isRestorative
    ? 'bg-[#E9EFE8] text-[#163324] border-[#D3DDD1]'
    : 'bg-[#F4F0E7] text-[#163324] border-[#E3DDD0]';

  const subText = isPersonal ? 'text-[#DCE5DC]' : 'text-[#5F7A61]';
  const iconTone = isPersonal ? 'text-[#DCE5DC]' : 'text-[#254F3A]';
  const ringTone = isPersonal ? 'border-[#33664C] bg-[#142D20]' : 'border-[#D4CFC2] bg-[#FDFCF9]';

  return (
    <div
      className={`flex w-full flex-col items-center justify-center border text-center ${
        compact ? 'aspect-[16/10] p-8' : 'h-full min-h-[260px] p-10'
      } ${surface}`}
    >
      <div
        className={`flex h-16 w-16 items-center justify-center rounded-full border ${ringTone} ${iconTone}`}
      >
        <LotusMark className="h-8 w-8" />
      </div>
      <p className={`mt-5 text-[11px] font-medium tracking-[0.18em] uppercase ${subText}`}>
        {category}
      </p>
      <p className="mt-2 max-w-xs font-serif text-xl font-medium leading-snug">{label}</p>
    </div>
  );
}
