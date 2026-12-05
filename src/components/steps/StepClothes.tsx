import React, { useState } from "react";
import {
  EyeOff,
  Hand,
  Maximize2,
  RotateCcw,
  Scissors,
  Shirt,
} from "lucide-react";
import { ATTIRE_CATALOG } from "../../data/standards";
import { ClothesState, TouchUpTool } from "../../types/passport";

interface StepClothesProps {
  clothes: ClothesState;
  brushMode: TouchUpTool;
  suitHandlesVisible: boolean;
  onToggleSuitHandles: () => void;
  onUpdateClothes: (patch: Partial<ClothesState>) => void;
  onSelectBrushMode: (mode: TouchUpTool) => void;
  onClearSuitCut: () => void;
  onResetClothesFit: () => void;
}

export const StepClothes: React.FC<StepClothesProps> = ({
  clothes,
  brushMode,
  suitHandlesVisible,
  onToggleSuitHandles,
  onUpdateClothes,
  onSelectBrushMode,
  onClearSuitCut,
  onResetClothesFit,
}) => {
  const [filterCat, setFilterCat] = useState<"all" | "mens" | "womens">("all");

  const filteredAttire = ATTIRE_CATALOG.filter((item) => {
    if (filterCat === "all" || item.category === "none" || item.category === "unisex") {
      return true;
    }
    return item.category === filterCat;
  });

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
          04. Formal Attire
        </h2>
        {clothes.attireId !== "none" && (
          <div className="flex items-center gap-1">
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={onToggleSuitHandles}
              className={`inline-flex items-center gap-1 text-[11px] min-h-[26px] px-2 rounded-md border transition-colors ${
                suitHandlesVisible
                  ? "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                  : "border-blue-700 bg-blue-50 text-blue-700 font-medium"
              }`}
            >
              {suitHandlesVisible ? (
                <EyeOff className="w-3 h-3" aria-hidden="true" />
              ) : (
                <Maximize2 className="w-3 h-3" aria-hidden="true" />
              )}
              <span>{suitHandlesVisible ? "Hide Frame" : "Show Frame"}</span>
            </button>
            <button
              type="button"
              onClick={onResetClothesFit}
              className="inline-flex items-center gap-1 text-[11px] text-slate-600 hover:text-slate-900 min-h-[26px] px-1.5 rounded-md border border-slate-200 bg-white hover:bg-slate-100 transition-colors"
            >
              <RotateCcw className="w-3 h-3" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        )}
      </div>

      {/* Category Filter Tabs (All / Gents / Women) */}
      <div className="grid grid-cols-3 gap-1 p-0.5 bg-slate-100 rounded-lg">
        {(
          [
            { id: "all", label: "All Suits" },
            { id: "mens", label: "Gents" },
            { id: "womens", label: "Women" },
          ] as const
        ).map((tab) => {
          const active = filterCat === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              data-suit-frame-keep="true"
              onClick={() => setFilterCat(tab.id)}
              className={`min-h-[28px] rounded-md text-[11px] font-semibold transition-all ${
                active
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Attire Selection Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-1.5">
        {filteredAttire.map((item) => {
          const active = clothes.attireId === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onUpdateClothes({ attireId: item.id })}
              className={`flex items-center gap-1.5 p-1.5 min-h-[40px] rounded-lg border text-left transition-all ${
                active
                  ? "border-blue-700 bg-blue-50/70 ring-1 ring-blue-700"
                  : "border-slate-200 bg-white hover:bg-slate-50"
              }`}
            >
              {item.imageUrl ? (
                <img
                  src={item.imageUrl}
                  alt={item.label}
                  referrerPolicy="no-referrer"
                  className="w-7 h-7 rounded object-cover bg-slate-100 border border-slate-200 shrink-0"
                />
              ) : (
                <div className="w-7 h-7 rounded bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-500 shrink-0">
                  <Shirt className="w-3.5 h-3.5" aria-hidden="true" />
                </div>
              )}
              <span className="text-[11px] font-semibold text-slate-900 leading-tight line-clamp-2 min-w-0 flex-1">
                {item.label}
              </span>
            </button>
          );
        })}
      </div>

      {/* Quick Collar & Suit Cut Controls */}
      {clothes.attireId !== "none" && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-800">
              Collar &amp; Suit Cut
            </span>
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={onClearSuitCut}
              className="inline-flex items-center gap-1 text-[10px] text-slate-500 hover:text-slate-900 px-1.5 py-0.5 rounded hover:bg-slate-100"
            >
              <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
              <span>Reset Collar</span>
            </button>
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={() => onSelectBrushMode("cut-suit")}
              className={`inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                brushMode === "cut-suit"
                  ? "bg-blue-700 text-white border-blue-700"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Scissors className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Cut Collar</span>
            </button>
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={() => onSelectBrushMode("restore-suit")}
              className={`inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                brushMode === "restore-suit"
                  ? "bg-blue-700 text-white border-blue-700"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Shirt className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Fix Suit</span>
            </button>
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={() => onSelectBrushMode("none")}
              className={`inline-flex items-center justify-center gap-1 min-h-[30px] px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                brushMode === "none"
                  ? "bg-slate-900 text-white border-slate-900"
                  : "bg-white text-slate-700 border-slate-200 hover:bg-slate-50"
              }`}
            >
              <Hand className="w-3 h-3 shrink-0" aria-hidden="true" />
              <span>Move Suit</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
