import { Link } from 'react-router-dom';
import { SONUPIX_CATEGORIES } from '../../data/sonupixCategories';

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
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-14">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 lg:gap-10">
          {/* Brand Column */}
          <div className="space-y-3.5">
            <Link to="/" className="inline-flex items-center gap-2.5">
              <span className="w-8 h-8 rounded-xl bg-gradient-to-br from-accent to-accent-cyan flex items-center justify-center shrink-0">
                <svg viewBox="0 0 24 24" className="w-4.5 h-4.5 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <path d="M12 3l2.6 5.4L20 11l-5.4 2.6L12 19l-2.6-5.4L4 11l5.4-2.6L12 3z" />
                </svg>
              </span>
              <span className="text-lg font-extrabold tracking-tight text-text-primary font-heading">
                Sonu<span className="text-accent-cyan">Pix</span>
              </span>
            </Link>
            <p className="text-sm text-text-secondary leading-relaxed max-w-xs">
              Online photo editing, passport printing, PDF workflows, and creative design tools engineered to run privately inside your browser.
            </p>
            <p className="text-xs text-text-muted">support@sonupix.com</p>
          </div>

          {/* Categories */}
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary mb-3.5">
              Tool Categories
            </h3>
            <ul className="space-y-2 text-sm">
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
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary mb-3.5">
              Popular Tools
            </h3>
            <ul className="space-y-2 text-sm">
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
          <div>
            <h3 className="text-xs font-bold uppercase tracking-wider text-text-primary mb-3.5">
              SonuPix
            </h3>
            <ul className="space-y-2 text-sm">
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

        <div className="mt-10 pt-6 border-t border-border/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 text-xs text-text-muted">
          <p>&copy; {new Date().getFullYear()} SonuPix. All rights reserved.</p>
          <p>Client-side processing · Zero account required · Works on desktop &amp; mobile</p>
        </div>
      </div>
    </footer>
  );
}
