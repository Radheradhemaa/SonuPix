import React, { useRef, useState } from "react";
import { Upload, Camera, ArrowRight } from "lucide-react";
import { PASSPORT_STANDARDS, SAMPLE_PORTRAITS } from "../data/standards";

interface UploadScreenProps {
  selectedStandardId: string;
  onSelectStandard: (id: string) => void;
  onFileSelected: (file: File) => void;
  onSampleSelected: (url: string) => void;
  onOpenCamera: () => void;
}

export const UploadScreen: React.FC<UploadScreenProps> = ({
  selectedStandardId,
  onSelectStandard,
  onFileSelected,
  onSampleSelected,
  onOpenCamera,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragActive, setDragActive] = useState(false);

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      onFileSelected(file);
    }
  };

  return (
    <section
      id="studio-workspace"
      className="max-w-5xl mx-auto px-2.5 sm:px-4 py-2.5 sm:py-5"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 lg:gap-5 items-start">
        {/* Left Title & Standard Preset */}
        <div className="lg:col-span-5 space-y-2.5">
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-slate-900 leading-tight [text-wrap:balance]">
            Studio passport photos in five quick steps.
          </h1>

          <div className="bg-white border border-slate-200 rounded-xl p-2.5 sm:p-3 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label
                htmlFor="landing-standard"
                className="text-xs font-semibold text-slate-900"
              >
                Photo Size
              </label>
              <span className="text-[11px] font-mono tabular-nums text-slate-500">
                {PASSPORT_STANDARDS.find((s) => s.id === selectedStandardId)?.widthMm} ×{" "}
                {PASSPORT_STANDARDS.find((s) => s.id === selectedStandardId)?.heightMm} mm
              </span>
            </div>
            <select
              id="landing-standard"
              value={selectedStandardId}
              onChange={(e) => onSelectStandard(e.target.value)}
              className="w-full min-h-[36px] px-2.5 py-1 bg-slate-50 border border-slate-200 rounded-lg text-xs font-medium text-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
            >
              {PASSPORT_STANDARDS.map((std) => (
                <option key={std.id} value={std.id}>
                  {std.country} — {std.documentName}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Right Upload & Live Sample Studio Card */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-2.5 sm:p-4 space-y-3">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setDragActive(true);
            }}
            onDragLeave={() => setDragActive(false)}
            onDrop={handleDrop}
            className={`flex flex-col items-center justify-center text-center border-2 border-dashed rounded-xl px-3 py-4 sm:py-6 transition-colors ${
              dragActive
                ? "border-blue-600 bg-blue-50/60"
                : "border-slate-300 bg-slate-50/60 hover:border-slate-400"
            }`}
          >
            <div className="w-8 h-8 rounded-lg bg-blue-50 text-blue-700 flex items-center justify-center mb-1.5">
              <Upload className="w-4 h-4" aria-hidden="true" />
            </div>
            <h2 className="font-display text-sm sm:text-base font-semibold text-slate-900">
              Upload portrait photo
            </h2>

            <input
              ref={inputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) onFileSelected(file);
              }}
            />

            <div className="grid grid-cols-2 sm:flex items-center gap-2 w-full sm:w-auto mt-3">
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-blue-700 text-white text-xs font-medium rounded-lg hover:bg-blue-800 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Upload className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Choose Photo</span>
              </button>
              <button
                type="button"
                onClick={onOpenCamera}
                className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 min-h-[36px] bg-white border border-slate-300 text-slate-800 text-xs font-medium rounded-lg hover:bg-slate-50 active:scale-[0.98] transition-all whitespace-nowrap"
              >
                <Camera className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Camera</span>
              </button>
            </div>
          </div>

          {/* Instant Try-with-Sample Section */}
          <div className="space-y-1.5 pt-1 border-t border-slate-100">
            <span className="block text-[11px] font-medium text-slate-600">
              Try a sample
            </span>

            <div className="grid grid-cols-2 gap-1.5">
              {SAMPLE_PORTRAITS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  onClick={() => onSampleSelected(sample.url)}
                  className="group flex items-center gap-2 p-1.5 min-h-[42px] bg-slate-50 hover:bg-blue-50/70 border border-slate-200 hover:border-blue-300 rounded-lg text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600"
                >
                  <img
                    src={sample.url}
                    alt={sample.label}
                    referrerPolicy="no-referrer"
                    className="w-8 h-9 rounded object-cover bg-slate-200 shrink-0"
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-[11px] font-medium text-slate-900 truncate">
                      {sample.label}
                    </p>
                    <p className="text-[10px] text-slate-500 flex items-center gap-0.5 truncate">
                      <span>Open</span>
                      <ArrowRight className="w-2.5 h-2.5 shrink-0" />
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
};
