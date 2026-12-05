import React from "react";
import { Upload } from "lucide-react";

interface HeaderProps {
  hasPhoto: boolean;
  onResetToUpload: () => void;
  onTriggerUpload: () => void;
}

export const Header: React.FC<HeaderProps> = ({
  hasPhoto,
  onResetToUpload,
  onTriggerUpload,
}) => {
  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200 print:hidden">
      <div className="max-w-6xl mx-auto px-2.5 sm:px-4 h-12 sm:h-14 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={onResetToUpload}
          aria-label="SonuPix Home"
          className="inline-flex items-center shrink-0 hover:opacity-90 transition-opacity focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 rounded"
        >
          <img
            src="/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png"
            alt="SonuPix"
            className="h-10 sm:h-12 w-auto object-contain mix-blend-multiply"
          />
        </button>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onTriggerUpload}
            className="inline-flex items-center justify-center gap-1 px-2.5 py-1 min-h-[30px] text-[11px] sm:text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 active:scale-[0.98] transition-all whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 focus-visible:ring-offset-1"
          >
            <Upload className="w-3 h-3 sm:w-3.5 sm:h-3.5 shrink-0" aria-hidden="true" />
            <span>{hasPhoto ? "New Photo" : "Upload Photo"}</span>
          </button>
        </div>
      </div>
    </header>
  );
};
