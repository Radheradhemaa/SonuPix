import { useState, useEffect, Suspense } from 'react';
import { Link, Outlet, useLocation } from 'react-router-dom';
import { X } from 'lucide-react';
import { Helmet } from 'react-helmet-async';
import { tools } from '../data/tools';
import {
  isStudioCategoryId,
  type SonuPixCategoryId,
} from '../data/sonupixCategories';
import {
  SonuPixHeader,
  SonuPixSidebar,
  SonuPixFooter,
  SonuPixLoading,
} from './sonupix';
import OfflineIndicator from './OfflineIndicator';
import { useFocusMode } from '../contexts/FocusModeContext';
import { recordRecentTool } from '../utils/recentTools';

export interface LayoutOutletContext {
  openSidebar: () => void;
  openSidebarCategory: (category: string) => void;
  isDark: boolean;
  toggleTheme: () => void;
  isFreshToolWindow: boolean;
}

export default function Layout() {
  const [isDark, setIsDark] = useState(true);
  const [isNavOpen, setIsNavOpen] = useState(false);
  const location = useLocation();
  const { isFocusMode } = useFocusMode();

  const pathSlug = location.pathname.replace(/^\//, '').replace(/\/$/, '').toLowerCase();
  const resolvedSlug = pathSlug.startsWith('tool/') ? pathSlug.slice(5) : pathSlug;
  const normalizedSlug = resolvedSlug === 'pdf-to-text' ? 'pdf-to-word' : resolvedSlug;
  const currentTool = tools.find((t) => t.id.toLowerCase() === normalizedSlug);

  const isLandingHome = pathSlug === '';
  const isAllToolsRoute = pathSlug === 'all' || pathSlug === 'all-tools';
  const isBlogRoute = pathSlug === 'blog' || pathSlug.startsWith('blog/');

  const activeStudioCategory: SonuPixCategoryId | undefined = isStudioCategoryId(pathSlug)
    ? pathSlug
    : pathSlug === 'photo-tools'
      ? 'photo-editing'
      : pathSlug === 'creative-studio'
        ? 'creative-design'
        : undefined;

  const isStandaloneToolView =
    normalizedSlug === 'passport-photo-maker' ||
    normalizedSlug === 'background-changer' ||
    normalizedSlug === 'qr-code-generator';
  const isFreshToolWindow = Boolean(currentTool) && (isFocusMode || isStandaloneToolView);

  useEffect(() => {
    try {
      const savedTheme = localStorage.getItem('sonupix-dk');
      const nextDark = savedTheme !== 'false';
      setIsDark(nextDark);
      document.documentElement.classList.toggle('dark', nextDark);
    } catch {
      setIsDark(true);
      document.documentElement.classList.add('dark');
    }
  }, []);

  useEffect(() => {
    setIsNavOpen(false);
  }, [location.pathname, location.search]);

  useEffect(() => {
    if (currentTool?.id) {
      recordRecentTool(currentTool.id);
    }
  }, [currentTool?.id]);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsNavOpen(false);
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, []);

  const toggleTheme = () => {
    const nextDark = !isDark;
    setIsDark(nextDark);
    document.documentElement.classList.toggle('dark', nextDark);
    try {
      localStorage.setItem('sonupix-dk', nextDark.toString());
    } catch {
      // Ignore storage access errors
    }
  };

  const organizationSchema = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: 'SonuPix',
    url: 'https://www.sonupix.com/',
    logo: 'https://www.sonupix.com/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png',
  };

  const outletContext: LayoutOutletContext = {
    openSidebar: () => setIsNavOpen(true),
    openSidebarCategory: () => setIsNavOpen(true),
    isDark,
    toggleTheme,
    isFreshToolWindow,
  };

  return (
    <div className="min-h-[100dvh] flex flex-col bg-bg text-text-primary">
      <Helmet>
        <script type="application/ld+json">{JSON.stringify(organizationSchema)}</script>
      </Helmet>

      {/* Clean single-row top navigation bar */}
      {!isFreshToolWindow && (
        <SonuPixHeader
          isDark={isDark}
          onToggleTheme={toggleTheme}
          isSidebarOpen={isNavOpen}
          onToggleSidebar={() => setIsNavOpen((prev) => !prev)}
          showSidebarToggle={true}
        />
      )}

      {/* Mobile slide-over navigation menu (categories & pages only, no tool list) */}
      {!isFreshToolWindow && isNavOpen && (
        <div className="lg:hidden fixed inset-0 z-[100] flex">
          <div
            className="fixed inset-0 bg-slate-950/70 backdrop-blur-xs"
            onClick={() => setIsNavOpen(false)}
            aria-hidden="true"
          />
          <aside
            aria-label="Site navigation"
            className="relative w-[280px] max-w-[85vw] h-full bg-surface border-r border-border shadow-2xl flex flex-col z-10"
          >
            <div className="h-14 px-4 border-b border-border flex items-center justify-between shrink-0">
              <Link
                to="/"
                onClick={() => setIsNavOpen(false)}
                className="flex items-center gap-2"
              >
                <span className="w-7 h-7 rounded-lg bg-gradient-to-br from-accent to-accent-cyan flex items-center justify-center shrink-0">
                  <svg viewBox="0 0 24 24" className="w-4 h-4 text-white" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                    <path d="M12 3l2.6 5.4L20 11l-5.4 2.6L12 19l-2.6-5.4L4 11l5.4-2.6L12 3z" />
                  </svg>
                </span>
                <span className="text-base font-extrabold tracking-tight text-text-primary font-heading">
                  Sonu<span className="text-accent-cyan">Pix</span>
                </span>
              </Link>
              <button
                type="button"
                onClick={() => setIsNavOpen(false)}
                aria-label="Close navigation menu"
                className="w-8.5 h-8.5 inline-flex items-center justify-center rounded-lg text-text-secondary hover:text-text-primary hover:bg-bg-secondary cursor-pointer"
              >
                <X className="w-4.5 h-4.5" />
              </button>
            </div>
            <div className="flex-1 min-h-0 flex flex-col">
              <SonuPixSidebar
                currentTool={currentTool}
                isHomeRoute={isLandingHome || isAllToolsRoute}
                isBlogRoute={isBlogRoute}
                activeStudioCategory={activeStudioCategory}
                onNavigate={() => setIsNavOpen(false)}
              />
            </div>
          </aside>
        </div>
      )}

      {/* Full-width active workspace without left tool-list sidebar */}
      <main className="flex-1 min-w-0 flex flex-col">
        <Suspense fallback={<SonuPixLoading label="Loading workspace..." />}>
          <Outlet context={outletContext} />
        </Suspense>

        {!isFreshToolWindow && <SonuPixFooter />}
      </main>

      <OfflineIndicator />
    </div>
  );
}
