import React from "react";
import { AlertCircle } from "lucide-react";
import { BgRemoveState } from "../../types/passport";

interface StepBgRemoveProps {
  bgRemove: BgRemoveState;
  segError: string | null;
  onRetrySegmentation?: () => void;
  onUpdateBgRemove: (patch: Partial<BgRemoveState>) => void;
}

export const StepBgRemove: React.FC<StepBgRemoveProps> = ({
  bgRemove,
  segError,
  onRetrySegmentation,
  onUpdateBgRemove,
}) => {
  return (
    <div className="space-y-2.5">
      <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
        02. Background Removal
      </h2>

      {segError && (
        <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-center justify-between gap-2">
          <div className="flex items-start gap-1.5 min-w-0">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span className="break-words">{segError}</span>
          </div>
          {onRetrySegmentation && (
            <button
              type="button"
              onClick={onRetrySegmentation}
              className="px-2 py-1 rounded bg-amber-900 text-white font-medium shrink-0 hover:bg-amber-800 transition-colors"
            >
              Retry
            </button>
          )}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-700">Tightness</span>
            <span className="font-mono tabular-nums text-slate-600">
              {bgRemove.sensitivity}%
            </span>
          </div>
          <input
            type="range"
            min={12}
            max={85}
            step={1}
            value={bgRemove.sensitivity}
            onChange={(e) =>
              onUpdateBgRemove({ sensitivity: Number(e.target.value) })
            }
            aria-label="Edge tightness sensitivity"
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-700">Smoothness</span>
            <span className="font-mono tabular-nums text-slate-600">
              {bgRemove.feather} px
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={8}
            step={1}
            value={bgRemove.feather}
            onChange={(e) =>
              onUpdateBgRemove({ feather: Number(e.target.value) })
            }
            aria-label="Edge feather smoothness"
            className="w-full studio-slider"
          />
        </div>
      </div>
    </div>
  );
};
