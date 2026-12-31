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
        className={`group relative overflow-hidden rounded-2xl border border-border hover:border-accent/60 bg-surface flex flex-col justify-end min-h-[210px] sm:min-h-[230px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${className}`}
      >
        <img
          src={imageSrc}
          alt={imageAlt || category.name}
          loading="lazy"
          decoding="async"
          className="absolute inset-0 w-full h-full object-cover object-center opacity-75 group-hover:scale-[1.04] group-hover:opacity-90 transition-all duration-300"
        />
        <div
          className="absolute inset-0 bg-gradient-to-t from-[#0B1120] via-[#0B1120]/70 to-transparent"
          aria-hidden="true"
        />
        <div className="relative z-10 p-5 flex flex-col gap-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-2 text-xs font-semibold text-cyan-300 tabular-nums">
              {icon}
              {count} tools
            </span>
            <ArrowRight className="w-4 h-4 text-white/80 group-hover:text-accent-cyan group-hover:translate-x-1 transition-transform duration-150 shrink-0" />
          </div>
          <h3 className="text-lg font-bold text-white tracking-tight leading-snug">
            {category.name}
          </h3>
          <p className="text-xs sm:text-[13px] text-slate-300 leading-relaxed line-clamp-2">
            {category.description}
          </p>
        </div>
      </Link>
    );
  }

  return (
    <Link
      to={category.route}
      className={`group flex flex-col justify-between bg-surface hover:bg-surface-elevated border border-border hover:border-accent/50 rounded-2xl p-5 min-h-[168px] transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 ${className}`}
    >
      <div className="flex items-center justify-between gap-3">
        <div
          className="w-10 h-10 rounded-xl flex items-center justify-center bg-bg-secondary border border-border/80 group-hover:border-accent/40 transition-colors shrink-0"
          style={{ color: category.accentHex }}
        >
          {icon}
        </div>
        <span className="font-mono text-xs font-semibold text-text-muted tabular-nums">
          {count} tools
        </span>
      </div>

      <div className="mt-4">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-base font-bold text-text-primary tracking-tight leading-snug">
            {category.name}
          </h3>
          <ArrowRight className="w-4 h-4 text-text-muted group-hover:text-accent-cyan group-hover:translate-x-0.5 transition-transform duration-150 shrink-0" />
        </div>
        <p className="text-xs sm:text-[13px] text-text-secondary leading-relaxed line-clamp-2 mt-1.5">
          {category.description}
        </p>
      </div>
    </Link>
  );
}
