import { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Menu, X, Search, Sun, Moon } from 'lucide-react';
import LanguageSelector from '../LanguageSelector';
import SonuPixModal from './SonuPixModal';
import SonuPixSearch from './SonuPixSearch';
import SonuPixLogo from './SonuPixLogo';

export interface SonuPixHeaderProps {
  isDark: boolean;
  onToggleTheme: () => void;
  isSidebarOpen: boolean;
  onToggleSidebar: () => void;
  showSidebarToggle?: boolean;
}

const NAV_LINKS = [
  { label: 'Home', to: '/' },
  { label: 'All Tools', to: '/all-tools' },
  { label: 'Photo Tools', to: '/photo-tools' },
  { label: 'PDF Tools', to: '/pdf-documents' },
  { label: 'Creative Studio', to: '/creative-studio' },
  { label: 'About', to: '/about' },
  { label: 'Contact', to: '/contact' },
];

export default function SonuPixHeader({
  isDark,
  onToggleTheme,
  isSidebarOpen,
  onToggleSidebar,
  showSidebarToggle = true,
}: SonuPixHeaderProps) {
  const [searchOpen, setSearchOpen] = useState(false);
  const location = useLocation();

  useEffect(() => {
    setSearchOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const isActiveLink = (to: string) => {
    if (to === '/') return location.pathname === '/';
    return location.pathname === to;
  };

  return (
    <>
      <header className="sticky top-0 z-[70] h-11 sm:h-14 bg-bg/90 backdrop-blur-md border-b border-border shrink-0 w-full">
        <div className="h-full max-w-[1440px] mx-auto px-2 sm:px-6 flex items-center justify-between gap-1.5 sm:gap-3">
          {/* Left: Menu trigger + crisp SonuPix brand mark */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {showSidebarToggle && (
              <button
                type="button"
                onClick={onToggleSidebar}
                aria-label="Toggle tools navigation"
                aria-expanded={isSidebarOpen}
                className="lg:hidden w-8 h-8 inline-flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-surface transition-colors cursor-pointer"
              >
                {isSidebarOpen ? <X className="w-4.5 h-4.5" /> : <Menu className="w-4.5 h-4.5" />}
              </button>
            )}

            <Link
              to="/"
              aria-label="SonuPix Home"
              className="flex items-center shrink-0"
            >
              <SonuPixLogo size="md" />
            </Link>
          </div>

          {/* Center: Clean single-row nav links */}
          <nav aria-label="Primary navigation" className="hidden xl:flex items-center gap-1 min-w-0">
            {NAV_LINKS.map((item) => {
              const active = isActiveLink(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-3 py-1.5 rounded-lg text-[13.5px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-surface text-text-primary'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface/60'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Compact tablet/laptop nav */}
          <nav aria-label="Primary navigation" className="hidden md:flex xl:hidden items-center gap-0.5 min-w-0">
            {NAV_LINKS.slice(0, 5).map((item) => {
              const active = isActiveLink(item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`px-2.5 py-1.5 rounded-lg text-[13px] font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active
                      ? 'bg-surface text-text-primary'
                      : 'text-text-secondary hover:text-text-primary hover:bg-surface/60'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          {/* Right: Search trigger + language + theme toggle (NO Install App button) */}
          <div className="flex items-center gap-1 sm:gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setSearchOpen(true)}
              aria-label="Search tools"
              className="h-8 sm:h-9 px-2 sm:px-3 inline-flex items-center gap-1.5 sm:gap-2 rounded-lg border border-border bg-surface hover:border-accent/60 text-text-secondary hover:text-text-primary transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Search className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" />
              <span className="hidden sm:inline text-xs font-medium">Search</span>
            </button>

            <div className="hidden sm:block">
              <LanguageSelector compact />
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-8 h-8 sm:w-9 sm:h-9 inline-flex items-center justify-center rounded-lg border border-border bg-surface hover:border-accent/60 text-text-secondary hover:text-text-primary transition-colors cursor-pointer shrink-0"
            >
              {isDark ? <Sun className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Moon className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
            </button>
          </div>
        </div>
      </header>

      <SonuPixModal
        open={searchOpen}
        onClose={() => setSearchOpen(false)}
        title="Search SonuPix Studio"
        description="Jump directly to any photo, passport, PDF, or creative tool."
        maxWidthClass="max-w-xl"
      >
        <div className="pb-2">
          <SonuPixSearch autoFocus inlineResults size="lg" onSelectTool={() => setSearchOpen(false)} />
          <div className="mt-5 flex flex-wrap gap-2 text-xs text-text-muted">
            <span className="font-semibold text-text-secondary">Quick jumps:</span>
            {[
              { label: 'Background Remover', to: '/background-remover' },
              { label: 'Passport Photo', to: '/passport-photo-maker' },
              { label: 'Merge PDF', to: '/merge-pdf' },
              { label: 'QR Code Generator', to: '/qr-code-generator' },
            ].map((item) => (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setSearchOpen(false)}
                className="text-accent-cyan hover:underline whitespace-nowrap"
              >
                {item.label}
              </Link>
            ))}
          </div>
        </div>
      </SonuPixModal>
    </>
  );
}
