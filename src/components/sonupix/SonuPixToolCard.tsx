import { Link } from 'react-router-dom';
import { ArrowUpRight } from 'lucide-react';
import { prefetchToolChunk } from '../../utils/toolPrefetch';
import { getStudioCategoryForTool, type SonuPixTool } from '../../data/sonupixCategories';

export interface SonuPixToolCardProps {
  tool: SonuPixTool;
  compact?: boolean;
  className?: string;
}

export default function SonuPixToolCard({ tool, compact = false, className = '' }: SonuPixToolCardProps) {
  const studioCat = getStudioCategoryForTool(tool);

  return (
    <Link
      to={`/${tool.id}`}
      onPointerEnter={() => prefetchToolChunk(tool.id, tool.c)}
      onTouchStart={() => prefetchToolChunk(tool.id, tool.c)}
      className={`group flex flex-col bg-surface hover:bg-surface-elevated border border-border hover:border-accent/50 rounded-xl sm:rounded-2xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        compact ? 'p-2.5 sm:p-3.5 gap-2 sm:gap-2.5' : 'p-2.5 sm:p-5 gap-2 sm:gap-3'
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-2 sm:gap-3">
        <div
          className={`${
            compact ? 'w-8 h-8 text-base sm:w-9 sm:h-9 sm:text-lg rounded-lg' : 'w-8.5 h-8.5 text-base sm:w-11 sm:h-11 sm:text-xl rounded-lg sm:rounded-xl'
          } flex items-center justify-center shrink-0 bg-bg-secondary border border-border/80 group-hover:border-accent/40 transition-colors duration-150 select-none`}
          aria-hidden="true"
        >
          {tool.i}
        </div>
        <ArrowUpRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-text-muted group-hover:text-accent-cyan group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-150 shrink-0 mt-0.5" />
      </div>

      <div className="min-w-0 flex-1">
        <h3
          className={`${
            compact ? 'text-[13px] sm:text-sm' : 'text-[13px] sm:text-[15px]'
          } font-bold text-text-primary group-hover:text-accent tracking-tight leading-snug line-clamp-2 sm:truncate transition-colors`}
        >
          {tool.n}
        </h3>
        <p
          className={`${
            compact ? 'text-[11px] sm:text-xs line-clamp-2 mt-0.5 sm:mt-1' : 'text-[11px] sm:text-[13px] line-clamp-2 mt-1 sm:mt-1.5'
          } text-text-secondary leading-snug sm:leading-relaxed`}
        >
          {tool.d}
        </p>
      </div>

      <div className="flex items-center justify-between pt-1.5 sm:pt-2.5 border-t border-border/70 text-[10px] sm:text-[11px] font-medium text-text-muted">
        <span className="truncate flex items-center gap-1 sm:gap-1.5">
          <span
            className="w-1.5 h-1.5 rounded-full shrink-0"
            style={{ backgroundColor: studioCat.accentHex }}
            aria-hidden="true"
          />
          {studioCat.shortName}
        </span>
        <span className="text-text-secondary group-hover:text-accent font-semibold shrink-0 transition-colors">
          Open
        </span>
      </div>
    </Link>
  );
}
