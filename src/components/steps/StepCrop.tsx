import React from "react";
import {
  Crosshair,
  RotateCcw,
  RotateCw,
  FlipHorizontal2,
  Grid3X3,
  Crop,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { PASSPORT_STANDARDS } from "../../data/standards";
import {
  CropTransform,
  PassportStandard,
  PhotoLandmarks,
} from "../../types/passport";

interface StepCropProps {
  selectedStandardId: string;
  customMm: { width: number; height: number };
  standard: PassportStandard;
  transform: CropTransform;
  landmarks: PhotoLandmarks | null;
  isAnalyzing: boolean;
  analysisError: string | null;
  manualCropActive: boolean;
  onSelectStandard: (id: string) => void;
  onChangeCustomMm: (mm: { width: number; height: number }) => void;
  onUpdateTransform: (patch: Partial<CropTransform>) => void;
  onToggleManualCrop: () => void;
  onRotateQuarter: (dir: -1 | 1) => void;
  onFlipHorizontal: () => void;
  onAutoAlign: () => void;
  onResetCrop: () => void;
}

export const StepCrop: React.FC<StepCropProps> = ({
  selectedStandardId,
  customMm,
  standard,
  transform,
  landmarks,
  isAnalyzing,
  analysisError,
  manualCropActive,
  onSelectStandard,
  onChangeCustomMm,
  onUpdateTransform,
  onToggleManualCrop,
  onRotateQuarter,
  onFlipHorizontal,
  onAutoAlign,
  onResetCrop,
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
          01. Crop &amp; Align
        </h2>
        <span className="text-[11px] font-mono tabular-nums text-slate-500">
          {standard.widthMm}×{standard.heightMm} mm
        </span>
      </div>

      {/* Country / Document Preset */}
      <div className="space-y-1.5">
        <select
          id="step1-standard"
          aria-label="Document Standard"
          value={selectedStandardId}
          onChange={(e) => onSelectStandard(e.target.value)}
          className="w-full min-h-[36px] px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-pix-500"
        >
          {PASSPORT_STANDARDS.map((std) => (
            <option key={std.id} value={std.id}>
              {std.country} — {std.documentName}
            </option>
          ))}
          <option value="custom">Custom Size (mm)</option>
        </select>

        {selectedStandardId === "custom" && (
          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-0.5">
              <span className="text-[11px] text-slate-600">Width (mm)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={customMm.width}
                onChange={(e) =>
                  onChangeCustomMm({
                    ...customMm,
                    width: Math.max(15, Math.min(120, Number(e.target.value) || 35)),
                  })
                }
                className="w-full min-h-[34px] px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
              />
            </label>
            <label className="block space-y-0.5">
              <span className="text-[11px] text-slate-600">Height (mm)</span>
              <input
                type="number"
                min={15}
                max={120}
                value={customMm.height}
                onChange={(e) =>
                  onChangeCustomMm({
                    ...customMm,
                    height: Math.max(15, Math.min(120, Number(e.target.value) || 45)),
                  })
                }
                className="w-full min-h-[34px] px-2 py-1 bg-white border border-slate-300 rounded-lg text-xs font-mono tabular-nums"
              />
            </label>
          </div>
        )}
      </div>

      {/* Primary Crop Actions: Auto-Align, Manual Crop Box, Reset */}
      <div className="grid grid-cols-3 gap-1.5">
        <button
          type="button"
          onClick={onAutoAlign}
          disabled={isAnalyzing}
          className="inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 bg-pix-500 text-white text-xs font-medium rounded-lg hover:bg-pix-600 disabled:opacity-60 transition-colors"
        >
          <Crosshair className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {isAnalyzing ? "Aligning..." : "Auto-Align"}
          </span>
        </button>
        <button
          type="button"
          onClick={onToggleManualCrop}
          aria-pressed={manualCropActive}
          className={`inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 text-xs font-medium rounded-lg border transition-colors ${
            manualCropActive
              ? "bg-slate-900 text-white border-slate-900"
              : "bg-pix-50 text-pix-700 border-pix-200 hover:bg-pix-100"
          }`}
        >
          <Crop className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {manualCropActive ? "Close Crop" : "Manual Crop"}
          </span>
        </button>
        <button
          type="button"
          onClick={onResetCrop}
          className="inline-flex items-center justify-center gap-1 min-h-[34px] px-2 py-1 bg-slate-100 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-200 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </div>

      {/* Quick Orientation & Biometric Guide Tools */}
      <div className="grid grid-cols-4 gap-1.5">
        <button
          type="button"
          onClick={() => onRotateQuarter(-1)}
          title="Rotate 90° Left"
          className="inline-flex items-center justify-center gap-1 min-h-[32px] px-1.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium rounded-lg transition-colors"
        >
          <RotateCcw className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>-90°</span>
        </button>
        <button
          type="button"
          onClick={() => onRotateQuarter(1)}
          title="Rotate 90° Right"
          className="inline-flex items-center justify-center gap-1 min-h-[32px] px-1.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium rounded-lg transition-colors"
        >
          <RotateCw className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>+90°</span>
        </button>
        <button
          type="button"
          onClick={onFlipHorizontal}
          title="Flip Horizontal"
          className="inline-flex items-center justify-center gap-1 min-h-[32px] px-1.5 py-1 bg-slate-50 hover:bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-medium rounded-lg transition-colors"
        >
          <FlipHorizontal2 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Flip</span>
        </button>
        <button
          type="button"
          aria-pressed={transform.showBiometricGuides}
          onClick={() =>
            onUpdateTransform({
              showBiometricGuides: !transform.showBiometricGuides,
            })
          }
          title="Toggle Eye & Head Guides"
          className={`inline-flex items-center justify-center gap-1 min-h-[32px] px-1.5 py-1 border text-[11px] font-medium rounded-lg transition-colors ${
            transform.showBiometricGuides
              ? "bg-pix-500 text-white border-pix-500"
              : "bg-slate-50 hover:bg-slate-100 border-slate-200 text-slate-700"
          }`}
        >
          <Grid3X3 className="w-3 h-3 shrink-0" aria-hidden="true" />
          <span>Guides</span>
        </button>
      </div>

      {/* Zoom & Tilt Sliders side-by-side on mobile & desktop */}
      <div className="grid grid-cols-2 gap-2.5">
        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-700">Zoom</span>
            <span className="font-mono tabular-nums text-slate-600">
              {Math.round(transform.zoom * 100)}%
            </span>
          </div>
          <input
            type="range"
            min={0.35}
            max={6.0}
            step={0.02}
            value={transform.zoom}
            onChange={(e) =>
              onUpdateTransform({ zoom: Number(e.target.value) })
            }
            aria-label="Zoom level"
            className="w-full studio-slider"
          />
        </div>

        <div className="space-y-0.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-medium text-slate-700">Tilt</span>
            <span className="font-mono tabular-nums text-slate-600">
              {transform.rotationDeg > 0 ? "+" : ""}
              {transform.rotationDeg.toFixed(1)}°
            </span>
          </div>
          <input
            type="range"
            min={-25}
            max={25}
            step={0.2}
            value={transform.rotationDeg}
            onChange={(e) =>
              onUpdateTransform({ rotationDeg: Number(e.target.value) })
            }
            aria-label="Straighten rotation angle"
            className="w-full studio-slider"
          />
        </div>
      </div>

      {/* Compliance Status Summary */}
      {analysisError ? (
        <div className="p-2 bg-amber-50 border border-amber-200 rounded-lg text-[11px] text-amber-900 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-700" aria-hidden="true" />
          <span>{analysisError}</span>
        </div>
      ) : landmarks ? (
        <div className="p-2 bg-slate-50 border border-slate-200 rounded-lg space-y-1">
          <div className="grid grid-cols-2 gap-x-2 gap-y-0.5 text-[11px]">
            {[
              { ok: landmarks.faceDetected, label: "Face centered" },
              { ok: landmarks.eyesOpen, label: "Eyes open" },
              { ok: landmarks.neutralExpression, label: "Neutral" },
              { ok: landmarks.evenLighting, label: "Even light" },
            ].map((item) => (
              <div key={item.label} className="flex items-center gap-1">
                {item.ok ? (
                  <CheckCircle2 className="w-3 h-3 text-emerald-700 shrink-0" aria-hidden="true" />
                ) : (
                  <AlertCircle className="w-3 h-3 text-amber-600 shrink-0" aria-hidden="true" />
                )}
                <span className="text-slate-700 truncate">{item.label}</span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
