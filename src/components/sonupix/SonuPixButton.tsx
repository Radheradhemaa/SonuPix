import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Loader2 } from 'lucide-react';

export type SonuPixButtonVariant = 'primary' | 'secondary' | 'cyan' | 'ghost' | 'danger';
export type SonuPixButtonSize = 'sm' | 'md' | 'lg';

export interface SonuPixButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: SonuPixButtonVariant;
  size?: SonuPixButtonSize;
  loading?: boolean;
  leftIcon?: ReactNode;
  rightIcon?: ReactNode;
}

const VARIANT_CLASSES: Record<SonuPixButtonVariant, string> = {
  primary:
    'bg-accent hover:bg-accent-hover text-white border border-transparent shadow-sm shadow-accent/20',
  secondary:
    'bg-surface hover:bg-bg-secondary text-text-primary border border-border hover:border-border-hover',
  cyan:
    'bg-accent-cyan hover:bg-accent-cyan-hover text-slate-950 border border-transparent font-semibold shadow-sm shadow-accent-cyan/20',
  ghost:
    'bg-transparent hover:bg-bg-secondary text-text-secondary hover:text-text-primary border border-transparent',
  danger:
    'bg-error/10 hover:bg-error text-error hover:text-white border border-error/30',
};

const SIZE_CLASSES: Record<SonuPixButtonSize, string> = {
  sm: 'h-8.5 px-3 text-xs rounded-lg gap-1.5',
  md: 'h-10 px-4 text-sm rounded-xl gap-2',
  lg: 'h-11.5 px-6 text-sm sm:text-base rounded-xl gap-2',
};

export default function SonuPixButton({
  variant = 'primary',
  size = 'md',
  loading = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}: SonuPixButtonProps) {
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center font-semibold whitespace-nowrap shrink-0 cursor-pointer transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/60 focus-visible:ring-offset-2 focus-visible:ring-offset-bg disabled:opacity-50 disabled:cursor-not-allowed ${VARIANT_CLASSES[variant]} ${SIZE_CLASSES[size]} ${className}`}
      {...rest}
    >
      {loading ? <Loader2 className="w-4 h-4 animate-spin shrink-0" /> : leftIcon}
      {children}
      {!loading && rightIcon}
    </button>
  );
}
