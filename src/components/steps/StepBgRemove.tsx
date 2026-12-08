import React from "react";
import { AlertCircle, RotateCw, Scissors } from "lucide-react";
import { BgRemoveState, SegmentationStage } from "../../types/passport";

interface StepBgRemoveProps {
  bgRemove: BgRemoveState;
  segStage: SegmentationStage;
  segError: string | null;
  onUpdateBgRemove: (patch: Partial<BgRemoveState>) => void;
  onToggleBgRemove: (enabled: boolean) => void;
  onRetryBgRemove: () => void;
}

export const StepBgRemove: React.FC<StepBgRemoveProps> = ({
  bgRemove,
  segStage,
  segError,
  onUpdateBgRemove,
  onToggleBgRemove,
  onRetryBgRemove,
}) => {
  const isRunning = segStage === "running-fast";

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
          02. Background Removal
        </h2>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onToggleBgRemove(!bgRemove.enabled)}
            aria-pressed={bgRemove.enabled}
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 min-h-[30px] rounded-lg text-[11px] font-medium transition-colors ${
              bgRemove.enabled
                ? "bg-pix-500 text-white hover:bg-pix-600"
                : "bg-slate-100 text-slate-700 hover:bg-slate-200 border border-slate-200"
            }`}
          >
            <Scissors className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{bgRemove.enabled ? "Auto Remove: On" : "Auto Remove: Off"}</span>
          </button>

          <button
            type="button"
            disabled={isRunning}
            onClick={onRetryBgRemove}
            className="inline-flex items-center gap-1 px-2.5 py-1 min-h-[30px] rounded-lg text-[11px] font-medium bg-white border border-slate-300 text-slate-700 hover:bg-slate-50 disabled:opacity-50 transition-colors"
          >
            <RotateCw
              className={`w-3.5 h-3.5 shrink-0 ${isRunning ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>Re-run</span>
          </button>
        </div>
      </div>

      {segError && (
        <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-center justify-between gap-2">
          <div className="flex items-start gap-1.5">
            <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
            <span>{segError}</span>
          </div>
          <button
            type="button"
            onClick={onRetryBgRemove}
            className="shrink-0 px-2 py-1 bg-amber-900 text-white text-[11px] font-medium rounded-md hover:bg-amber-800"
          >
            Retry
          </button>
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
