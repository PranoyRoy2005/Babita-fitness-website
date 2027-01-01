import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { STUDIO_IMAGES } from '../../lib/images';
import { formatCurrency } from '../../lib/format';
import { SafeImage } from '../../components/ui/SafeImage';

const FILTERS = ['All', 'Personal Coaching', 'Group Class', 'Restorative'] as const;

export function ProgramsPage() {
  const { programs, settings } = useData();
  const [searchParams] = useSearchParams();
  const initialParam = searchParams.get('category');

  const [filter, setFilter] = useState<(typeof FILTERS)[number]>(() => {
    if (initialParam === 'Personal') return 'Personal Coaching';
    if (initialParam === 'Group') return 'Group Class';
    return 'All';
  });

  const visiblePrograms = useMemo(() => {
    if (filter === 'All') return programs;
    return programs.filter((p) => p.category === filter);
  }, [filter, programs]);

  return (
    <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10 lg:py-20">
      <div className="flex flex-col gap-6 border-b border-[#E3DDD0] pb-8 lg:flex-row lg:items-end lg:justify-between">
        <div className="max-w-2xl">
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Yoga Programs</p>
          <h1 className="mt-2 font-serif text-4xl font-medium text-[#163324] sm:text-5xl">
            Personal &amp; group yoga coaching
          </h1>
          <p className="mt-3 text-[15px] leading-relaxed text-[#4F5D53]">
            Program details, timings, and fees remain fully editable inside Admin Settings. Contact
            the studio directly for current availability and pricing.
          </p>
        </div>

        <div className="inline-flex flex-wrap items-center gap-1 rounded-sm border border-[#DFD7C6] bg-[#F3EFE6] p-1">
          {FILTERS.map((item) => (
            <button
              key={item}
              type="button"
              onClick={() => setFilter(item)}
              className={`rounded-sm px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                filter === item
                  ? 'bg-[#FDFCF9] text-[#163324] shadow-[0_1px_2px_rgba(20,45,32,0.08)]'
                  : 'text-[#526056] hover:text-[#163324]'
              }`}
            >
              {item}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-12 space-y-10">
        {visiblePrograms.map((program) => {
          const feeLabel =
            program.monthlyFee > 0
              ? `${formatCurrency(program.monthlyFee, settings.currencySymbol)} / month`
              : program.priceNote || 'Shared upon inquiry';

          return (
            <article
              key={program.id}
              className="grid grid-cols-1 overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#FDFCF9] lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <SafeImage
                  src={STUDIO_IMAGES[program.imageKey]}
                  alt={program.name}
                  fallbackTitle={program.name}
                  className="h-full min-h-[260px] w-full object-cover object-top"
                />
              </div>

              <div className="flex flex-col justify-between p-7 lg:col-span-7 lg:p-9">
                <div>
                  <p className="text-xs text-[#6B776E]">
                    {program.category} · {program.level} · {program.durationMinutes} min
                  </p>
                  <div className="mt-2 flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                    <h2 className="font-serif text-2xl font-medium text-[#163324] sm:text-3xl">
                      {program.name}
                    </h2>
                    <p className="font-mono text-xs font-medium text-[#1B3B2B] tabular-nums whitespace-nowrap">
                      {feeLabel}
                    </p>
                  </div>
                  <p className="mt-3 text-sm leading-relaxed text-[#4F5D53]">{program.summary}</p>
                  <p className="mt-2 text-xs text-[#73573E]">
                    {program.scheduleNote || program.sessionsPerWeek}
                  </p>

                  <ul className="mt-5 space-y-2 border-t border-[#ECE6DA] pt-5">
                    {program.highlights.map((highlight) => (
                      <li key={highlight} className="flex items-start gap-2.5 text-sm text-[#3A473E]">
                        <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
                        <span>{highlight}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-7 pt-2">
                  <Link
                    to={`/apply?program=${program.id}`}
                    className="inline-flex items-center gap-2 rounded-sm bg-[#1B3B2B] px-5 py-2.5 text-sm font-medium text-[#FDFCF9] hover:bg-[#142D20] transition-colors"
                  >
                    Apply for Classes
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
