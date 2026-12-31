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
      className={`group flex flex-col bg-surface hover:bg-surface-elevated border border-border hover:border-accent/50 rounded-2xl transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${
        compact ? 'p-3.5 gap-2.5' : 'p-4 sm:p-5 gap-3'
      } ${className}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div
          className={`${
            compact ? 'w-9 h-9 text-lg rounded-lg' : 'w-11 h-11 text-xl rounded-xl'
          } flex items-center justify-center shrink-0 bg-bg-secondary border border-border/80 group-hover:border-accent/40 transition-colors duration-150 select-none`}
          aria-hidden="true"
        >
          {tool.i}
        </div>
        <ArrowUpRight className="w-4 h-4 text-text-muted group-hover:text-accent-cyan group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform duration-150 shrink-0 mt-0.5" />
      </div>

      <div className="min-w-0 flex-1">
        <h3
          className={`${
            compact ? 'text-sm' : 'text-[15px]'
          } font-bold text-text-primary group-hover:text-accent tracking-tight leading-snug truncate transition-colors`}
        >
          {tool.n}
        </h3>
        <p
          className={`${
            compact ? 'text-xs line-clamp-2 mt-1' : 'text-[13px] line-clamp-2 mt-1.5'
          } text-text-secondary leading-relaxed`}
        >
          {tool.d}
        </p>
      </div>

      <div className="flex items-center justify-between pt-2.5 border-t border-border/70 text-[11px] font-medium text-text-muted">
        <span className="truncate flex items-center gap-1.5">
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
