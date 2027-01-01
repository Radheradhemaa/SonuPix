import { useState, useRef, useEffect, type ReactNode } from 'react';
import {
  Undo2,
  Redo2,
  RotateCcw,
  Save,
  ZoomIn,
  ZoomOut,
  Check,
} from 'lucide-react';

interface StudioShellProps {
  leftPanel: ReactNode;
  centerCanvas: ReactNode;
  rightPanel: ReactNode;
  toolbarExtra?: ReactNode;
  leftTitle?: string;
  rightTitle?: string;
  canUndo?: boolean;
  canRedo?: boolean;
  onUndo?: () => void;
  onRedo?: () => void;
  onReset?: () => void;
  onSave?: () => void;
  savedNotice?: boolean;
  zoom?: number;
  onZoomChange?: (zoom: number) => void;
  minZoom?: number;
  maxZoom?: number;
  statusNote?: string;
  defaultMobileTab?: 'editor' | 'preview' | 'settings';
}

export default function StudioShell({
  leftPanel,
  centerCanvas,
  rightPanel,
  toolbarExtra,
  leftTitle = 'Editor',
  rightTitle = 'Settings',
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  onReset,
  onSave,
  savedNotice,
  zoom,
  onZoomChange,
  minZoom = 0.1,
  maxZoom = 2,
  statusNote,
  defaultMobileTab = 'preview',
}: StudioShellProps) {
  const [mobileTab, setMobileTab] = useState<'editor' | 'preview' | 'settings'>(defaultMobileTab);
  const canvasViewportRef = useRef<HTMLElement>(null);
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startSL: number;
    startST: number;
  }>({ active: false, startDist: 0, startZoom: 1, startMidX: 0, startMidY: 0, startSL: 0, startST: 0 });

  const zoomRef = useRef(zoom);
  const onZoomChangeRef = useRef(onZoomChange);
  useEffect(() => {
    zoomRef.current = zoom;
    onZoomChangeRef.current = onZoomChange;
  }, [zoom, onZoomChange]);

  const hasPinchZoom = typeof zoom === 'number' && typeof onZoomChange === 'function';

  useEffect(() => {
    const el = canvasViewportRef.current;
    if (!el || !hasPinchZoom) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        if (e.cancelable) e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        pinchRef.current = {
          active: true,
          startDist: Math.max(10, dist),
          startZoom: typeof zoomRef.current === 'number' ? zoomRef.current : 1,
          startMidX: (e.touches[0].clientX + e.touches[1].clientX) / 2,
          startMidY: (e.touches[0].clientY + e.touches[1].clientY) / 2,
          startSL: el.scrollLeft,
          startST: el.scrollTop,
        };
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current.active) {
        if (e.cancelable) e.preventDefault();
        const dist = Math.hypot(
          e.touches[0].clientX - e.touches[1].clientX,
          e.touches[0].clientY - e.touches[1].clientY
        );
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const rawNext = pinchRef.current.startZoom * (dist / pinchRef.current.startDist);
        if (!Number.isFinite(rawNext)) return;
        const nextZ = Math.max(minZoom, Math.min(maxZoom, Number(rawNext.toFixed(2))));
        zoomRef.current = nextZ;
        onZoomChangeRef.current?.(nextZ);
        el.scrollLeft = pinchRef.current.startSL - (midX - pinchRef.current.startMidX);
        el.scrollTop = pinchRef.current.startST - (midY - pinchRef.current.startMidY);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) pinchRef.current.active = false;
    };

    el.addEventListener('touchstart', onTouchStart, { passive: false });
    el.addEventListener('touchmove', onTouchMove, { passive: false });
    el.addEventListener('touchend', onTouchEnd);
    el.addEventListener('touchcancel', onTouchEnd);
    return () => {
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchmove', onTouchMove);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [hasPinchZoom, minZoom, maxZoom]);

  return (
    <div className="flex flex-col gap-2.5 w-full">
      {/* Top Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 bg-bg-secondary/60 border border-border rounded-xl px-2.5 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {onUndo && (
            <button
              type="button"
              onClick={onUndo}
              disabled={!canUndo}
              title="Undo (Ctrl+Z)"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-border bg-surface text-text-primary text-xs font-semibold hover:bg-bg-secondary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Undo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Undo</span>
            </button>
          )}
          {onRedo && (
            <button
              type="button"
              onClick={onRedo}
              disabled={!canRedo}
              title="Redo (Ctrl+Y)"
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-border bg-surface text-text-primary text-xs font-semibold hover:bg-bg-secondary disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
            >
              <Redo2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Redo</span>
            </button>
          )}
          {onSave && (
            <button
              type="button"
              onClick={onSave}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-surface text-text-primary text-xs font-semibold hover:bg-bg-secondary cursor-pointer"
            >
              {savedNotice ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-600" />
                  <span className="text-emerald-700 dark:text-emerald-400">Saved</span>
                </>
              ) : (
                <>
                  <Save className="w-3.5 h-3.5" />
                  <span>Save</span>
                </>
              )}
            </button>
          )}
          {onReset && (
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1 px-2 py-1.5 rounded-lg border border-border bg-surface text-text-secondary text-xs font-semibold hover:text-red-600 hover:border-red-300 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset</span>
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {typeof zoom === 'number' && onZoomChange && (
            <div className="inline-flex items-center gap-1 bg-surface border border-border rounded-lg px-1.5 py-1">
              <button
                type="button"
                aria-label="Zoom out"
                onClick={() => onZoomChange(Math.max(minZoom, Number((zoom - (zoom <= 0.5 ? 0.1 : 0.15)).toFixed(2))))}
                className="p-0.5 text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <span className="text-[11px] font-bold tabular-nums min-w-[36px] text-center text-text-primary">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                aria-label="Zoom in"
                onClick={() => onZoomChange(Math.min(maxZoom, Number((zoom + 0.15).toFixed(2))))}
                className="p-0.5 text-text-secondary hover:text-text-primary cursor-pointer"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
          {toolbarExtra}
        </div>
      </div>

      {/* Mobile Tab Switcher */}
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-bg-secondary border border-border lg:hidden">
        {(
          [
            ['editor', leftTitle],
            ['preview', 'Preview'],
            ['settings', rightTitle],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setMobileTab(id)}
            className={`py-2 px-2 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
              mobileTab === id
                ? 'bg-surface text-accent shadow-xs border border-accent/30'
                : 'text-text-secondary hover:text-text-primary'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* 3-Panel Professional Studio Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-[270px_minmax(0,1fr)_270px] xl:grid-cols-[290px_minmax(0,1fr)_290px] gap-3 items-start">
        {/* Left Panel: Templates / Elements / Uploads */}
        <section
          className={`${
            mobileTab === 'editor' ? 'block' : 'hidden'
          } lg:block bg-surface border border-border rounded-xl p-3 pb-6 space-y-3 lg:sticky lg:top-[4.75rem] lg:max-h-[calc(100dvh-5.5rem)] overflow-y-auto custom-scrollbar`}
        >
          <div className="hidden lg:flex items-center justify-between pb-1.5 border-b border-border">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-secondary">
              {leftTitle}
            </h2>
          </div>
          {leftPanel}
        </section>

        {/* Center Panel: Live Design Canvas */}
        <section
          ref={canvasViewportRef}
          style={{ touchAction: 'pan-x pan-y pinch-zoom', WebkitOverflowScrolling: 'touch' }}
          className={`${
            mobileTab === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-col items-center justify-start sm:justify-center bg-bg-secondary/50 border border-border rounded-xl p-2 sm:p-5 min-h-[260px] sm:min-h-[380px] lg:min-h-[540px] max-h-[68dvh] lg:max-h-none overflow-auto custom-scrollbar`}
        >
          {centerCanvas}
          {statusNote && (
            <p className="mt-2 sm:mt-3 text-[11px] text-text-muted text-center">{statusNote}</p>
          )}
        </section>

        {/* Right Panel: Properties & Customization */}
        <section
          className={`${
            mobileTab === 'settings' ? 'block' : 'hidden'
          } lg:block bg-surface border border-border rounded-xl p-3 pb-6 space-y-3 lg:sticky lg:top-[4.75rem] lg:max-h-[calc(100dvh-5.5rem)] overflow-y-auto custom-scrollbar`}
        >
          <div className="hidden lg:flex items-center justify-between pb-1.5 border-b border-border">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-text-secondary">
              {rightTitle}
            </h2>
          </div>
          {rightPanel}
        </section>
      </div>
    </div>
  );
}
