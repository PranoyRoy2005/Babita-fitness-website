import { Link } from 'react-router-dom';
import { ArrowRight, Award } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { FounderPortraitFrame } from '../../components/brand/BrandEmblems';
import { SafeImage } from '../../components/ui/SafeImage';
import { safeImageUrl } from '../../lib/media';

const PHILOSOPHY_PILLARS = [
  {
    num: '01.',
    title: 'Consistency',
    description: 'Sustainable daily rhythm builds lasting results without exhaustion.',
  },
  {
    num: '02.',
    title: 'Flexibility & Wellness',
    description: 'Mindful movement supports joint comfort, mobility, strength, and posture.',
  },
  {
    num: '03.',
    title: 'Mind-Body Balance',
    description: 'Breath awareness anchors every session for calmer daily focus.',
  },
  {
    num: '04.',
    title: 'Personal Guidance',
    description: 'Clear cues and individualized attention keep practice safe and welcoming.',
  },
];

export function AboutPage() {
  const { settings, achievements } = useData();
  const paragraphs = settings.founderBioFull.split(/\n\n+/).filter(Boolean);
  const verifiedAchievements = achievements.filter((item) => !item.isPlaceholder);
  const founderImage = safeImageUrl(settings.founderImageUrl);
  const founderAlt =
    settings.founderImageAlt?.trim() || `${settings.founderName}, ${settings.founderRole}`;
  const founderCaption = settings.founderImageCaption?.trim();

  return (
    <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-10 lg:py-20">
      <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          {founderImage ? (
            <div className="aspect-[4/5] overflow-hidden rounded-sm border border-[#DDD5C5] bg-[#EAE4D7]">
              <SafeImage
                src={founderImage}
                alt={founderAlt}
                fallbackTitle={settings.founderName}
                className="h-full w-full object-cover object-top"
              />
            </div>
          ) : (
            <FounderPortraitFrame
              name={settings.founderName}
              role={settings.founderRole}
              brandName={settings.brandName}
            />
          )}
          <div className="mt-4 text-xs text-[#5D6B61]">
            <p className="font-medium text-[#163324]">{settings.founderName}</p>
            <p className="mt-0.5">
              {founderCaption || `${settings.founderRole} · ${settings.brandName}`}
            </p>
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <p className="text-xs font-medium tracking-wide text-[#5F7A61]">About the Founder</p>
          <h1 className="font-serif text-4xl font-medium leading-tight text-[#163324] sm:text-5xl">
            Meet {settings.founderName}
          </h1>
          <div className="space-y-4 text-[15px] leading-[1.8] text-[#455349] max-w-2xl">
            {paragraphs.map((para, idx) => (
              <p key={idx}>{para}</p>
            ))}
          </div>

          <div className="grid grid-cols-1 gap-6 border-t border-[#E3DDD0] pt-6 sm:grid-cols-2">
            <div>
              <h2 className="font-serif text-xl font-medium text-[#163324]">
                Student Wellness Approach
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">
                {settings.wellnessApproach}
              </p>
            </div>
            <div>
              <h2 className="font-serif text-xl font-medium text-[#163324]">
                Professional Journey
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">
                {settings.professionalJourney}
              </p>
            </div>
          </div>

          <blockquote className="my-8 max-w-2xl border-y border-[#DFD7C6] py-6 font-serif text-xl italic leading-relaxed text-[#1B3B2B]">
            &ldquo;{settings.teachingPhilosophy}&rdquo;
          </blockquote>

          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/apply"
              className="inline-flex items-center gap-2 rounded-sm bg-[#1B3B2B] px-6 py-3 text-sm font-medium text-[#FDFCF9] hover:bg-[#142D20] transition-colors"
            >
              Apply for Classes
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/programs"
              className="inline-flex items-center rounded-sm border border-[#CFC6B4] px-6 py-3 text-sm font-medium text-[#1B3B2B] hover:border-[#1B3B2B] hover:bg-[#F3EFE6] transition-colors"
            >
              Explore Yoga Classes
            </Link>
          </div>
        </div>
      </div>

      {/* Coaching Pillars */}
      <section className="mt-20 border-t border-[#E3DDD0] pt-16">
        <div className="max-w-xl">
          <p className="text-xs font-medium tracking-wide text-[#73573E]">Philosophy</p>
          <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324]">
            Guiding principles of {settings.brandName}
          </h2>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 sm:grid-cols-2 lg:grid-cols-4">
          {PHILOSOPHY_PILLARS.map((item) => (
            <div key={item.num} className="border-t border-[#D8D0C0] pt-5">
              <p className="font-mono text-xs text-[#73573E]">{item.num}</p>
              <h3 className="mt-2 font-serif text-lg font-medium text-[#163324]">{item.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">{item.description}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Achievements & Milestones (shown only when verified entries exist) */}
      {verifiedAchievements.length > 0 && (
        <section className="mt-20 border-t border-[#E3DDD0] pt-16">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#73573E]">
              Achievements &amp; Milestones
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324]">
              Verified recognitions
            </h2>
          </div>

          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-3">
            {verifiedAchievements.map((item) => (
              <div
                key={item.id}
                className="rounded-sm border border-[#E3DDD0] bg-[#FDFCF9] p-6 space-y-2.5"
              >
                <Award className="h-5 w-5 text-[#73573E]" strokeWidth={1.5} />
                <p className="text-xs text-[#6B776E]">
                  {item.year} · {item.organization}
                </p>
                <h3 className="font-serif text-lg font-medium text-[#163324]">{item.title}</h3>
                <p className="text-sm leading-relaxed text-[#4F5D53]">{item.description}</p>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
