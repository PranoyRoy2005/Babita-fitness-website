import { Link } from 'react-router-dom';
import { ArrowRight, Clock, ExternalLink, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { safeExternalUrl, whatsappHref } from '../../lib/format';
import { Card } from '../../components/ui/Card';
import { STUDIO_IMAGES } from '../../lib/images';
import { SafeImage } from '../../components/ui/SafeImage';

export function ContactPage() {
  const { settings } = useData();

  const instagram = safeExternalUrl(settings.instagramUrl);
  const facebook = safeExternalUrl(settings.facebookUrl);
  const whatsapp = whatsappHref(settings.whatsappNumber);

  return (
    <div className="mx-auto max-w-7xl px-6 py-14 lg:px-10 lg:py-20">
      <div className="max-w-2xl border-b border-[#E3DDD0] pb-8">
        <p className="text-xs font-medium tracking-wide text-[#5F7A61]">Contact</p>
        <h1 className="mt-2 font-serif text-4xl font-medium text-[#163324] sm:text-5xl">
          Connect with {settings.brandName}
        </h1>
        <p className="mt-3 text-[15px] leading-relaxed text-[#4F5D53]">
          Reach out for personal coaching inquiries, group class schedules, or location details.
          Every contact field and social link below can be updated in Admin Settings.
        </p>
      </div>

      <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12">
        <div className="lg:col-span-5 space-y-6">
          <Card padding="lg" className="space-y-6">
            <div className="flex items-start gap-3.5">
              <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
              <div>
                <p className="text-xs font-medium text-[#163324]">Studio / Class Location</p>
                <p className="mt-1 text-sm text-[#4F5D53]">{settings.address}</p>
                <p className="text-sm text-[#4F5D53]">{settings.city}</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#ECE6DA] pt-5">
              <Phone className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
              <div>
                <p className="text-xs font-medium text-[#163324]">Contact Number</p>
                <p className="mt-1 text-sm text-[#4F5D53] tabular-nums">{settings.phone}</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#ECE6DA] pt-5">
              <Mail className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
              <div>
                <p className="text-xs font-medium text-[#163324]">Email Address</p>
                <p className="mt-1 text-sm text-[#4F5D53]">{settings.email}</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5 border-t border-[#ECE6DA] pt-5">
              <Clock className="mt-0.5 h-4 w-4 shrink-0 text-[#5F7A61]" />
              <div>
                <p className="text-xs font-medium text-[#163324]">Class Hours</p>
                <p className="mt-1 text-sm text-[#4F5D53]">{settings.studioHours}</p>
              </div>
            </div>

            <div className="border-t border-[#ECE6DA] pt-5 space-y-3">
              <p className="text-xs font-medium text-[#163324]">Social &amp; Messaging</p>
              <div className="flex flex-col gap-2.5 text-sm">
                {instagram && (
                  <a
                    href={instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-between rounded-sm border border-[#DFD7C6] px-4 py-2.5 text-[#1B3B2B] hover:bg-[#F3EFE6] transition-colors"
                  >
                    <span>Instagram · {settings.instagramHandle}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {facebook && (
                  <a
                    href={facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-between rounded-sm border border-[#DFD7C6] px-4 py-2.5 text-[#1B3B2B] hover:bg-[#F3EFE6] transition-colors"
                  >
                    <span>Facebook</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-between rounded-sm bg-[#1B3B2B] px-4 py-2.5 text-[#FDFCF9] hover:bg-[#142D20] transition-colors"
                  >
                    <span className="inline-flex items-center gap-2">
                      <MessageCircle className="h-4 w-4" />
                      Chat on WhatsApp
                    </span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                )}
              </div>
            </div>
          </Card>

          <Card tone="sage" padding="md" className="space-y-3">
            <h2 className="font-serif text-xl font-medium text-[#163324]">Ready to join?</h2>
            <p className="text-sm leading-relaxed text-[#3A473E]">
              Complete the short inquiry form so {settings.founderName} can share available batch
              schedules and guidance.
            </p>
            <Link
              to="/apply"
              className="inline-flex items-center gap-2 text-sm font-medium text-[#1B3B2B] underline underline-offset-4 hover:text-[#102419]"
            >
              Apply for Classes
              <ArrowRight className="h-4 w-4" />
            </Link>
          </Card>
        </div>

        <div className="lg:col-span-7">
          <div className="aspect-[16/10] overflow-hidden rounded-sm border border-[#E3DDD0] bg-[#EAE4D7] lg:h-full lg:aspect-auto lg:min-h-[480px]">
            <SafeImage
              src={STUDIO_IMAGES.meditationNature}
              alt="Peaceful outdoor morning yoga meditation area"
              fallbackTitle="Babita Fitness Sanctuary"
              className="h-full w-full object-cover"
            />
          </div>
        </div>
      </div>
    </div>
  );
}
