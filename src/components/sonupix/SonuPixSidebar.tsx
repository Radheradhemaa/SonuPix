import { useMemo } from 'react';
import { Link, useLocation } from 'react-router-dom';
import {
  Home as HomeIcon,
  LayoutGrid,
  BookOpen,
  Info,
  Mail,
  SlidersHorizontal,
  IdCard,
  Scissors,
  FileText,
  ArrowLeftRight,
  Palette,
  ChevronRight,
} from 'lucide-react';
import {
  SONUPIX_CATEGORIES,
  getStudioCategoryCounts,
  getStudioCategoryId,
  type SonuPixCategoryId,
  type SonuPixTool,
} from '../../data/sonupixCategories';

export const STUDIO_CATEGORY_ICONS: Record<SonuPixCategoryId, typeof SlidersHorizontal> = {
  'photo-editing': SlidersHorizontal,
  'passport-id': IdCard,
  'background-editing': Scissors,
  'pdf-documents': FileText,
  'image-conversion': ArrowLeftRight,
  'creative-design': Palette,
  'productivity-tools': LayoutGrid,
};

export interface SonuPixSidebarProps {
  currentTool?: SonuPixTool;
  isHomeRoute: boolean;
  isBlogRoute: boolean;
  activeStudioCategory?: SonuPixCategoryId;
  onNavigate?: () => void;
}

export default function SonuPixSidebar({
  currentTool,
  isHomeRoute,
  isBlogRoute,
  activeStudioCategory,
  onNavigate,
}: SonuPixSidebarProps) {
  const location = useLocation();
  const counts = useMemo(() => getStudioCategoryCounts(), []);
  const currentStudioCat = activeStudioCategory ?? (currentTool ? getStudioCategoryId(currentTool) : undefined);

  const navLinkClass = (active: boolean) =>
    `flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-sm font-semibold transition-colors whitespace-nowrap ${
      active
        ? 'bg-accent/15 text-accent'
        : 'text-text-secondary hover:bg-bg-secondary hover:text-text-primary'
    }`;

  return (
    <div className="flex flex-col h-full min-h-0 bg-surface">
      <div className="p-3 space-y-5 flex-1 overflow-y-auto custom-scrollbar">
        {/* Primary Navigation */}
        <nav aria-label="Main pages" className="space-y-1">
          <Link to="/" onClick={onNavigate} className={navLinkClass(location.pathname === '/')}>
            <HomeIcon className="w-4 h-4 shrink-0" />
            <span>Home</span>
          </Link>
          <Link
            to="/all-tools"
            onClick={onNavigate}
            className={navLinkClass(location.pathname === '/all-tools' || (isHomeRoute && location.pathname !== '/'))}
          >
            <LayoutGrid className="w-4 h-4 shrink-0" />
            <span>All Tools</span>
          </Link>
          <Link to="/blog" onClick={onNavigate} className={navLinkClass(isBlogRoute)}>
            <BookOpen className="w-4 h-4 shrink-0" />
            <span>Guides &amp; Blog</span>
          </Link>
          <Link to="/about" onClick={onNavigate} className={navLinkClass(location.pathname === '/about')}>
            <Info className="w-4 h-4 shrink-0" />
            <span>About</span>
          </Link>
          <Link to="/contact" onClick={onNavigate} className={navLinkClass(location.pathname === '/contact')}>
            <Mail className="w-4 h-4 shrink-0" />
            <span>Contact</span>
          </Link>
        </nav>

        {/* Studio Categories (no individual tool list) */}
        <div className="space-y-1.5">
          <p className="px-3 text-[11px] font-bold uppercase tracking-wider text-text-muted">
            Categories
          </p>
          <nav aria-label="Tool categories" className="space-y-1">
            {SONUPIX_CATEGORIES.map((cat) => {
              const Icon = STUDIO_CATEGORY_ICONS[cat.id];
              const isActive = currentStudioCat === cat.id;
              return (
                <Link
                  key={cat.id}
                  to={cat.route}
                  onClick={onNavigate}
                  className={`flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                    isActive
                      ? 'bg-accent/15 text-text-primary font-semibold'
                      : 'text-text-secondary hover:bg-bg-secondary hover:text-text-primary'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 shrink-0" style={{ color: cat.accentHex }} />
                    <span className="truncate">{cat.name}</span>
                  </span>
                  <span className="flex items-center gap-1 shrink-0 text-text-muted">
                    <span className="font-mono text-[11px] tabular-nums">{counts[cat.id]}</span>
                    <ChevronRight className="w-3.5 h-3.5" />
                  </span>
                </Link>
              );
            })}
          </nav>
        </div>
      </div>

      {/* Footer Links */}
      <div className="px-4 py-3 border-t border-border bg-surface shrink-0 space-y-1.5">
        <nav aria-label="Legal links" className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-text-muted">
          <Link to="/privacy" onClick={onNavigate} className="hover:text-text-primary transition-colors">
            Privacy
          </Link>
          <Link to="/terms" onClick={onNavigate} className="hover:text-text-primary transition-colors">
            Terms
          </Link>
          <Link to="/disclaimer" onClick={onNavigate} className="hover:text-text-primary transition-colors">
            Disclaimer
          </Link>
        </nav>
        <p className="text-[11px] text-text-muted">&copy; {new Date().getFullYear()} SonuPix</p>
      </div>
    </div>
  );
}
