import { Link } from 'react-router-dom';
import { SONUPIX_CATEGORIES } from '../../data/sonupixCategories';
import SonuPixLogo from './SonuPixLogo';

const POPULAR_LINKS = [
  { label: 'Background Studio', to: '/background-changer' },
  { label: 'Passport Photo Maker', to: '/passport-photo-maker' },
  { label: 'AI Photo Enhancer 4X', to: '/ai-photo-enhancer' },
  { label: 'Merge PDF', to: '/merge-pdf' },
  { label: 'Word to PDF', to: '/word-to-pdf' },
  { label: 'QR Code Generator', to: '/qr-code-generator' },
];

const COMPANY_LINKS = [
  { label: 'About SonuPix', to: '/about' },
  { label: 'Contact', to: '/contact' },
  { label: 'Guides & Blog', to: '/blog' },
  { label: 'Privacy Policy', to: '/privacy' },
  { label: 'Terms of Service', to: '/terms' },
  { label: 'Disclaimer', to: '/disclaimer' },
];

export default function SonuPixFooter() {
  return (
    <footer className="border-t border-border bg-surface/60 mt-auto">
      <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-14">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-5 sm:gap-8 lg:gap-10">
          {/* Brand Column */}
          <div className="col-span-2 lg:col-span-1 space-y-2 sm:space-y-3.5">
            <Link
              to="/"
              aria-label="SonuPix Home"
              className="inline-flex items-center"
            >
              <SonuPixLogo size="md" />
            </Link>
            <p className="text-xs sm:text-sm text-text-secondary leading-relaxed max-w-xs">
              Online photo editing, passport printing, PDF workflows, and creative design tools engineered to run privately inside your browser.
            </p>
            <p className="text-[11px] sm:text-xs text-text-muted">support@sonupix.com</p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-text-primary mb-2 sm:mb-3.5">
              Tool Categories
            </h3>
            <ul className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
              {SONUPIX_CATEGORIES.map((cat) => (
                <li key={cat.id}>
                  <Link
                    to={cat.route}
                    className="text-text-secondary hover:text-accent-cyan transition-colors"
                  >
                    {cat.name}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Popular Tools */}
          <div>
            <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-text-primary mb-2 sm:mb-3.5">
              Popular Tools
            </h3>
            <ul className="space-y-1.5 sm:space-y-2 text-xs sm:text-sm">
              {POPULAR_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="text-text-secondary hover:text-accent-cyan transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>

          {/* Company & Legal */}
          <div className="col-span-2 sm:col-span-1">
            <h3 className="text-[11px] sm:text-xs font-bold uppercase tracking-wider text-text-primary mb-2 sm:mb-3.5">
              SonuPix
            </h3>
            <ul className="grid grid-cols-2 lg:grid-cols-1 gap-1.5 sm:gap-2 text-xs sm:text-sm">
              {COMPANY_LINKS.map((item) => (
                <li key={item.to}>
                  <Link
                    to={item.to}
                    className="text-text-secondary hover:text-accent-cyan transition-colors"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-6 sm:mt-10 pt-4 sm:pt-6 border-t border-border/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-1.5 sm:gap-2 text-[11px] sm:text-xs text-text-muted">
          <p>&copy; {new Date().getFullYear()} SonuPix. All rights reserved.</p>
          <p>Client-side processing · Zero account required · Works on desktop &amp; mobile</p>
        </div>
      </div>
    </footer>
  );
}
