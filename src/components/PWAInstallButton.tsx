import { useState } from 'react';
import { Download, Share, PlusSquare, X } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export default function PWAInstallButton({ compact = false }: { compact?: boolean }) {
  const { canPrompt, isInstalled, isIOS, promptInstall } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) return null;
  if (!canPrompt && !isIOS) return null;

  const handleClick = async () => {
    if (canPrompt) {
      await promptInstall();
    } else if (isIOS) {
      setShowIOSGuide(true);
    }
  };

  return (
    <>
      <button
        type="button"
        onClick={handleClick}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg bg-accent hover:bg-accent-hover text-white font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          compact ? 'px-2.5 h-9 text-xs' : 'px-3 h-9 text-xs sm:text-sm'
        }`}
        aria-label="Install SonuPix App"
        title="Install SonuPix as an App"
      >
        <Download className="w-3.5 h-3.5 shrink-0" />
        <span className={compact ? 'hidden sm:inline' : ''}>Install App</span>
      </button>

      {showIOSGuide && (
        <div
          className="fixed inset-0 z-[120] bg-black/50 backdrop-blur-[2px] flex items-end sm:items-center justify-center p-4"
          onClick={() => setShowIOSGuide(false)}
          role="dialog"
          aria-modal="true"
          aria-label="Install SonuPix on iPhone or iPad"
        >
          <div
            className="w-full max-w-sm bg-surface border border-border rounded-2xl p-5 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-bold text-text-primary">Install SonuPix App</h2>
                <p className="text-xs text-text-secondary mt-0.5">
                  Add SonuPix to your Home Screen for quick full-screen access.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="p-1.5 rounded-lg text-text-muted hover:text-text-primary hover:bg-bg-secondary"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ol className="space-y-2.5 text-sm text-text-primary">
              <li className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-bg-secondary flex items-center justify-center shrink-0">
                  <Share className="w-4 h-4 text-accent" />
                </span>
                <span>Tap the <strong>Share</strong> button in Safari.</span>
              </li>
              <li className="flex items-center gap-2.5">
                <span className="w-7 h-7 rounded-lg bg-bg-secondary flex items-center justify-center shrink-0">
                  <PlusSquare className="w-4 h-4 text-accent" />
                </span>
                <span>Choose <strong>Add to Home Screen</strong>.</span>
              </li>
            </ol>
            <button
              type="button"
              onClick={() => setShowIOSGuide(false)}
              className="w-full h-10 rounded-lg bg-bg-secondary hover:bg-border text-text-primary text-sm font-semibold transition-colors"
            >
              Got it
            </button>
          </div>
        </div>
      )}
    </>
  );
}
