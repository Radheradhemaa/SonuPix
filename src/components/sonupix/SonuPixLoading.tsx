export interface SonuPixLoadingProps {
  label?: string;
  progress?: number;
  className?: string;
  compact?: boolean;
}

export default function SonuPixLoading({
  label,
  progress,
  className = '',
  compact = false,
}: SonuPixLoadingProps) {
  const clamped = typeof progress === 'number' ? Math.max(0, Math.min(100, progress)) : undefined;

  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center text-center ${
        compact ? 'py-6 gap-2.5' : 'py-14 gap-4'
      } ${className}`}
    >
      <div className={`relative ${compact ? 'w-8 h-8' : 'w-11 h-11'}`}>
        <div className="absolute inset-0 rounded-full border-2 border-border" />
        <div className="absolute inset-0 rounded-full border-2 border-transparent border-t-accent border-r-accent-cyan animate-spin" />
      </div>

      {label && <p className="text-xs sm:text-sm font-medium text-text-secondary">{label}</p>}

      {clamped !== undefined && (
        <div className="w-full max-w-xs space-y-1.5">
          <div className="h-1.5 w-full rounded-full bg-bg-secondary overflow-hidden">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent to-accent-cyan transition-all duration-150"
              style={{ width: `${clamped}%` }}
            />
          </div>
          <p className="font-mono text-[11px] font-semibold text-text-muted tabular-nums">
            {Math.round(clamped)}%
          </p>
        </div>
      )}
    </div>
  );
}
