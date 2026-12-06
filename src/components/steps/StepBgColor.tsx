import React from "react";
import { Check } from "lucide-react";
import { BG_COLOR_PRESETS } from "../../data/standards";
import { BgColorState } from "../../types/passport";

interface StepBgColorProps {
  bgColor: BgColorState;
  bgRemoveEnabled: boolean;
  onEnableBgRemove: () => void;
  onUpdateBgColor: (patch: Partial<BgColorState>) => void;
}

export const StepBgColor: React.FC<StepBgColorProps> = ({
  bgColor,
  bgRemoveEnabled,
  onEnableBgRemove,
  onUpdateBgColor,
}) => {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
          03. Background Color
        </h2>
        <span className="text-[11px] font-mono tabular-nums text-slate-500">
          {bgColor.color.toUpperCase()}
        </span>
      </div>

      {!bgRemoveEnabled && (
        <div className="p-2 bg-pix-50 border border-pix-200 rounded-lg flex items-center justify-between gap-2">
          <p className="text-[11px] text-pix-900">
            Turn on Cutout to apply colors.
          </p>
          <button
            type="button"
            onClick={onEnableBgRemove}
            className="px-2 py-1 min-h-[28px] bg-pix-500 hover:bg-pix-600 text-white text-[11px] font-medium rounded-md whitespace-nowrap shrink-0"
          >
            Enable
          </button>
        </div>
      )}

      {/* Official & Studio Swatches */}
      <div className="grid grid-cols-2 gap-1.5">
        {BG_COLOR_PRESETS.map((preset) => {
          const active =
            bgColor.color.toLowerCase() === preset.hex.toLowerCase();
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onUpdateBgColor({ color: preset.hex })}
              className={`flex items-center gap-2 px-2 py-1.5 min-h-[36px] rounded-lg border text-left transition-all ${
                active
                  ? "border-pix-500 bg-pix-50/70 ring-1 ring-pix-500"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              <span
                className="w-4 h-4 rounded border border-slate-300 shrink-0 flex items-center justify-center"
                style={{ backgroundColor: preset.hex }}
              >
                {active && (
                  <Check
                    className={`w-2.5 h-2.5 ${
                      preset.hex === "#FFFFFF" ||
                      preset.hex === "#F8F9FA" ||
                      preset.hex === "#EAECEF" ||
                      preset.hex === "#DCEEFF" ||
                      preset.hex === "#F6F2EA"
                        ? "text-pix-700"
                        : "text-white"
                    }`}
                    aria-hidden="true"
                  />
                )}
              </span>
              <span className="text-[11px] font-semibold text-slate-900 truncate flex-1">
                {preset.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Custom Hex / Color Picker */}
      <div className="flex items-center gap-2 p-2 bg-slate-50 border border-slate-200 rounded-lg">
        <label className="relative flex items-center cursor-pointer shrink-0">
          <input
            type="color"
            value={bgColor.color}
            onChange={(e) => onUpdateBgColor({ color: e.target.value })}
            aria-label="Custom background color picker"
            className="w-8 h-8 rounded border border-slate-300 cursor-pointer bg-transparent p-0.5"
          />
        </label>
        <input
          type="text"
          value={bgColor.color.toUpperCase()}
          onChange={(e) => {
            const v = e.target.value;
            if (/^#[0-9A-Fa-f]{0,6}$/.test(v)) {
              onUpdateBgColor({ color: v });
            }
          }}
          aria-label="Custom background hex value"
          className="flex-1 min-w-0 px-2 py-1 bg-white border border-slate-300 rounded-md text-xs font-mono uppercase text-slate-900"
        />
        <button
          type="button"
          onClick={() => onUpdateBgColor({ color: "#FFFFFF" })}
          className="px-2.5 py-1 min-h-[32px] bg-white border border-slate-300 rounded-md text-[11px] font-medium text-slate-700 hover:bg-slate-100 whitespace-nowrap shrink-0"
        >
          White
        </button>
      </div>
    </div>
  );
};
