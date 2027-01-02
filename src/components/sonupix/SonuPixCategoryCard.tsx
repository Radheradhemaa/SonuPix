import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import type { SonuPixCategoryMeta } from '../../data/sonupixCategories';

export interface SonuPixCategoryCardProps {
  category: SonuPixCategoryMeta;
  count: number;
  icon: ReactNode;
  imageSrc?: string;
  imageAlt?: string;
  className?: string;
}

export default function SonuPixCategoryCard({
  category,
  count,
  icon,
  imageSrc,
  imageAlt,
  className = '',
}: SonuPixCategoryCardProps) {
  if (imageSrc) {
    return (
      <Link
        to={category.route}
        className={`group relative overflow-hidden rounded-xl sm:rounded-2xl border border-border hover:border-accent/60 bg-surface flex flex-col justify-end min-h-[125px] sm:min-h-[215px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${className}`}
      >
        <img
          src={imageSrc}
          alt={imageAlt || category.name}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          className="absolute inset-0 w-full h-full object-cover object-[50%_22%] opacity-85 group-hover:scale-[1.04] group-hover:opacity-95 transition-all duration-300"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/70 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 p-3 sm:p-5 flex flex-col gap-1 sm:gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] sm:text-xs font-semibold text-cyan-300 tabular-nums">
              {icon}
              {count} tools
            </span>
            <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white/80 group-hover:text-accent-cyan group-hover:translate-x-1 transition-transform duration-150 shrink-0" />
          </div>
          <h3 className="text-[15px] sm:text-lg font-bold text-white tracking-tight leading-snug">
            {category.name}
          </h3>
          <p className="text-[11px] sm:text-[13px] text-slate-300 leading-snug sm:leading-relaxed line-clamp-2">
            {category.description}
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={category.route}
      className={`group flex flex-col justify-between bg-surface hover:bg-surface-elevated border border-border hover:border-accent/50 rounded-xl sm:rounded-2xl p-3 sm:p-5 min-h-[112px] sm:min-h-[168px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${className}`}
    >
      <div className="flex items-center justify-between gap-2 sm:gap-3">
        <div
          className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg sm:rounded-xl flex items-center justify-center bg-bg-secondary border border-border/80 group-hover:border-accent/40 transition-colors shrink-0"
          style={{ color: category.accentHex }}
        >
          {icon}
        </div>
        <span className="font-mono text-[10px] sm:text-xs font-semibold text-text-muted tabular-nums">
          {count} tools
        </span>
      </div>

      <div className="mt-2.5 sm:mt-4">
        <div className="flex items-center justify-between gap-1.5 sm:gap-2">
          <h3 className="text-[13px] sm:text-base font-bold text-text-primary tracking-tight leading-snug line-clamp-1">
            {category.name}
          </h3>
          <ArrowRight className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-text-muted group-hover:text-accent-cyan group-hover:translate-x-0.5 transition-transform duration-150 shrink-0" />
        </div>
        <p className="text-[11px] sm:text-[13px] text-text-secondary leading-snug sm:leading-relaxed line-clamp-2 mt-1 sm:mt-1.5">
          {category.description}
        </p>
      </div>
    </Link>
  );
}
