import { ChevronLeft, CheckCircle, File, X } from 'lucide-react';

interface ToolbarProps {
  fileName: string;
  onBack: () => void;
  onComplete: () => void;
}

export default function Toolbar({ fileName, onBack, onComplete }: ToolbarProps) {
  return (
    <header className="sticky top-0 z-[120] bg-surface/95 backdrop-blur-md border-b border-border h-11 flex items-center justify-between gap-2 px-3 sm:px-4 shrink-0">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <button
          type="button"
          onClick={onBack}
          className="w-8 h-8 inline-flex items-center justify-center hover:bg-bg-secondary rounded-lg transition-colors text-text-secondary hover:text-text-primary shrink-0 cursor-pointer"
          aria-label="Back to Upload"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 min-w-0">
          <div className="w-6.5 h-6.5 bg-accent/15 text-accent-cyan rounded-md flex items-center justify-center shrink-0">
            <File className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-bold text-text-primary tracking-tight truncate max-w-[140px] sm:max-w-[280px] md:max-w-md">
              {fileName}
            </h2>
            <p className="text-[10px] font-semibold text-accent-cyan uppercase tracking-wider hidden sm:block leading-none">
              Editing
            </p>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={onComplete}
          className="h-8 px-3 sm:px-4 rounded-lg bg-accent hover:bg-accent-hover text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
        >
          <CheckCircle className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Finish &amp; Download</span>
          <span className="sm:hidden">Finish</span>
        </button>

        <button
          type="button"
          onClick={onBack}
          className="w-8 h-8 inline-flex items-center justify-center hover:bg-bg-secondary rounded-lg transition-colors text-text-secondary hover:text-text-primary sm:hidden cursor-pointer"
          aria-label="Close"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </header>
  );
}
