import { useEffect } from 'react';
import { CheckCircle2, AlertTriangle, AlertCircle, Info, X } from 'lucide-react';

export type SonuPixToastType = 'success' | 'warning' | 'error' | 'info';

export interface SonuPixToastProps {
  open: boolean;
  message: string;
  type?: SonuPixToastType;
  duration?: number;
  onClose: () => void;
}

const STYLE_MAP: Record<SonuPixToastType, { border: string; iconColor: string; Icon: typeof CheckCircle2 }> = {
  success: { border: 'border-success/40', iconColor: 'text-success', Icon: CheckCircle2 },
  warning: { border: 'border-warning/40', iconColor: 'text-warning', Icon: AlertTriangle },
  error: { border: 'border-error/40', iconColor: 'text-error', Icon: AlertCircle },
  info: { border: 'border-accent-cyan/40', iconColor: 'text-accent-cyan', Icon: Info },
};

export default function SonuPixToast({
  open,
  message,
  type = 'info',
  duration = 3200,
  onClose,
}: SonuPixToastProps) {
  useEffect(() => {
    if (!open || duration <= 0) return;
    const timer = window.setTimeout(onClose, duration);
    return () => window.clearTimeout(timer);
  }, [open, duration, onClose]);

  if (!open) return null;

  const { border, iconColor, Icon } = STYLE_MAP[type];

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-5 right-5 z-[180] max-w-sm w-[calc(100vw-2.5rem)]"
    >
      <div
        className={`flex items-center gap-3 px-4 py-3 rounded-xl bg-surface-elevated border ${border} shadow-2xl shadow-black/40 text-text-primary`}
      >
        <Icon className={`w-4.5 h-4.5 shrink-0 ${iconColor}`} />
        <p className="text-xs sm:text-sm font-medium leading-snug flex-1">{message}</p>
        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss notification"
          className="p-1 rounded-md text-text-muted hover:text-text-primary hover:bg-bg-secondary cursor-pointer shrink-0"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
}
