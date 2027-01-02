import { useState } from 'react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { ExternalLink, Menu, X } from 'lucide-react';
import { useData } from '../../store/DataContext';
import { cn, safeExternalUrl, whatsappHref } from '../../lib/format';
import { safeImageUrl } from '../../lib/media';

const NAV_LINKS = [
  { label: 'About', to: '/about' },
  { label: 'Programs', to: '/programs' },
  { label: 'Gallery', to: '/gallery' },
  { label: 'Apply', to: '/apply' },
  { label: 'Contact', to: '/contact' },
];

export function PublicLayout() {
  const { settings, user } = useData();
  const [menuOpen, setMenuOpen] = useState(false);

  const portalTarget = user ? (user.role === 'admin' ? '/admin' : '/student') : '/login';
  const portalLabel = user ? (user.role === 'admin' ? 'Admin Panel' : 'Student Portal') : 'Sign In';

  const instagram = safeExternalUrl(settings.instagramUrl);
  const facebook = safeExternalUrl(settings.facebookUrl);
  const whatsapp = whatsappHref(settings.whatsappNumber);
  const logoSrc = safeImageUrl(settings.logoUrl);

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF8F3] text-[#1C261F] overflow-x-clip">
      {/* Strict 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-40 border-b border-[#E5DFD2] bg-[#FAF8F3]/95 backdrop-blur-sm">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-10">
          <Link
            to="/"
            onClick={() => setMenuOpen(false)}
            className="inline-flex items-center gap-2.5 font-serif text-xl font-medium tracking-tight text-[#163324] whitespace-nowrap shrink-0 transition-all duration-300"
          >
            {logoSrc && (
              <img
                src={logoSrc}
                alt={`${settings.brandName} logo`}
                loading="eager"
                decoding="async"
                fetchPriority="high"
                className="h-8 w-8 sm:h-9 sm:w-9 shrink-0 rounded-sm object-contain transition-all duration-300"
              />
            )}
            <span className="transition-transform duration-300">{settings.brandName}</span>
          </Link>

          <nav className="hidden md:flex items-center gap-7" aria-label="Primary navigation">
            {NAV_LINKS.map((link) => (
              <NavLink
                key={link.to}
                to={link.to}
                className={({ isActive }) =>
                  cn(
                    'text-sm transition-colors duration-150 whitespace-nowrap shrink-0 border-b pb-0.5',
                    isActive
                      ? 'border-[#1B3B2B] font-medium text-[#163324]'
                      : 'border-transparent text-[#4B584F] hover:text-[#163324]'
                  )
                }
              >
                {link.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              to={portalTarget}
              className="hidden sm:inline-flex items-center justify-center rounded-sm bg-[#1B3B2B] px-4 py-2 text-xs font-medium text-[#FDFCF9] transition-colors duration-150 hover:bg-[#142D20] whitespace-nowrap shrink-0 min-h-[36px]"
            >
              {portalLabel}
            </Link>
            <button
              type="button"
              onClick={() => setMenuOpen((prev) => !prev)}
              className="inline-flex h-10 w-10 items-center justify-center rounded-sm border border-[#DDD5C5] text-[#1B3B2B] md:hidden cursor-pointer"
              aria-label={menuOpen ? 'Close menu' : 'Open menu'}
              aria-expanded={menuOpen}
            >
              {menuOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
            </button>
          </div>
        </div>

        {menuOpen && (
          <div className="border-t border-[#E5DFD2] bg-[#FDFCF9] px-4 sm:px-6 py-4 md:hidden">
            <nav className="flex flex-col space-y-1" aria-label="Mobile navigation">
              <NavLink
                to="/"
                onClick={() => setMenuOpen(false)}
                className="py-2.5 text-sm text-[#3A473E] border-b border-[#F0EAE0]"
              >
                Home
              </NavLink>
              {NAV_LINKS.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  onClick={() => setMenuOpen(false)}
                  className="py-2.5 text-sm text-[#3A473E] border-b border-[#F0EAE0]"
                >
                  {link.label}
                </NavLink>
              ))}
              <Link
                to={portalTarget}
                onClick={() => setMenuOpen(false)}
                className="mt-3 inline-flex items-center justify-center rounded-sm bg-[#1B3B2B] px-5 py-2.5 text-sm font-medium text-[#FDFCF9]"
              >
                {portalLabel}
              </Link>
            </nav>
          </div>
        )}
      </header>

      <main className="flex-1">
        <Outlet />
      </main>

      {/* Complete Division 2 Editorial Footer */}
      <footer className="border-t border-[#E3DDD0] bg-[#F3EFE6] text-[#3A473E]">
        <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 sm:py-14 lg:px-10">
          <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
            <div className="md:col-span-4 space-y-3">
              <p className="font-serif text-xl font-medium text-[#163324]">{settings.brandName}</p>
              <p className="max-w-xs text-sm leading-relaxed text-[#526056]">{settings.tagline}</p>
              <p className="text-xs text-[#6B776E]">
                {settings.founderName} · {settings.founderRole}
              </p>
            </div>

            <div className="md:col-span-2 space-y-2.5">
              <p className="text-xs font-medium tracking-wide text-[#163324]">Quick Links</p>
              <ul className="space-y-2 text-sm text-[#526056]">
                <li>
                  <Link to="/" className="hover:text-[#163324] transition-colors">
                    Home
                  </Link>
                </li>
                <li>
                  <Link to="/about" className="hover:text-[#163324] transition-colors">
                    About Babita Roy
                  </Link>
                </li>
                <li>
                  <Link to="/gallery" className="hover:text-[#163324] transition-colors">
                    Gallery
                  </Link>
                </li>
                <li>
                  <Link to="/apply" className="hover:text-[#163324] transition-colors">
                    Apply for Classes
                  </Link>
                </li>
                <li>
                  <Link to="/contact" className="hover:text-[#163324] transition-colors">
                    Contact
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-xs font-medium tracking-wide text-[#163324]">Yoga Programs</p>
              <ul className="space-y-2 text-sm text-[#526056]">
                <li>
                  <Link to="/programs?category=Personal" className="hover:text-[#163324] transition-colors">
                    Personal Yoga Classes
                  </Link>
                </li>
                <li>
                  <Link to="/programs?category=Group" className="hover:text-[#163324] transition-colors">
                    Group Yoga Classes
                  </Link>
                </li>
                <li>
                  <Link to="/programs" className="hover:text-[#163324] transition-colors">
                    All Yoga Programs
                  </Link>
                </li>
                <li>
                  <Link to="/login" className="hover:text-[#163324] transition-colors">
                    Member &amp; Admin Sign In
                  </Link>
                </li>
              </ul>
            </div>

            <div className="md:col-span-3 space-y-2.5">
              <p className="text-xs font-medium tracking-wide text-[#163324]">Contact &amp; Social</p>
              <div className="space-y-1.5 text-sm text-[#526056]">
                {settings.address && <p>{settings.address}</p>}
                {settings.city && <p>{settings.city}</p>}
                {settings.email && <p>{settings.email}</p>}
                {settings.phone && <p className="tabular-nums">{settings.phone}</p>}
                {!settings.address && !settings.city && !settings.email && !settings.phone && (
                  <p className="text-xs text-[#6B776E]">
                    Reach out through the{' '}
                    <Link to="/apply" className="text-[#1B3B2B] underline underline-offset-4">
                      admission inquiry form
                    </Link>
                    .
                  </p>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-xs font-medium text-[#1B3B2B]">
                {instagram && (
                  <a
                    href={instagram}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    Instagram
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {facebook && (
                  <a
                    href={facebook}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    Facebook
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {whatsapp && (
                  <a
                    href={whatsapp}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 hover:underline underline-offset-4"
                  >
                    WhatsApp
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          <div className="mt-12 flex flex-col gap-2 border-t border-[#E0D9CA] pt-6 text-xs text-[#6B776E] sm:flex-row sm:items-center sm:justify-between">
            <p>
              © {new Date().getFullYear()} {settings.brandName}. All rights reserved.
            </p>
            <p>Private student accounts are provisioned exclusively by the studio administrator.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
