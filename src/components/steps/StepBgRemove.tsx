import React from "react";
import {
  Eraser,
  Paintbrush,
  RotateCcw,
  RefreshCw,
  CheckCircle2,
  AlertCircle,
  Loader2,
} from "lucide-react";
import { BgRemoveState, SegmentationStage } from "../../types/passport";

interface StepBgRemoveProps {
  bgRemove: BgRemoveState;
  segStage: SegmentationStage;
  segError: string | null;
  onUpdateBgRemove: (patch: Partial<BgRemoveState>) => void;
  onRerunCutout: () => void;
  onResetBrush: () => void;
}

export const StepBgRemove: React.FC<StepBgRemoveProps> = ({
  bgRemove,
  segStage,
  segError,
  onUpdateBgRemove,
  onRerunCutout,
  onResetBrush,
}) => {
  const isWorking = segStage === "running-fast" || segStage === "modnet-ready";
  const hasCutout = segStage === "combined-ready";

  return (
    <div className="space-y-2.5">
      <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
        02. Background Removal
      </h2>

      {/* Cutout Status & Toggle */}
      <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-lg space-y-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-900">
              Auto Background Cutout
            </p>
            <p className="text-[11px] text-slate-500 flex items-center gap-1 mt-0.5">
              {isWorking ? (
                <>
                  <Loader2
                    className="w-3 h-3 animate-spin text-blue-700 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">Processing cutout...</span>
                </>
              ) : hasCutout ? (
                <>
                  <CheckCircle2
                    className="w-3 h-3 text-emerald-700 shrink-0"
                    aria-hidden="true"
                  />
                  <span className="truncate">Cutout ready</span>
                </>
              ) : segStage === "error" ? (
                <>
                  <AlertCircle
                    className="w-3 h-3 text-amber-700 shrink-0"
                    aria-hidden="true"
                  />
                  <span>Partial cutout</span>
                </>
              ) : (
                <span>
                  {bgRemove.enabled ? "Cutout enabled" : "Original background"}
                </span>
              )}
            </p>
          </div>

          <button
            type="button"
            onClick={() => onUpdateBgRemove({ enabled: !bgRemove.enabled })}
            className={`inline-flex items-center justify-center px-2.5 py-1 min-h-[32px] rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
              bgRemove.enabled
                ? "bg-blue-700 text-white hover:bg-blue-800"
                : "bg-white border border-slate-300 text-slate-800 hover:bg-slate-100"
            }`}
          >
            {bgRemove.enabled ? "Enabled" : "Remove BG"}
          </button>
        </div>

        {bgRemove.enabled && (
          <button
            type="button"
            disabled={isWorking}
            onClick={onRerunCutout}
            className="w-full inline-flex items-center justify-center gap-1.5 px-2.5 py-1 min-h-[30px] bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 text-[11px] font-medium rounded-lg transition-colors disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3 h-3 ${isWorking ? "animate-spin" : ""}`}
              aria-hidden="true"
            />
            <span>{isWorking ? "Processing..." : "Re-run Cutout"}</span>
          </button>
        )}
      </div>

      {segError && (
        <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <span>{segError}</span>
        </div>
      )}

      {bgRemove.enabled && (
        <>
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

          {/* Manual Touch-Up Brush */}
          <div className="space-y-2 pt-2 border-t border-slate-100">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-800">
                Touch-Up Brush
              </span>
              <button
                type="button"
                onClick={onResetBrush}
                className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-900"
              >
                <RotateCcw className="w-3 h-3" aria-hidden="true" />
                <span>Clear</span>
              </button>
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => onUpdateBgRemove({ brushMode: "none" })}
                className={`min-h-[34px] px-2 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  bgRemove.brushMode === "none"
                    ? "bg-slate-900 text-white border-slate-900"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                Off
              </button>
              <button
                type="button"
                onClick={() => onUpdateBgRemove({ brushMode: "erase" })}
                className={`inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  bgRemove.brushMode === "erase"
                    ? "bg-blue-700 text-white border-blue-700"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Eraser className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Erase</span>
              </button>
              <button
                type="button"
                onClick={() => onUpdateBgRemove({ brushMode: "restore" })}
                className={`inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 rounded-lg text-xs font-medium border transition-colors ${
                  bgRemove.brushMode === "restore"
                    ? "bg-blue-700 text-white border-blue-700"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
                }`}
              >
                <Paintbrush className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Restore</span>
              </button>
            </div>

            {bgRemove.brushMode !== "none" && (
              <div className="space-y-0.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-slate-700">Brush Size</span>
                  <span className="font-mono tabular-nums text-slate-600">
                    {bgRemove.brushSize} px
                  </span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={64}
                  step={2}
                  value={bgRemove.brushSize}
                  onChange={(e) =>
                    onUpdateBgRemove({ brushSize: Number(e.target.value) })
                  }
                  aria-label="Touch-up brush size"
                  className="w-full studio-slider"
                />
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};
