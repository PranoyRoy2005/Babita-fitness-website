import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Award, Check, Facebook, Instagram, MessageCircle, Quote } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { STUDIO_IMAGES } from '../../lib/images';
import { safeExternalUrl, whatsappHref } from '../../lib/format';
import { safeImageUrl, safeVideoUrl } from '../../lib/media';
import { SafeImage } from '../../components/ui/SafeImage';
import { FounderPortraitFrame, ProgramVisualPanel } from '../../components/brand/BrandEmblems';

const PHILOSOPHY_PILLARS = [
  {
    title: 'Consistency',
    description: 'Regular, steady practice creates deeper progress than occasional intensity.',
  },
  {
    title: 'Flexibility',
    description: 'Gradual mobility work respects your joints while restoring comfortable range of motion.',
  },
  {
    title: 'Physical Wellness',
    description: 'Balanced postures strengthen the core, support posture, and build everyday stamina.',
  },
  {
    title: 'Mind-Body Balance',
    description: 'Guided breath awareness brings calm focus and steadiness beyond the yoga mat.',
  },
  {
    title: 'Healthy Lifestyle',
    description: 'Simple, grounded routines that complement rest, nourishment, and daily energy.',
  },
  {
    title: 'Personal Guidance',
    description: 'Clear cues and modifications shaped around each student’s comfort and pace.',
  },
];

const WHY_CHOOSE_ITEMS = [
  {
    num: '01.',
    title: 'Personal Attention',
    description:
      'Sessions remain focused on individual alignment, breathing rhythm, and safe progression.',
  },
  {
    num: '02.',
    title: 'Group Yoga Classes',
    description:
      'Structured group batches provide shared motivation in a welcoming, calm environment.',
  },
  {
    num: '03.',
    title: 'Flexible Coaching Options',
    description:
      'Choose one-to-one personal sessions or regular group classes to fit your weekly routine.',
  },
  {
    num: '04.',
    title: 'Consistent Progress Monitoring',
    description:
      'Private student portal access tracks attendance, class schedules, and steady weight check-ins.',
  },
  {
    num: '05.',
    title: 'Supportive Learning Environment',
    description:
      'A non-competitive space suited for beginners, returning students, and steady practitioners.',
  },
  {
    num: '06.',
    title: 'Focus on Overall Wellness',
    description:
      'Physical strength, flexibility, calm breathing, and sustainable habits practiced together.',
  },
];

export function HomePage() {
  const { settings, achievements, testimonials, programs, galleryItems } = useData();
  const [videoFailed, setVideoFailed] = useState(false);

  const personalProgram = programs.find((p) => p.category === 'Personal Coaching');
  const groupProgram = programs.find((p) => p.category === 'Group Class');
  const verifiedAchievements = achievements.filter((item) => !item.isPlaceholder);
  const verifiedTestimonials = testimonials.filter((item) => !item.isPlaceholder);
  const publishedGallery = galleryItems.filter(
    (g) => !g.isPlaceholder && Boolean(safeImageUrl(g.image))
  );

  const heroImage = safeImageUrl(settings.heroImageUrl) ?? STUDIO_IMAGES.heroStudio;
  const heroAlt =
    settings.heroImageAlt?.trim() || 'Sunlit yoga practice room with cork mats and indoor greenery';
  const heroVideo = safeVideoUrl(settings.heroVideoUrl);
  const founderImage = safeImageUrl(settings.founderImageUrl);
  const founderAlt =
    settings.founderImageAlt?.trim() || `${settings.founderName}, ${settings.founderRole}`;
  const founderCaption =
    settings.founderImageCaption?.trim() || `${settings.founderName} · ${settings.founderRole}`;

  useEffect(() => {
    setVideoFailed(false);
  }, [heroVideo]);

  const instagram = safeExternalUrl(settings.instagramUrl);
  const facebook = safeExternalUrl(settings.facebookUrl);
  const whatsapp = whatsappHref(settings.whatsappNumber);
  const hasSocial = Boolean(instagram || facebook || whatsapp);
  const hasDirectContact = Boolean(settings.email || settings.phone || settings.address || hasSocial);

  return (
    <div>
      {/* 2.1 Hero Section with full yoga studio background video or photograph */}
      <section className="relative overflow-hidden border-b border-[#E2DBCD] bg-[#142D20]">
        {heroVideo && !videoFailed ? (
          <video
            key={heroVideo}
            src={heroVideo}
            poster={heroImage}
            autoPlay
            muted
            loop
            playsInline
            preload="metadata"
            onError={() => setVideoFailed(true)}
            aria-label={heroAlt}
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        ) : (
          <SafeImage
            src={heroImage}
            alt={heroAlt}
            fallbackTitle={settings.brandName}
            loading="eager"
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover object-center"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-r from-[#102419]/88 via-[#102419]/62 to-[#102419]/28"
          aria-hidden="true"
        />

        <div className="relative mx-auto flex min-h-[460px] sm:min-h-[560px] max-w-7xl flex-col justify-center px-4 py-14 sm:px-6 sm:py-20 lg:min-h-[620px] lg:px-10">
          <div className="max-w-2xl space-y-6 text-[#FDFCF9]">
            <p className="font-serif text-lg tracking-wide text-[#DCE5DC]">
              {settings.brandName}
            </p>
            <h1 className="font-serif text-[clamp(2.25rem,4.4vw,3.85rem)] font-medium leading-[1.1] tracking-tight text-[#FDFCF9]">
              {settings.heroTitle}
            </h1>
            <p className="max-w-xl text-[15px] leading-[1.7] text-[#E9EFE9] sm:text-base">
              {settings.heroSubtitle}
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/programs"
                className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#FDFCF9] px-6 py-3 text-sm font-medium text-[#163324] transition-colors duration-150 hover:bg-[#EFEAE0] whitespace-nowrap"
              >
                Explore Yoga Classes
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/apply"
                className="inline-flex items-center justify-center rounded-sm border border-[#DCE5DC]/80 bg-[#102419]/25 px-6 py-3 text-sm font-medium text-[#FDFCF9] transition-colors duration-150 hover:bg-[#FDFCF9]/15 whitespace-nowrap"
              >
                Apply for Classes
              </Link>
            </div>

            {hasSocial && (
              <div className="flex items-center gap-3 pt-1" aria-label="Social media links">
                {instagram && (
                  <a
                    href={instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Instagram"
                    title="Instagram"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-white/10 text-white/90 backdrop-blur-[2px] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-105 hover:border-white/80 hover:bg-white/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <Instagram className="h-4 w-4" strokeWidth={1.75} />
                  </a>
                )}
                {facebook && (
                  <a
                    href={facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="Facebook"
                    title="Facebook"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-white/10 text-white/90 backdrop-blur-[2px] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-105 hover:border-white/80 hover:bg-white/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <Facebook className="h-4 w-4" strokeWidth={1.75} />
                  </a>
                )}
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label="WhatsApp"
                    title="WhatsApp"
                    className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-white/35 bg-white/10 text-white/90 backdrop-blur-[2px] transition-all duration-300 ease-out hover:-translate-y-0.5 hover:scale-105 hover:border-white/80 hover:bg-white/20 hover:text-white focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
                  >
                    <MessageCircle className="h-4 w-4" strokeWidth={1.75} />
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* About Babita Roy */}
      <section className="border-b border-[#E5DFD2] bg-[#FAF8F3]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
          <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-5">
              <div className="w-full max-w-md">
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
              </div>
              <p className="mt-3 text-xs text-[#6B776E]">{founderCaption}</p>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <p className="text-xs font-medium tracking-wide text-[#73573E]">
                About {settings.founderName}
              </p>
              <h2 className="font-serif text-3xl font-medium leading-tight text-[#163324] sm:text-4xl">
                Calm, attentive yoga instruction tailored to each student
              </h2>
              <p className="max-w-2xl text-[15px] leading-[1.75] text-[#455349]">
                {settings.founderBioShort}
              </p>

              <div className="grid grid-cols-1 gap-6 border-t border-[#E2DBCD] pt-6 sm:grid-cols-2">
                <div>
                  <h3 className="font-serif text-lg font-medium text-[#163324]">
                    Approach to Student Wellness
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">
                    {settings.wellnessApproach}
                  </p>
                </div>
                <div>
                  <h3 className="font-serif text-lg font-medium text-[#163324]">
                    Professional Journey
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">
                    {settings.professionalJourney}
                  </p>
                </div>
              </div>

              <blockquote className="max-w-2xl border-y border-[#DBD3C3] py-5 font-serif text-lg italic leading-relaxed text-[#254F3A]">
                &ldquo;{settings.teachingPhilosophy}&rdquo;
              </blockquote>

              <Link
                to="/about"
                className="inline-flex items-center gap-2 text-sm font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
              >
                Read full profile
                <ArrowRight className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Yoga Philosophy (6 core pillars) */}
      <section className="border-b border-[#E5DFD2] bg-[#F4F0E7]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Yoga Philosophy</p>
            <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324] sm:text-4xl">
              Grounded principles behind every session
            </h2>
          </div>

          <div className="mt-12 grid grid-cols-1 gap-x-10 gap-y-8 sm:grid-cols-2 lg:grid-cols-3">
            {PHILOSOPHY_PILLARS.map((pillar) => (
              <div key={pillar.title} className="border-t border-[#D6CEBE] pt-5">
                <h3 className="font-serif text-xl font-medium text-[#163324]">{pillar.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">{pillar.description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 2.2 Yoga Programs Spotlight: Personal & Group */}
      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
        <div className="flex flex-col gap-4 border-b border-[#E3DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Yoga Programs</p>
            <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324] sm:text-4xl">
              Personal and group coaching options
            </h2>
          </div>
          <Link
            to="/programs"
            className="text-sm font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419] whitespace-nowrap"
          >
            View all programs
          </Link>
        </div>

        <div className="mt-10 grid grid-cols-1 gap-8 lg:grid-cols-2">
          {personalProgram && (
            <article className="flex flex-col overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#FDFCF9]">
              <ProgramVisualPanel
                category="Personal Coaching"
                label={personalProgram.name}
                compact
              />
              <div className="flex flex-1 flex-col p-7">
                <p className="text-xs text-[#6B776E]">
                  {personalProgram.category} · {personalProgram.priceNote || 'Shared upon inquiry'}
                </p>
                <h3 className="mt-2 font-serif text-2xl font-medium text-[#163324]">
                  {personalProgram.name}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4F5D53]">
                  {personalProgram.summary}
                </p>
                <ul className="mt-5 flex-1 space-y-2 border-t border-[#ECE6DA] pt-5">
                  {personalProgram.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[#3A473E]">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 pt-2 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#73573E]">
                    {personalProgram.scheduleNote || personalProgram.sessionsPerWeek}
                  </span>
                  <Link
                    to={`/apply?program=${personalProgram.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
                  >
                    Apply for Personal Classes
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          )}

          {groupProgram && (
            <article className="flex flex-col overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#FDFCF9]">
              <ProgramVisualPanel
                category="Group Class"
                label={groupProgram.name}
                compact
              />
              <div className="flex flex-1 flex-col p-7">
                <p className="text-xs text-[#6B776E]">
                  {groupProgram.category} · {groupProgram.priceNote || 'Shared upon inquiry'}
                </p>
                <h3 className="mt-2 font-serif text-2xl font-medium text-[#163324]">
                  {groupProgram.name}
                </h3>
                <p className="mt-2.5 text-sm leading-relaxed text-[#4F5D53]">
                  {groupProgram.summary}
                </p>
                <ul className="mt-5 flex-1 space-y-2 border-t border-[#ECE6DA] pt-5">
                  {groupProgram.highlights.map((item) => (
                    <li key={item} className="flex items-start gap-2.5 text-sm text-[#3A473E]">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
                      <span>{item}</span>
                    </li>
                  ))}
                </ul>
                <div className="mt-6 pt-2 flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs text-[#73573E]">
                    {groupProgram.scheduleNote || groupProgram.sessionsPerWeek}
                  </span>
                  <Link
                    to={`/apply?program=${groupProgram.id}`}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
                  >
                    Apply for Group Classes
                    <ArrowRight className="h-4 w-4" />
                  </Link>
                </div>
              </div>
            </article>
          )}
        </div>
      </section>

      {/* Why Choose Babita Fitness (6 feature cards) */}
      <section className="border-y border-[#E5DFD2] bg-[#FDFCF9]">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
          <div className="max-w-2xl">
            <p className="text-xs font-medium tracking-wide text-[#5F7A61]">
              Why Choose {settings.brandName}
            </p>
            <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324] sm:text-4xl">
              Designed for steady, supported growth
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {WHY_CHOOSE_ITEMS.map((item) => (
              <div
                key={item.num}
                className="rounded-sm border border-[#E5DFD2] bg-[#FAF8F3] p-6"
              >
                <p className="font-mono text-xs text-[#73573E]">{item.num}</p>
                <h3 className="mt-2.5 font-serif text-xl font-medium text-[#163324]">
                  {item.title}
                </h3>
                <p className="mt-2 text-sm leading-relaxed text-[#4F5D53]">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Yoga Achievements (shown only when verified entries exist) */}
      {verifiedAchievements.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
          <div className="flex flex-col gap-3 border-b border-[#E3DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#73573E]">
                Achievements &amp; Milestones
              </p>
              <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324]">
                Verified recognitions and studio milestones
              </h2>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {verifiedAchievements.map((item) => (
              <article
                key={item.id}
                className="flex flex-col overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#FDFCF9]"
              >
                <div className="flex aspect-[16/9] items-center justify-center border-b border-[#EAE4D7] bg-[#F4F0E7] text-[#73573E]">
                  <div className="text-center px-4">
                    <Award className="mx-auto h-6 w-6 opacity-75" strokeWidth={1.5} />
                    <p className="mt-2 text-xs text-[#6B776E]">{item.organization}</p>
                  </div>
                </div>
                <div className="p-6 space-y-2">
                  <p className="text-xs text-[#6B776E]">
                    {item.year} · {item.organization}
                  </p>
                  <h3 className="font-serif text-lg font-medium text-[#163324]">{item.title}</h3>
                  <p className="text-sm leading-relaxed text-[#4F5D53]">{item.description}</p>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}

      {/* Gallery Preview (renders authentic studio photographs from admin settings) */}
      {publishedGallery.length > 0 && (
        <section className="border-t border-[#E5DFD2] bg-[#F4F0E7]">
          <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Gallery</p>
                <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324]">
                  Moments from {settings.brandName}
                </h2>
              </div>
              <Link
                to="/gallery"
                className="text-sm font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419] whitespace-nowrap"
              >
                Open full gallery
              </Link>
            </div>

            <div className="mt-9 grid grid-cols-1 gap-6 md:grid-cols-3">
              {publishedGallery.slice(0, 3).map((item) => {
                const imgSrc = safeImageUrl(item.image);
                if (!imgSrc) return null;
                return (
                  <figure key={item.id} className="space-y-3">
                    <div className="aspect-[4/3] overflow-hidden rounded-sm border border-[#DED6C6] bg-[#EAE4D7]">
                      <SafeImage
                        src={imgSrc}
                        alt={item.title}
                        fallbackTitle={item.title}
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <figcaption>
                      <p className="text-xs text-[#6B776E]">{item.category}</p>
                      <p className="mt-0.5 font-serif text-base font-medium text-[#163324]">
                        {item.title}
                      </p>
                      {item.caption && (
                        <p className="mt-1 text-xs leading-relaxed text-[#526056]">
                          {item.caption}
                        </p>
                      )}
                    </figcaption>
                  </figure>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* Testimonials (shown only when verified student feedback exists) */}
      {verifiedTestimonials.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-20 lg:px-10">
          <div className="flex flex-col gap-3 border-b border-[#E3DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Student Reflections</p>
              <h2 className="mt-2 font-serif text-3xl font-medium text-[#163324]">
                Testimonials
              </h2>
            </div>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-3">
            {verifiedTestimonials.map((item) => (
              <figure
                key={item.id}
                className="flex flex-col justify-between rounded-sm border border-[#E3DDD0] bg-[#FDFCF9] p-6"
              >
                <div>
                  <Quote className="h-5 w-5 text-[#769178]" strokeWidth={1.5} />
                  <blockquote className="mt-4 text-sm leading-relaxed text-[#455349]">
                    &ldquo;{item.quote}&rdquo;
                  </blockquote>
                </div>
                <figcaption className="mt-6 border-t border-[#ECE6DA] pt-4">
                  <p className="font-serif text-base font-medium text-[#163324]">
                    {item.studentName}
                  </p>
                  <p className="mt-0.5 text-xs text-[#6B776E]">{item.programLabel}</p>
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      )}

      {/* Contact Preview & Closing CTA */}
      <section className="bg-[#1B3B2B] text-[#FDFCF9]">
        <div className="mx-auto grid max-w-7xl grid-cols-1 gap-10 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-12 lg:items-center lg:px-10 lg:py-20">
          <div className="lg:col-span-7 space-y-4">
            <h2 className="font-serif text-3xl font-medium leading-tight text-[#FDFCF9] sm:text-4xl">
              Begin your yoga practice with calm, personal guidance
            </h2>
            <p className="max-w-xl text-sm leading-relaxed text-[#D8E2D8]">
              Submit a short inquiry to learn about upcoming batch schedules, personal coaching
              availability, and enrollment.
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <Link
                to="/apply"
                className="inline-flex items-center justify-center gap-2 rounded-sm bg-[#FDFCF9] px-6 py-3 text-sm font-medium text-[#163324] transition-colors hover:bg-[#EFEAE0] whitespace-nowrap"
              >
                Apply for Classes
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                to="/contact"
                className="inline-flex items-center justify-center rounded-sm border border-[#769178] px-6 py-3 text-sm font-medium text-[#FDFCF9] transition-colors hover:bg-[#254F3A] whitespace-nowrap"
              >
                Contact Details
              </Link>
            </div>
          </div>

          {hasDirectContact && (
            <div className="lg:col-span-5 space-y-2 border-t border-[#33664C] pt-6 text-sm text-[#DCE5DC] lg:border-t-0 lg:border-l lg:pt-0 lg:pl-8">
              <p className="text-xs font-medium tracking-wide text-[#B9C8B9]">Connect Directly</p>
              {settings.email && <p>{settings.email}</p>}
              {settings.phone && <p className="tabular-nums">{settings.phone}</p>}
              {settings.address && <p>{settings.address}</p>}
              {(instagram || facebook || whatsapp) && (
                <div className="flex flex-wrap items-center gap-4 pt-3 text-xs font-medium text-[#FDFCF9]">
                  {instagram && (
                    <a href={instagram} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-[#DCE5DC]">
                      Instagram
                    </a>
                  )}
                  {facebook && (
                    <a href={facebook} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-[#DCE5DC]">
                      Facebook
                    </a>
                  )}
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4 hover:text-[#DCE5DC]">
                      WhatsApp
                    </a>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
