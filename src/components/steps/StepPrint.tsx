import React from "react";
import { Download, Printer, FileImage, Grid } from "lucide-react";
import { PAPER_PRESETS } from "../../data/standards";
import {
  PaperPreset,
  PassportStandard,
  PrintSettings,
} from "../../types/passport";
import {
  calculateSheetLayout,
  mmToPixels,
} from "../../utils/passportRenderer";

interface StepPrintProps {
  standard: PassportStandard;
  paper: PaperPreset;
  printSettings: PrintSettings;
  isExporting: boolean;
  isPrinting: boolean;
  onUpdatePrint: (patch: Partial<PrintSettings>) => void;
  onDownloadSingle: () => void;
  onDownloadSheet: () => void;
  onPrintNow: () => void;
}

export const StepPrint: React.FC<StepPrintProps> = ({
  standard,
  paper,
  printSettings,
  isExporting,
  isPrinting,
  onUpdatePrint,
  onDownloadSingle,
  onDownloadSheet,
  onPrintNow,
}) => {
  const singleW = mmToPixels(standard.widthMm, printSettings.dpi);
  const singleH = mmToPixels(standard.heightMm, printSettings.dpi);

  const sheetLayout = calculateSheetLayout(
    standard,
    paper,
    printSettings.dpi,
    printSettings.gapMm,
    printSettings.copies
  );

  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
          05. Print Sheet &amp; Export
        </h2>
        <span className="font-mono tabular-nums text-[11px] font-medium text-slate-600">
          {printSettings.previewMode === "sheet"
            ? `${sheetLayout.sheetW}×${sheetLayout.sheetH}`
            : `${singleW}×${singleH}`}
        </span>
      </div>

      {/* Preview Mode Switch: Single vs Print Sheet */}
      <div className="grid grid-cols-2 gap-1 p-0.5 bg-slate-100 rounded-lg">
        <button
          type="button"
          onClick={() => onUpdatePrint({ previewMode: "single" })}
          className={`inline-flex items-center justify-center gap-1 min-h-[32px] px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
            printSettings.previewMode === "single"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <FileImage className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Single</span>
        </button>
        <button
          type="button"
          onClick={() => onUpdatePrint({ previewMode: "sheet" })}
          className={`inline-flex items-center justify-center gap-1 min-h-[32px] px-2 py-1 rounded-md text-xs font-semibold transition-colors ${
            printSettings.previewMode === "sheet"
              ? "bg-white text-slate-900 shadow-xs"
              : "text-slate-600 hover:text-slate-900"
          }`}
        >
          <Grid className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Print Sheet</span>
        </button>
      </div>

      {/* Export Resolution & File Format */}
      <div className="grid grid-cols-2 gap-2">
        <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-slate-100 rounded-lg">
          {([300, 600] as const).map((dpi) => (
            <button
              key={dpi}
              type="button"
              onClick={() => onUpdatePrint({ dpi })}
              className={`min-h-[30px] rounded-md text-[11px] font-mono font-medium transition-colors ${
                printSettings.dpi === dpi
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              {dpi} DPI
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-0.5 p-0.5 bg-slate-100 rounded-lg">
          <button
            type="button"
            onClick={() => onUpdatePrint({ format: "image/png" })}
            className={`min-h-[30px] rounded-md text-[11px] font-semibold transition-colors ${
              printSettings.format === "image/png"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            PNG
          </button>
          <button
            type="button"
            onClick={() => onUpdatePrint({ format: "image/jpeg" })}
            className={`min-h-[30px] rounded-md text-[11px] font-semibold transition-colors ${
              printSettings.format === "image/jpeg"
                ? "bg-white text-slate-900 shadow-xs"
                : "text-slate-600 hover:text-slate-900"
            }`}
          >
            JPEG
          </button>
        </div>
      </div>

      {/* Sheet Layout Settings (shown when Print Sheet tab is active) */}
      {printSettings.previewMode === "sheet" && (
        <div className="space-y-2 pt-2 border-t border-slate-100">
          <select
            id="paper-preset"
            aria-label="Paper Size"
            value={printSettings.paperId}
            onChange={(e) => {
              const nextPaperId = e.target.value;
              const nextPaper = PAPER_PRESETS.find((p) => p.id === nextPaperId);
              onUpdatePrint({
                paperId: nextPaperId,
                copies: nextPaper?.fixedCols ? nextPaper.fixedCols : 0,
              });
            }}
            className="w-full min-h-[34px] px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
          >
            {PAPER_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label} — {p.description}
              </option>
            ))}
          </select>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-[11px] gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <span className="font-medium text-slate-700">Copies</span>
                {paper.fixedCols && (
                  <span className="text-[10px] font-mono text-slate-500 truncate">
                    ({sheetLayout.cols}/row · {sheetLayout.cellWidthMm}×{sheetLayout.cellHeightMm}mm)
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  aria-label="Decrease copies"
                  disabled={sheetLayout.usedCopies <= 1}
                  onClick={() =>
                    onUpdatePrint({
                      copies: Math.max(1, sheetLayout.usedCopies - 1),
                    })
                  }
                  className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  −
                </button>
                <span className="font-mono tabular-nums text-slate-700 min-w-[38px] text-center">
                  {sheetLayout.usedCopies}/{sheetLayout.maxCopies}
                </span>
                <button
                  type="button"
                  aria-label="Increase copies"
                  disabled={sheetLayout.usedCopies >= sheetLayout.maxCopies}
                  onClick={() =>
                    onUpdatePrint({
                      copies: Math.min(
                        sheetLayout.maxCopies,
                        sheetLayout.usedCopies + 1
                      ),
                    })
                  }
                  className="w-6 h-6 inline-flex items-center justify-center rounded border border-slate-200 bg-white hover:bg-slate-100 text-xs font-semibold text-slate-700 disabled:opacity-40"
                >
                  +
                </button>
              </div>
            </div>
            <input
              type="range"
              min={1}
              max={sheetLayout.maxCopies}
              step={1}
              value={sheetLayout.usedCopies}
              onChange={(e) =>
                onUpdatePrint({ copies: Number(e.target.value) })
              }
              aria-label="Number of photo copies on print sheet"
              className="w-full studio-slider"
            />
            {paper.fixedCols && (
              <div className="grid grid-cols-5 gap-1 pt-0.5">
                {[1, 2, 3, 4]
                  .map((r) => r * sheetLayout.cols)
                  .filter((c) => c < sheetLayout.maxCopies)
                  .concat([sheetLayout.maxCopies])
                  .slice(0, 5)
                  .map((count) => {
                    const rowsForCount = Math.ceil(count / sheetLayout.cols);
                    const active = sheetLayout.usedCopies === count;
                    return (
                      <button
                        key={count}
                        type="button"
                        onClick={() => onUpdatePrint({ copies: count })}
                        className={`min-h-[26px] px-1 rounded-md border text-[10px] font-semibold transition-colors ${
                          active
                            ? "bg-blue-700 text-white border-blue-700"
                            : "bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100"
                        }`}
                      >
                        {count === sheetLayout.maxCopies
                          ? `All (${count})`
                          : `${rowsForCount}R (${count})`}
                      </button>
                    );
                  })}
              </div>
            )}
          </div>

          <div className="flex items-center justify-between gap-2">
            <label className="flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={printSettings.showCutMarks}
                onChange={(e) =>
                  onUpdatePrint({ showCutMarks: e.target.checked })
                }
                className="w-3.5 h-3.5 rounded accent-blue-700"
              />
              <span className="text-[11px] text-slate-700">Scissor cut lines</span>
            </label>

            <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
              {[0, 2, 4].map((gap) => (
                <button
                  key={gap}
                  type="button"
                  onClick={() => onUpdatePrint({ gapMm: gap })}
                  className={`px-2 py-0.5 rounded text-[11px] font-mono transition-colors ${
                    printSettings.gapMm === gap
                      ? "bg-white text-slate-900 shadow-xs"
                      : "text-slate-600"
                  }`}
                >
                  {gap}mm
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Primary Download & Direct Print Actions */}
      <div className="grid grid-cols-2 gap-2 pt-0.5">
        <button
          type="button"
          disabled={isExporting || isPrinting}
          onClick={
            printSettings.previewMode === "single"
              ? onDownloadSingle
              : onDownloadSheet
          }
          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-blue-700 text-white text-xs font-semibold rounded-lg hover:bg-blue-800 active:scale-[0.99] transition-all disabled:opacity-60"
        >
          <Download className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {isExporting
              ? "Rendering..."
              : printSettings.previewMode === "single"
                ? "Download"
                : "Download Sheet"}
          </span>
        </button>

        <button
          type="button"
          disabled={isExporting || isPrinting}
          onClick={onPrintNow}
          className="inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3 py-1.5 bg-slate-900 text-white text-xs font-semibold rounded-lg hover:bg-slate-800 active:scale-[0.99] transition-all disabled:opacity-60"
        >
          <Printer className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
          <span className="truncate">
            {isPrinting
              ? "Preparing..."
              : printSettings.previewMode === "single"
                ? "Direct Print"
                : "Print Sheet"}
          </span>
        </button>
      </div>
    </div>
  );
};
