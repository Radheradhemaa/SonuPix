import React from "react";
import { Crop, Eraser, Palette, Shirt, Printer, Check } from "lucide-react";
import { StudioStep } from "../types/passport";

export const STEPS: Array<{
  id: StudioStep;
  num: string;
  shortLabel: string;
  fullLabel: string;
  icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: "crop", num: "01", shortLabel: "Crop", fullLabel: "Crop & Align", icon: Crop },
  { id: "bg-remove", num: "02", shortLabel: "BG Cut", fullLabel: "BG Remove", icon: Eraser },
  { id: "bg-color", num: "03", shortLabel: "Color", fullLabel: "BG Color", icon: Palette },
  { id: "clothes", num: "04", shortLabel: "Clothes", fullLabel: "Formal Wear", icon: Shirt },
  { id: "print", num: "05", shortLabel: "Print", fullLabel: "Print & Export", icon: Printer },
];

interface StepRailProps {
  activeStep: StudioStep;
  completedSteps: Set<StudioStep>;
  onSelectStep: (step: StudioStep) => void;
}

export const StepRail: React.FC<StepRailProps> = ({
  activeStep,
  completedSteps,
  onSelectStep,
}) => {
  return (
    <div
      role="tablist"
      aria-label="Passport photo workflow steps"
      className="bg-white border-b border-slate-200 print:hidden"
    >
      <div className="max-w-6xl mx-auto px-1 sm:px-4">
        <div className="grid grid-cols-5 gap-1 py-1">
          {STEPS.map((step) => {
            const Icon = step.icon;
            const isActive = activeStep === step.id;
            const isDone = completedSteps.has(step.id) && !isActive;

            return (
              <button
                key={step.id}
                role="tab"
                type="button"
                aria-selected={isActive}
                onClick={() => onSelectStep(step.id)}
                className={`group flex flex-col sm:flex-row items-center justify-center gap-0.5 sm:gap-1 min-h-[32px] px-1 sm:px-2 py-1 rounded-md text-center transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-600 ${
                  isActive
                    ? "bg-blue-700 text-white shadow-xs"
                    : isDone
                      ? "bg-slate-100 text-slate-900 hover:bg-slate-200/80"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900"
                }`}
              >
                <span className="flex items-center justify-center shrink-0">
                  {isDone ? (
                    <Check className="w-3 h-3 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <Icon className="w-3 h-3 sm:w-3.5 sm:h-3.5" aria-hidden="true" />
                  )}
                </span>
                <span className="text-[9.5px] sm:text-xs font-medium leading-none whitespace-nowrap truncate max-w-full">
                  <span className="sm:hidden">{step.shortLabel}</span>
                  <span className="hidden sm:inline">{step.fullLabel}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
