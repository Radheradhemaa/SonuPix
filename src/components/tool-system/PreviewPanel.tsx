import React, { useState, useEffect, useRef, useCallback } from 'react';
import { ZoomIn, ZoomOut, Maximize, Minimize, FileText, FileCode } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';

interface PreviewPanelProps {
  file: File | File[] | null;
  type?: 'image' | 'pdf' | 'doc';
}

const MIN_ZOOM = 0.1;
const MAX_ZOOM = 4.0;

function clampZoom(v: number) {
  return Math.max(MIN_ZOOM, Math.min(MAX_ZOOM, Math.round(v * 100) / 100));
}

export default function PreviewPanel({ file, type }: PreviewPanelProps) {
  const [zoom, setZoom] = useState(1.0);
  const [isFitToScreen, setIsFitToScreen] = useState(true);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  const zoomRef = useRef(zoom);
  const isFitRef = useRef(isFitToScreen);
  useEffect(() => {
    zoomRef.current = zoom;
    isFitRef.current = isFitToScreen;
  }, [zoom, isFitToScreen]);
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startZoom: number;
    startMidX: number;
    startMidY: number;
    startSL: number;
    startST: number;
  }>({ active: false, startDist: 0, startZoom: 1, startMidX: 0, startMidY: 0, startSL: 0, startST: 0 });
  const lastTapRef = useRef<number>(0);

  useEffect(() => {
    if (!file || Array.isArray(file)) return;

    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    setIsFitToScreen(true);
    setZoom(1.0);

    return () => URL.revokeObjectURL(url);
  }, [file]);

  const detectedType = type || (file && !Array.isArray(file) ?
    (file.type.startsWith('image/') ? 'image' :
     file.type === 'application/pdf' ? 'pdf' : 'doc') : 'doc');

  const handleZoomIn = useCallback(() => {
    setIsFitToScreen(false);
    setZoom((prev) => clampZoom(prev + (prev < 0.5 ? 0.1 : 0.25)));
  }, []);

  const handleZoomOut = useCallback(() => {
    setIsFitToScreen(false);
    setZoom((prev) => clampZoom(prev - (prev <= 0.5 ? 0.1 : 0.2)));
  }, []);

  const resetZoom = useCallback(() => {
    setIsFitToScreen(false);
    setZoom(1.0);
  }, []);

  const toggleFit = useCallback(() => {
    setIsFitToScreen((prev) => {
      const next = !prev;
      setZoom(next ? 1.0 : 1.0);
      if (next && containerRef.current) {
        containerRef.current.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
      }
      return next;
    });
  }, []);

  // Real two-finger pinch zoom + two-finger pan inside the preview viewport
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const onTouchStart = (e: TouchEvent) => {
      if (e.touches.length === 2) {
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        pinchRef.current = {
          active: true,
          startDist: Math.max(10, dist),
          startZoom: isFitRef.current ? 1.0 : zoomRef.current,
          startMidX: (e.touches[0].clientX + e.touches[1].clientX) / 2,
          startMidY: (e.touches[0].clientY + e.touches[1].clientY) / 2,
          startSL: el.scrollLeft,
          startST: el.scrollTop,
        };
      } else if (e.touches.length === 1) {
        const now = Date.now();
        if (now - lastTapRef.current < 280) {
          e.preventDefault();
          if (isFitRef.current) {
            isFitRef.current = false;
            zoomRef.current = 1.5;
            setIsFitToScreen(false);
            setZoom(1.5);
          } else {
            isFitRef.current = true;
            zoomRef.current = 1.0;
            setIsFitToScreen(true);
            setZoom(1.0);
            el.scrollTo({ top: 0, left: 0, behavior: 'smooth' });
          }
          lastTapRef.current = 0;
        } else {
          lastTapRef.current = now;
        }
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      if (e.touches.length === 2 && pinchRef.current.active) {
        e.preventDefault();
        const dx = e.touches[0].clientX - e.touches[1].clientX;
        const dy = e.touches[0].clientY - e.touches[1].clientY;
        const dist = Math.hypot(dx, dy);
        const midX = (e.touches[0].clientX + e.touches[1].clientX) / 2;
        const midY = (e.touches[0].clientY + e.touches[1].clientY) / 2;
        const rawNext = pinchRef.current.startZoom * (dist / pinchRef.current.startDist);
        if (!Number.isFinite(rawNext)) return;
        const nextZ = clampZoom(rawNext);
        isFitRef.current = false;
        zoomRef.current = nextZ;
        setIsFitToScreen(false);
        setZoom(nextZ);
        el.scrollLeft = pinchRef.current.startSL - (midX - pinchRef.current.startMidX);
        el.scrollTop = pinchRef.current.startST - (midY - pinchRef.current.startMidY);
      }
    };

    const onTouchEnd = (e: TouchEvent) => {
      if (e.touches.length < 2) {
        pinchRef.current.active = false;
      }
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
  }, []);

  if (!file) return null;

  return (
    <div className="w-full h-full flex flex-col relative bg-bg-secondary/30">
      {/* Compact Floating Zoom Controls */}
      <div className="absolute bottom-2 sm:bottom-3 left-1/2 -translate-x-1/2 z-[110] flex items-center gap-0.5 sm:gap-1 px-2 py-0.5 sm:px-2.5 sm:py-1 bg-surface/92 backdrop-blur-md border border-border rounded-xl shadow-lg">
        <button
          type="button"
          onClick={handleZoomOut}
          className="p-1 sm:p-1.5 hover:bg-bg-secondary rounded-lg transition-colors text-text-secondary cursor-pointer"
          title="Zoom Out (min 10%)"
          aria-label="Zoom out"
        >
          <ZoomOut className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <button
          type="button"
          onClick={resetZoom}
          className="text-[11px] font-bold w-10 sm:w-11 text-center text-text-primary hover:text-accent transition-colors cursor-pointer tabular-nums"
          title="Click to reset to 100% Zoom"
        >
          {Math.round((isFitToScreen ? 1 : zoom) * 100)}%
        </button>
        <button
          type="button"
          onClick={handleZoomIn}
          className="p-1 sm:p-1.5 hover:bg-bg-secondary rounded-lg transition-colors text-text-secondary cursor-pointer"
          title="Zoom In (max 400%)"
          aria-label="Zoom in"
        >
          <ZoomIn className="w-3.5 h-3.5 sm:w-4 sm:h-4" />
        </button>
        <div className="w-px h-3.5 bg-border mx-0.5" />
        <button
          type="button"
          onClick={toggleFit}
          className="p-1 sm:p-1.5 hover:bg-bg-secondary rounded-lg transition-colors text-text-secondary cursor-pointer"
          title={isFitToScreen ? 'Free Zoom Mode' : 'Fit to Screen'}
          aria-label={isFitToScreen ? 'Free zoom mode' : 'Fit to screen'}
        >
          {isFitToScreen ? <Minimize className="w-3.5 h-3.5 sm:w-4 sm:h-4" /> : <Maximize className="w-3.5 h-3.5 sm:w-4 sm:h-4" />}
        </button>
      </div>

      <div
        ref={containerRef}
        className="flex-1 overflow-auto p-1.5 sm:p-2.5 pb-12 custom-scrollbar touch-pan-x touch-pan-y"
        style={{ WebkitOverflowScrolling: 'touch', touchAction: 'pan-x pan-y pinch-zoom' }}
      >
        <div className="w-max min-w-full min-h-full flex flex-col items-center justify-start py-1 px-1">
          <AnimatePresence mode="wait">
            {detectedType === 'image' && previewUrl && (
              <motion.div
                key="image-preview"
                initial={{ opacity: 0, scale: 0.94 }}
                animate={{ opacity: 1, scale: 1 }}
                className="relative shadow-2xl rounded-xl sm:rounded-2xl overflow-hidden bg-white flex items-center justify-center shrink-0"
                style={{
                  width: isFitToScreen ? 'auto' : `${Math.round(680 * zoom)}px`,
                  maxWidth: isFitToScreen ? 'min(94vw, 850px)' : 'none',
                  maxHeight: isFitToScreen ? 'min(58dvh, 850px)' : 'none',
                }}
              >
                <img
                  src={previewUrl}
                  alt="Preview"
                  className="block object-contain w-full h-full select-none"
                  draggable={false}
                  referrerPolicy="no-referrer"
                />
              </motion.div>
            )}

            {detectedType === 'pdf' && previewUrl && (
              <motion.div
                key="pdf-preview"
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className="bg-white shadow-2xl rounded-xl sm:rounded-2xl overflow-hidden border border-border shrink-0"
                style={{
                  width: isFitToScreen ? 'min(94vw, 850px)' : `${Math.round(850 * zoom)}px`,
                  height: isFitToScreen ? 'min(58dvh, 1100px)' : `${Math.round(1100 * zoom)}px`,
                  maxWidth: isFitToScreen ? '100%' : 'none',
                }}
              >
                <iframe
                  src={`${previewUrl}#toolbar=0&navpanes=0&scrollbar=1`}
                  className="w-full h-full border-0"
                  title="PDF Preview"
                />
              </motion.div>
            )}

            {detectedType === 'doc' && (
              <motion.div
                key="doc-preview"
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                className="bg-white shadow-lg rounded-xl p-4 sm:p-8 overflow-y-auto border border-border shrink-0"
                style={{
                  width: isFitToScreen ? 'min(92vw, 720px)' : `${Math.round(720 * zoom)}px`,
                  maxWidth: isFitToScreen ? '100%' : 'none',
                }}
              >
                <div className="prose prose-slate max-w-none">
                  <div className="flex items-center gap-3 mb-4 pb-3 border-b border-border">
                    <div className="w-10 h-10 bg-accent/10 text-accent rounded-xl flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" />
                    </div>
                    <div className="min-w-0">
                      <h2 className="text-sm sm:text-base font-bold text-text-primary m-0 truncate">
                        {Array.isArray(file) ? file[0]?.name || 'File' : file.name}
                      </h2>
                      <p className="text-text-muted m-0 text-xs">
                        {Array.isArray(file)
                          ? file[0]
                            ? `${(file[0].size / 1024).toFixed(1)} KB • ${file[0].type}`
                            : ''
                          : `${(file.size / 1024).toFixed(1)} KB • ${file.type}`}
                      </p>
                    </div>
                  </div>

                  <div className="space-y-2.5">
                    <div className="h-3 bg-bg-secondary rounded-full w-3/4" />
                    <div className="h-3 bg-bg-secondary rounded-full w-full" />
                    <div className="h-3 bg-bg-secondary rounded-full w-5/6" />
                    <div className="h-3 bg-bg-secondary rounded-full w-2/3" />
                  </div>

                  <div className="mt-6 p-4 border-2 border-dashed border-border rounded-xl text-center">
                    <FileCode className="w-8 h-8 text-accent/30 mx-auto mb-1.5" />
                    <p className="text-xs text-text-muted font-medium">Document content preview is being processed...</p>
                  </div>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
