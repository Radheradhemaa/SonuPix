import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Crop,
  Download,
  Droplets,
  Eraser,
  Eye,
  EyeOff,
  Hand,
  Lock,
  Maximize2,
  Paintbrush,
  RotateCcw,
  RotateCw,
  Scissors,
  Shirt,
  SmilePlus,
  Sparkles,
  SunMedium,
  Undo2,
  Unlock,
  Wand2,
  X,
  ZoomIn,
  ZoomOut,
} from "lucide-react";
import {
  AttireOption,
  BgColorState,
  BgRemoveState,
  ClothesState,
  CropTransform,
  ManualCropRect,
  PaperPreset,
  PassportStandard,
  PhotoLandmarks,
  PrintSettings,
  SegmentationStage,
  StudioStep,
} from "../types/passport";
import {
  computeAttireLayout,
  renderPassportComposite,
  renderPrintSheet,
  transformToCropRect,
} from "../utils/passportRenderer";
import { applySkinRetouchStamp } from "../utils/skinRetouch";

interface StudioPreviewProps {
  activeStep: StudioStep;
  sourceImg: HTMLImageElement;
  matteCanvas: HTMLCanvasElement | null;
  decontaminatedCanvas: HTMLCanvasElement | null;
  brushMaskCanvas: HTMLCanvasElement | null;
  ultraHdSourceCanvas: HTMLCanvasElement | null;
  smoothedSubjectCanvas: HTMLCanvasElement | null;
  retouchCanvas: HTMLCanvasElement | null;
  suitMaskCanvas: HTMLCanvasElement | null;
  attireSprite: HTMLCanvasElement | null;
  attireOption: AttireOption;
  standard: PassportStandard;
  paper: PaperPreset;
  landmarks: PhotoLandmarks | null;
  transform: CropTransform;
  bgRemove: BgRemoveState;
  bgColor: BgColorState;
  clothes: ClothesState;
  printSettings: PrintSettings;
  segStage: SegmentationStage;
  isAnalyzing: boolean;
  suitHandlesVisible: boolean;
  canUndoTouchUp: boolean;
  onChangeSuitHandlesVisible: (visible: boolean) => void;
  onUpdateTransform: (patch: Partial<CropTransform>) => void;
  onUpdateBgRemove: (patch: Partial<BgRemoveState>) => void;
  onUpdateBgColor: (patch: Partial<BgColorState>) => void;
  onUpdateClothes: (patch: Partial<ClothesState>) => void;
  onBrushStrokeStart: () => void;
  onBrushStrokeEnd: () => void;
  onUndoTouchUp: () => void;
  onResetBrush: () => void;
  isExporting?: boolean;
  onDownloadSingle: () => void;
  manualCropActive: boolean;
  onToggleManualCrop: () => void;
  onApplyManualCrop: (rect: ManualCropRect, freeAspectRatio?: number) => void;
}

export const StudioPreview: React.FC<StudioPreviewProps> = ({
  activeStep,
  sourceImg,
  matteCanvas,
  decontaminatedCanvas,
  brushMaskCanvas,
  ultraHdSourceCanvas,
  smoothedSubjectCanvas,
  retouchCanvas,
  suitMaskCanvas,
  attireSprite,
  attireOption,
  standard,
  paper,
  landmarks,
  transform,
  bgRemove,
  bgColor,
  clothes,
  printSettings,
  segStage,
  isAnalyzing,
  suitHandlesVisible,
  canUndoTouchUp,
  onChangeSuitHandlesVisible,
  onUpdateTransform,
  onUpdateBgRemove,
  onUpdateBgColor,
  onUpdateClothes,
  onBrushStrokeStart,
  onBrushStrokeEnd,
  onUndoTouchUp,
  onResetBrush,
  isExporting = false,
  onDownloadSingle,
  manualCropActive,
  onToggleManualCrop,
  onApplyManualCrop,
}) => {
  const previewContainerRef = useRef<HTMLDivElement>(null);
  const previewCanvasRef = useRef<HTMLCanvasElement>(null);
  const wipeCanvasRef = useRef<HTMLCanvasElement>(null);
  const sheetCanvasRef = useRef<HTMLCanvasElement>(null);
  const dragRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    origOffsetX: number;
    origOffsetY: number;
  }>({ active: false, startX: 0, startY: 0, origOffsetX: 0, origOffsetY: 0 });
  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const pinchRef = useRef<{
    active: boolean;
    startDist: number;
    startAngle: number;
    startMidX: number;
    startMidY: number;
    origScale: number;
    origRotation: number;
    origOffsetX: number;
    origOffsetY: number;
  } | null>(null);
  const handleDragRef = useRef<{
    mode: "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e" | "rotate";
    startX: number;
    startY: number;
    boxW: number;
    boxH: number;
    pivotClientX: number;
    pivotClientY: number;
    startTheta: number;
    origClothes: ClothesState;
  } | null>(null);
  const [activeTransformLabel, setActiveTransformLabel] = useState<string | null>(null);
  const isBrushingRef = useRef(false);
  const lastBrushPtRef = useRef<{ x: number; y: number } | null>(null);
  const [compareOriginal, setCompareOriginal] = useState(false);
  const [lightingOpen, setLightingOpen] = useState(false);
  const [touchUpOpen, setTouchUpOpen] = useState(false);
  const [hoverBrushPos, setHoverBrushPos] = useState<{ x: number; y: number } | null>(null);
  const prevCutoutReadyRef = useRef(false);
  const [revealActive, setRevealActive] = useState(false);
  const [revealAnimKey, setRevealAnimKey] = useState(0);

  // Interactive visual Manual Crop Box state (Step 1)
  const cropStageRef = useRef<HTMLDivElement>(null);
  const cropSourceCanvasRef = useRef<HTMLCanvasElement>(null);
  const [cropRect, setCropRect] = useState<ManualCropRect>({
    x: 0.1,
    y: 0.08,
    w: 0.8,
    h: 0.84,
  });
  const [ratioLocked, setRatioLocked] = useState(true);
  const cropDragRef = useRef<{
    mode: "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e";
    startX: number;
    startY: number;
    orig: ManualCropRect;
    stageW: number;
    stageH: number;
  } | null>(null);

  const beautifiedBaseCanvas = useMemo(() => {
    const baseImg = ultraHdSourceCanvas ?? sourceImg;
    if (!smoothedSubjectCanvas && !ultraHdSourceCanvas) return null;
    const c = document.createElement("canvas");
    c.width = smoothedSubjectCanvas?.width ?? baseImg.width;
    c.height = smoothedSubjectCanvas?.height ?? baseImg.height;
    const ctx = c.getContext("2d");
    if (!ctx) return null;
    ctx.drawImage(baseImg, 0, 0, c.width, c.height);
    if (smoothedSubjectCanvas) {
      ctx.drawImage(smoothedSubjectCanvas, 0, 0, c.width, c.height);
    }
    return c;
  }, [sourceImg, ultraHdSourceCanvas, smoothedSubjectCanvas]);

  // Preview viewport zoom & pan (1x..4x, independent of passport crop export transform)
  const viewportRef = useRef<HTMLDivElement>(null);
  const [previewZoom, setPreviewZoom] = useState(1);
  const [previewPan, setPreviewPan] = useState({ x: 0, y: 0 });
  const viewStateRef = useRef({ zoom: 1, panX: 0, panY: 0 });
  const viewportPointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());
  const viewportPinchRef = useRef<{
    active: boolean;
    startDist: number;
    startMidX: number;
    startMidY: number;
    startZoom: number;
    startPanX: number;
    startPanY: number;
  } | null>(null);
  const viewportPanDragRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    origPanX: number;
    origPanY: number;
  } | null>(null);

  const aspect = standard.widthMm / standard.heightMm;
  const previewH = 1000;
  const previewW = Math.round(previewH * aspect);

  // Hide suit adjustment box automatically when user clicks/taps outside the preview frame
  useEffect(() => {
    if (
      activeStep !== "clothes" ||
      clothes.attireId === "none" ||
      !suitHandlesVisible ||
      compareOriginal ||
      bgRemove.brushMode !== "none"
    ) {
      return;
    }

    const handleDocPointerDown = (e: PointerEvent) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (previewContainerRef.current?.contains(target)) return;
      if (target.closest("[data-suit-frame-keep]")) return;
      onChangeSuitHandlesVisible(false);
    };

    document.addEventListener("pointerdown", handleDocPointerDown);
    return () => document.removeEventListener("pointerdown", handleDocPointerDown);
  }, [
    activeStep,
    clothes.attireId,
    suitHandlesVisible,
    compareOriginal,
    bgRemove.brushMode,
    onChangeSuitHandlesVisible,
  ]);

  const attireBox = useMemo(() => {
    if (
      activeStep !== "clothes" ||
      clothes.attireId === "none" ||
      !attireSprite ||
      compareOriginal ||
      !suitHandlesVisible ||
      bgRemove.brushMode !== "none"
    ) {
      return null;
    }

    const layout = computeAttireLayout({
      attireSprite,
      attireOption,
      landmarks,
      transform,
      clothes,
      imgW: sourceImg.naturalWidth,
      imgH: sourceImg.naturalHeight,
      outputWidth: previewW,
      outputHeight: previewH,
    });

    const clampNum = (v: number, min: number, max: number) =>
      Math.max(min, Math.min(max, v));

    const imgW = sourceImg.naturalWidth;
    const imgH = sourceImg.naturalHeight;
    const coverScale = Math.max(previewW / imgW, previewH / imgH);
    const scale = coverScale * transform.zoom;
    const rad = (transform.rotationDeg * Math.PI) / 180;
    const drawCx = previewW * 0.5 + transform.offsetX * previewW;
    const drawCy = previewH * 0.5 + transform.offsetY * previewH;

    let chinOutY =
      (1 - standard.eyeLineFromBottomPct + standard.headHeightPct * 0.56) * previewH;
    if (landmarks?.faceDetected) {
      const cxSrc = (landmarks.faceCenterX / 1000) * imgW - imgW * 0.5;
      const cySrc = (landmarks.chinBottomY / 1000) * imgH - imgH * 0.5;
      const rotChinY = cxSrc * Math.sin(rad) + cySrc * Math.cos(rad);
      chinOutY = drawCy + rotChinY * scale;
    }

    const safeMinTop = clampNum(
      Math.max(previewH * 0.68, chinOutY + 8),
      previewH * 0.68,
      previewH * 0.82
    );

    const shoulderHalf = layout.targetWidth * attireOption.shoulderSpanRatio * 0.44;
    const visLeft = clampNum(
      layout.pivotX - shoulderHalf,
      previewW * 0.08,
      previewW * 0.36
    );
    const visRight = clampNum(
      layout.pivotX + shoulderHalf,
      previewW * 0.64,
      previewW * 0.92
    );
    const visTop = clampNum(
      layout.finalY + layout.targetHeight * attireOption.collarTopRatio,
      safeMinTop,
      previewH * 0.83
    );
    const visBottom = clampNum(
      layout.finalY + layout.targetHeight * 0.86,
      visTop + 36,
      previewH * 0.89
    );

    const visW = Math.max(24, visRight - visLeft);
    const visH = Math.max(24, visBottom - visTop);

    return {
      leftPct: (visLeft / previewW) * 100,
      topPct: (visTop / previewH) * 100,
      widthPct: (visW / previewW) * 100,
      heightPct: (visH / previewH) * 100,
      pivotInBoxXPct: ((layout.pivotX - visLeft) / visW) * 100,
      pivotInBoxYPct: ((layout.pivotY - visTop) / visH) * 100,
      pivotPreviewXPct: layout.pivotX / previewW,
      pivotPreviewYPct: layout.pivotY / previewH,
    };
  }, [
    activeStep,
    clothes,
    attireSprite,
    compareOriginal,
    suitHandlesVisible,
    bgRemove.brushMode,
    attireOption,
    landmarks,
    transform,
    standard.eyeLineFromBottomPct,
    standard.headHeightPct,
    sourceImg.naturalWidth,
    sourceImg.naturalHeight,
    previewW,
    previewH,
  ]);

  const isScanningCutout =
    activeStep !== "crop" &&
    activeStep !== "print" &&
    bgRemove.enabled &&
    !compareOriginal &&
    ((segStage !== "combined-ready" && segStage !== "error") ||
      (segStage !== "error" && !matteCanvas));

  const isCutoutReadyOnBgStep =
    activeStep === "bg-remove" &&
    bgRemove.enabled &&
    !compareOriginal &&
    !isScanningCutout &&
    segStage === "combined-ready" &&
    Boolean(matteCanvas);

  useEffect(() => {
    const wasReady = prevCutoutReadyRef.current;
    prevCutoutReadyRef.current = isCutoutReadyOnBgStep;

    if (!isCutoutReadyOnBgStep) {
      setRevealActive(false);
      return;
    }

    if (!wasReady) {
      setRevealAnimKey((k) => k + 1);
      setRevealActive(true);
      const timer = window.setTimeout(() => setRevealActive(false), 400);
      return () => window.clearTimeout(timer);
    }
  }, [isCutoutReadyOnBgStep]);

  useEffect(() => {
    if (!revealActive || !wipeCanvasRef.current) return;
    renderPassportComposite({
      targetCanvas: wipeCanvasRef.current,
      sourceImg,
      matteCanvas: null,
      decontaminatedCanvas: null,
      brushMaskCanvas: null,
      ultraHdSourceCanvas,
      smoothedSubjectCanvas,
      retouchCanvas,
      suitMaskCanvas: null,
      attireSprite,
      attireOption,
      standard,
      landmarks,
      transform,
      bgRemove: { ...bgRemove, enabled: false },
      bgColor,
      clothes,
      outputWidth: previewW,
      outputHeight: previewH,
      transparentBg: false,
    });
    // Snapshot once per wipe animation trigger
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [revealActive, revealAnimKey]);

  // Render live single photo OR live print sheet
  useEffect(() => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;

    const showTransparentChecker =
      activeStep === "bg-remove" &&
      bgRemove.enabled &&
      !compareOriginal &&
      !isScanningCutout;

    const effectiveBgRemove: BgRemoveState =
      compareOriginal || isScanningCutout
        ? { ...bgRemove, enabled: false }
        : bgRemove;
    const effectiveClothes: ClothesState = compareOriginal
      ? { ...clothes, attireId: "none" }
      : clothes;

    renderPassportComposite({
      targetCanvas: canvas,
      sourceImg,
      matteCanvas,
      decontaminatedCanvas,
      brushMaskCanvas,
      ultraHdSourceCanvas: compareOriginal ? null : ultraHdSourceCanvas,
      smoothedSubjectCanvas: compareOriginal ? null : smoothedSubjectCanvas,
      retouchCanvas: compareOriginal ? null : retouchCanvas,
      suitMaskCanvas: compareOriginal ? null : suitMaskCanvas,
      attireSprite,
      attireOption,
      standard,
      landmarks,
      transform,
      bgRemove: effectiveBgRemove,
      bgColor: compareOriginal
        ? {
            color: "#FFFFFF",
            brightness: 0,
            contrast: 0,
            warmth: 0,
            faceSmooth: 0,
            faceGlow: 0,
            ultraHd: 0,
          }
        : bgColor,
      clothes: effectiveClothes,
      outputWidth: previewW,
      outputHeight: previewH,
      transparentBg: showTransparentChecker,
    });

    if (
      activeStep === "print" &&
      printSettings.previewMode === "sheet" &&
      sheetCanvasRef.current
    ) {
      // Render at crisp preview DPI (150 DPI keeps sheet canvas light and instant)
      renderPrintSheet(
        sheetCanvasRef.current,
        canvas,
        standard,
        paper,
        printSettings,
        150
      );
    }
  }, [
    activeStep,
    sourceImg,
    matteCanvas,
    decontaminatedCanvas,
    brushMaskCanvas,
    ultraHdSourceCanvas,
    smoothedSubjectCanvas,
    retouchCanvas,
    suitMaskCanvas,
    attireSprite,
    attireOption,
    standard,
    paper,
    landmarks,
    transform,
    bgRemove,
    bgColor,
    clothes,
    printSettings,
    compareOriginal,
    isScanningCutout,
    previewW,
    previewH,
  ]);

  const clampViewportPan = (zoomVal: number, rawX: number, rawY: number) => {
    const vp = viewportRef.current;
    if (!vp || zoomVal <= 1) return { x: 0, y: 0 };
    const rect = vp.getBoundingClientRect();
    const maxX = ((zoomVal - 1) * rect.width) * 0.5;
    const maxY = ((zoomVal - 1) * rect.height) * 0.5;
    return {
      x: Math.max(-maxX, Math.min(maxX, rawX)),
      y: Math.max(-maxY, Math.min(maxY, rawY)),
    };
  };

  const setViewportZoomAndPan = (
    nextZoomRaw: number,
    focalClientX?: number,
    focalClientY?: number,
    explicitPan?: { x: number; y: number }
  ) => {
    const nextZoom = Number(Math.max(1, Math.min(4, nextZoomRaw)).toFixed(3));
    if (nextZoom <= 1.005) {
      viewStateRef.current = { zoom: 1, panX: 0, panY: 0 };
      setPreviewZoom(1);
      setPreviewPan({ x: 0, y: 0 });
      return;
    }

    let nextX = explicitPan?.x ?? viewStateRef.current.panX;
    let nextY = explicitPan?.y ?? viewStateRef.current.panY;

    if (
      !explicitPan &&
      typeof focalClientX === "number" &&
      typeof focalClientY === "number" &&
      viewportRef.current
    ) {
      const rect = viewportRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const fx = focalClientX - cx;
      const fy = focalClientY - cy;
      const prevZ = Math.max(1, viewStateRef.current.zoom);
      nextX = fx - ((fx - viewStateRef.current.panX) / prevZ) * nextZoom;
      nextY = fy - ((fy - viewStateRef.current.panY) / prevZ) * nextZoom;
    }

    const clamped = clampViewportPan(nextZoom, nextX, nextY);
    viewStateRef.current = { zoom: nextZoom, panX: clamped.x, panY: clamped.y };
    setPreviewZoom(nextZoom);
    setPreviewPan(clamped);
  };

  // Reset preview viewport zoom when a new photo loads, switching to print sheet, or entering manual crop
  useEffect(() => {
    viewStateRef.current = { zoom: 1, panX: 0, panY: 0 };
    setPreviewZoom(1);
    setPreviewPan({ x: 0, y: 0 });
  }, [sourceImg, activeStep === "print" && printSettings.previewMode === "sheet", manualCropActive]);

  useEffect(() => {
    setTouchUpOpen(false);
  }, [sourceImg]);

  // Initialize visual manual crop box from current crop transform whenever opened
  useEffect(() => {
    if (!manualCropActive || activeStep !== "crop") return;
    setRatioLocked(true);
    setCropRect(
      transformToCropRect(
        sourceImg.naturalWidth,
        sourceImg.naturalHeight,
        standard,
        transform
      )
    );
    // Initialize cleanly once when opening manual crop or changing standard while open
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [manualCropActive, activeStep, standard.widthMm, standard.heightMm, sourceImg]);

  // Paint decoded in-memory sourceImg directly onto manual crop canvas so it never relies on blob URL reloads
  useEffect(() => {
    if (!manualCropActive || activeStep !== "crop") return;
    const canvas = cropSourceCanvasRef.current;
    if (!canvas) return;
    const maxEdge = 1440;
    const scale = Math.min(
      1,
      maxEdge / Math.max(sourceImg.naturalWidth, sourceImg.naturalHeight)
    );
    const w = Math.max(1, Math.round(sourceImg.naturalWidth * scale));
    const h = Math.max(1, Math.round(sourceImg.naturalHeight * scale));
    if (canvas.width !== w) canvas.width = w;
    if (canvas.height !== h) canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.clearRect(0, 0, w, h);
    ctx.drawImage(sourceImg, 0, 0, w, h);
  }, [manualCropActive, activeStep, sourceImg]);

  // Non-passive mouse-wheel & desktop trackpad pinch zoom directly over the preview viewport
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      const speed = e.ctrlKey ? 0.012 : 0.0028;
      const factor = Math.exp(-e.deltaY * speed);
      const nextZoom = viewStateRef.current.zoom * factor;
      setViewportZoomAndPan(nextZoom, e.clientX, e.clientY);
    };

    el.addEventListener("wheel", handleWheel, { passive: false });
    return () => el.removeEventListener("wheel", handleWheel);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paintBrushAtClientPoint = (clientX: number, clientY: number, isStart: boolean) => {
    if (!previewCanvasRef.current) return;
    const mode = bgRemove.brushMode;
    if (mode === "none") return;

    const rect = previewCanvasRef.current.getBoundingClientRect();
    const outX = ((clientX - rect.left) / rect.width) * previewW;
    const outY = ((clientY - rect.top) / rect.height) * previewH;

    // Map output pixel coordinate back to source image coordinate -> working canvas coordinates
    const imgW = sourceImg.naturalWidth;
    const imgH = sourceImg.naturalHeight;
    const coverScale = Math.max(previewW / imgW, previewH / imgH);
    const scale = coverScale * transform.zoom;
    const drawCx = previewW * 0.5 + transform.offsetX * previewW;
    const drawCy = previewH * 0.5 + transform.offsetY * previewH;
    const rad = (-transform.rotationDeg * Math.PI) / 180;

    const dx = outX - drawCx;
    const dy = outY - drawCy;
    const unrotX = dx * Math.cos(rad) - dy * Math.sin(rad);
    const unrotY = dx * Math.sin(rad) + dy * Math.cos(rad);
    const srcX = unrotX / scale + imgW * 0.5;
    const srcY = unrotY / scale + imgH * 0.5;

    if (mode === "acne" || mode === "blackspot" || mode === "smooth") {
      if (!retouchCanvas) return;
      const rx = (srcX / imgW) * retouchCanvas.width;
      const ry = (srcY / imgH) * retouchCanvas.height;
      // Exact visual match: brushSize is display CSS diameter in preview px -> convert CSS radius cleanly
      const radius =
        (((bgRemove.brushSize * 0.5) / rect.width) * previewW) /
        scale *
        (retouchCanvas.width / imgW);
      const baseSrc = beautifiedBaseCanvas ?? sourceImg;

      if (isStart || !lastBrushPtRef.current) {
        applySkinRetouchStamp({
          tool: mode,
          baseSource: baseSrc,
          retouchCanvas,
          cx: rx,
          cy: ry,
          radius,
        });
      } else {
        // Interpolate continuous skin dabs for smoothing/spot sweeps
        const dist = Math.hypot(rx - lastBrushPtRef.current.x, ry - lastBrushPtRef.current.y);
        const stepSize = Math.max(2, radius * 0.45);
        if (dist >= stepSize) {
          applySkinRetouchStamp({
            tool: mode,
            baseSource: baseSrc,
            retouchCanvas,
            cx: rx,
            cy: ry,
            radius,
          });
        } else {
          return;
        }
      }
      lastBrushPtRef.current = { x: rx, y: ry };
      onBrushStrokeEnd();
      return;
    }

    if (mode === "cut-suit" || mode === "restore-suit") {
      if (!attireSprite || !suitMaskCanvas || clothes.attireId === "none") return;
      const layout = computeAttireLayout({
        attireSprite,
        attireOption,
        landmarks,
        transform,
        clothes,
        imgW,
        imgH,
        outputWidth: previewW,
        outputHeight: previewH,
      });

      const pivotX = layout.finalX + layout.targetWidth * 0.5;
      const pivotY = layout.finalY + layout.targetHeight * attireOption.collarTopRatio;
      const suitRot = ((clothes.rotationDeg ?? 0) * Math.PI) / 180;
      const sdx = outX - pivotX;
      const sdy = outY - pivotY;
      const sUnrotX = sdx * Math.cos(-suitRot) - sdy * Math.sin(-suitRot);
      const sUnrotY = sdx * Math.sin(-suitRot) + sdy * Math.cos(-suitRot);
      const localX = sUnrotX + layout.targetWidth * 0.5;
      const localY = sUnrotY + layout.targetHeight * attireOption.collarTopRatio;

      const sx = (localX / layout.targetWidth) * suitMaskCanvas.width;
      const sy = (localY / layout.targetHeight) * suitMaskCanvas.height;

      const rOut = ((bgRemove.brushSize * 0.5) / rect.width) * previewW;
      const rx = (rOut / layout.targetWidth) * suitMaskCanvas.width;
      const ry = (rOut / layout.targetHeight) * suitMaskCanvas.height;
      const rSuit = Math.max(2.5, (rx + ry) * 0.5);

      const sCtx = suitMaskCanvas.getContext("2d");
      if (!sCtx) return;

      const stampFeatheredDab = (px: number, py: number) => {
        sCtx.save();
        sCtx.globalCompositeOperation =
          mode === "cut-suit" ? "source-over" : "destination-out";
        const grad = sCtx.createRadialGradient(px, py, rSuit * 0.35, px, py, rSuit);
        grad.addColorStop(0, "rgba(0, 0, 0, 1)");
        grad.addColorStop(0.7, "rgba(0, 0, 0, 0.92)");
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        sCtx.fillStyle = grad;
        sCtx.beginPath();
        sCtx.arc(px, py, rSuit, 0, Math.PI * 2);
        sCtx.fill();
        sCtx.restore();
      };

      if (isStart || !lastBrushPtRef.current) {
        stampFeatheredDab(sx, sy);
      } else {
        const prevX = lastBrushPtRef.current.x;
        const prevY = lastBrushPtRef.current.y;
        const dist = Math.hypot(sx - prevX, sy - prevY);
        const step = Math.max(1.5, rSuit * 0.25);
        const steps = Math.max(1, Math.ceil(dist / step));
        for (let i = 1; i <= steps; i++) {
          const t = i / steps;
          stampFeatheredDab(prevX + (sx - prevX) * t, prevY + (sy - prevY) * t);
        }
      }

      lastBrushPtRef.current = { x: sx, y: sy };
      onBrushStrokeEnd();
      return;
    }

    if (!brushMaskCanvas) return;
    const bx = (srcX / imgW) * brushMaskCanvas.width;
    const by = (srcY / imgH) * brushMaskCanvas.height;
    const radius = (((bgRemove.brushSize * 0.5) / rect.width) * previewW) / scale * (brushMaskCanvas.width / imgW);

    const bCtx = brushMaskCanvas.getContext("2d")!;
    bCtx.save();
    bCtx.lineCap = "round";
    bCtx.lineJoin = "round";
    bCtx.lineWidth = Math.max(4, radius * 2);

    if (mode === "restore") {
      bCtx.strokeStyle = "rgba(255, 40, 40, 1)";
      bCtx.fillStyle = "rgba(255, 40, 40, 1)";
    } else {
      bCtx.strokeStyle = "rgba(40, 40, 255, 1)";
      bCtx.fillStyle = "rgba(40, 40, 255, 1)";
    }

    if (isStart || !lastBrushPtRef.current) {
      bCtx.beginPath();
      bCtx.arc(bx, by, Math.max(2, radius), 0, Math.PI * 2);
      bCtx.fill();
    } else {
      bCtx.beginPath();
      bCtx.moveTo(lastBrushPtRef.current.x, lastBrushPtRef.current.y);
      bCtx.lineTo(bx, by);
      bCtx.stroke();
    }
    bCtx.restore();

    lastBrushPtRef.current = { x: bx, y: by };
    onBrushStrokeEnd();
  };

  const canBrushOnCanvas =
    activeStep !== "print" &&
    bgRemove.brushMode !== "none" &&
    !compareOriginal;

  const isViewportZoomed = previewZoom > 1.01;

  const handleViewportPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button")) return;

    viewportPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

    // Two-finger pinch-to-zoom & two-finger pan on smartphones/tablets
    if (viewportPointersRef.current.size === 2) {
      const suitPinchActive =
        activeStep === "clothes" &&
        clothes.attireId !== "none" &&
        !canBrushOnCanvas &&
        viewStateRef.current.zoom <= 1.01;
      if (suitPinchActive) return;

      isBrushingRef.current = false;
      dragRef.current.active = false;
      viewportPanDragRef.current = null;

      const pts = Array.from(viewportPointersRef.current.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      viewportPinchRef.current = {
        active: true,
        startDist: Math.max(12, Math.hypot(dx, dy)),
        startMidX: (pts[0].x + pts[1].x) * 0.5,
        startMidY: (pts[0].y + pts[1].y) * 0.5,
        startZoom: viewStateRef.current.zoom,
        startPanX: viewStateRef.current.panX,
        startPanY: viewStateRef.current.panY,
      };
      return;
    }

    // One-finger/mouse pan while zoomed in (outside brush mode and suit handles)
    const allowSinglePan =
      viewStateRef.current.zoom > 1.01 &&
      !canBrushOnCanvas &&
      (activeStep !== "clothes" || clothes.attireId === "none" || !suitHandlesVisible);

    if (allowSinglePan && viewportPointersRef.current.size === 1) {
      e.currentTarget.setPointerCapture(e.pointerId);
      viewportPanDragRef.current = {
        active: true,
        pointerId: e.pointerId,
        startX: e.clientX,
        startY: e.clientY,
        origPanX: viewStateRef.current.panX,
        origPanY: viewStateRef.current.panY,
      };
    }
  };

  const handleViewportPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (viewportPointersRef.current.has(e.pointerId)) {
      viewportPointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (
      viewportPinchRef.current?.active &&
      viewportPointersRef.current.size === 2 &&
      viewportRef.current
    ) {
      const pts = Array.from(viewportPointersRef.current.values());
      const dx = pts[1].x - pts[0].x;
      const dy = pts[1].y - pts[0].y;
      const dist = Math.max(12, Math.hypot(dx, dy));
      const midX = (pts[0].x + pts[1].x) * 0.5;
      const midY = (pts[0].y + pts[1].y) * 0.5;

      const pinch = viewportPinchRef.current;
      const nextZoom = Math.max(1, Math.min(4, pinch.startZoom * (dist / pinch.startDist)));
      const rect = viewportRef.current.getBoundingClientRect();
      const cx = rect.left + rect.width * 0.5;
      const cy = rect.top + rect.height * 0.5;
      const fx = pinch.startMidX - cx;
      const fy = pinch.startMidY - cy;
      const zoomPanX = fx - ((fx - pinch.startPanX) / pinch.startZoom) * nextZoom;
      const zoomPanY = fy - ((fy - pinch.startPanY) / pinch.startZoom) * nextZoom;
      const panX = zoomPanX + (midX - pinch.startMidX);
      const panY = zoomPanY + (midY - pinch.startMidY);
      setViewportZoomAndPan(nextZoom, undefined, undefined, { x: panX, y: panY });
      return;
    }

    if (
      viewportPanDragRef.current?.active &&
      viewportPanDragRef.current.pointerId === e.pointerId
    ) {
      const pan = viewportPanDragRef.current;
      setViewportZoomAndPan(viewStateRef.current.zoom, undefined, undefined, {
        x: pan.origPanX + (e.clientX - pan.startX),
        y: pan.origPanY + (e.clientY - pan.startY),
      });
    }
  };

  const handleViewportPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    viewportPointersRef.current.delete(e.pointerId);
    if (viewportPointersRef.current.size < 2) {
      viewportPinchRef.current = null;
    }
    if (viewportPanDragRef.current?.pointerId === e.pointerId) {
      viewportPanDragRef.current = null;
    }
  };

  const handleViewportDoubleClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement | null;
    if (target?.closest("button") || canBrushOnCanvas) return;
    if (viewStateRef.current.zoom > 1.05) {
      setViewportZoomAndPan(1);
    } else {
      setViewportZoomAndPan(2.2, e.clientX, e.clientY);
    }
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewportPointersRef.current.size >= 2) return;

    if (canBrushOnCanvas) {
      isBrushingRef.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      onBrushStrokeStart();
      paintBrushAtClientPoint(e.clientX, e.clientY, true);
      return;
    }

    if (viewStateRef.current.zoom > 1.01 && activeStep !== "clothes") {
      return;
    }

    if (activeStep === "clothes" && clothes.attireId !== "none" && !compareOriginal) {
      if (viewStateRef.current.zoom > 1.01 && !suitHandlesVisible) {
        return;
      }
      if (!suitHandlesVisible) {
        onChangeSuitHandlesVisible(true);
      }
      e.currentTarget.setPointerCapture(e.pointerId);
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (activePointersRef.current.size === 2) {
        const pts = Array.from(activePointersRef.current.values());
        const dx = pts[1].x - pts[0].x;
        const dy = pts[1].y - pts[0].y;
        dragRef.current.active = false;
        pinchRef.current = {
          active: true,
          startDist: Math.max(12, Math.hypot(dx, dy)),
          startAngle: Math.atan2(dy, dx),
          startMidX: (pts[0].x + pts[1].x) * 0.5,
          startMidY: (pts[0].y + pts[1].y) * 0.5,
          origScale: clothes.scale,
          origRotation: clothes.rotationDeg,
          origOffsetX: clothes.offsetX,
          origOffsetY: clothes.offsetY,
        };
        return;
      }

      if (activePointersRef.current.size === 1) {
        pinchRef.current = null;
        dragRef.current = {
          active: true,
          startX: e.clientX,
          startY: e.clientY,
          origOffsetX: clothes.offsetX,
          origOffsetY: clothes.offsetY,
        };
      }
      return;
    }

    if (activeStep === "crop") {
      e.currentTarget.setPointerCapture(e.pointerId);
      dragRef.current = {
        active: true,
        startX: e.clientX,
        startY: e.clientY,
        origOffsetX: transform.offsetX,
        origOffsetY: transform.offsetY,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (viewportPinchRef.current?.active || viewportPanDragRef.current?.active) {
      return;
    }
    if (canBrushOnCanvas && previewContainerRef.current) {
      const rect = previewContainerRef.current.getBoundingClientRect();
      const z = Math.max(1, viewStateRef.current.zoom);
      setHoverBrushPos({
        x: (e.clientX - rect.left) / z,
        y: (e.clientY - rect.top) / z,
      });
    } else if (hoverBrushPos) {
      setHoverBrushPos(null);
    }

    if (isBrushingRef.current && canBrushOnCanvas) {
      paintBrushAtClientPoint(e.clientX, e.clientY, false);
      return;
    }

    if (
      activeStep === "clothes" &&
      clothes.attireId !== "none" &&
      activePointersRef.current.has(e.pointerId)
    ) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });

      if (pinchRef.current?.active && activePointersRef.current.size === 2 && previewCanvasRef.current) {
        const rect = previewCanvasRef.current.getBoundingClientRect();
        const pts = Array.from(activePointersRef.current.values());
        const dx = pts[1].x - pts[0].x;
        const dy = pts[1].y - pts[0].y;
        const dist = Math.max(12, Math.hypot(dx, dy));
        const angle = Math.atan2(dy, dx);
        const midX = (pts[0].x + pts[1].x) * 0.5;
        const midY = (pts[0].y + pts[1].y) * 0.5;

        const dAngle = Math.atan2(
          Math.sin(angle - pinchRef.current.startAngle),
          Math.cos(angle - pinchRef.current.startAngle)
        );
        const nextScale = Number(
          Math.max(0.55, Math.min(1.65, pinchRef.current.origScale * (dist / pinchRef.current.startDist))).toFixed(2)
        );
        const nextRot = Number(
          Math.max(-12, Math.min(12, pinchRef.current.origRotation + (dAngle * 180) / Math.PI)).toFixed(1)
        );
        const nextOffX = Number(
          Math.max(
            -0.25,
            Math.min(0.25, pinchRef.current.origOffsetX + (midX - pinchRef.current.startMidX) / rect.width)
          ).toFixed(3)
        );
        const nextOffY = Number(
          Math.max(
            -0.22,
            Math.min(0.22, pinchRef.current.origOffsetY + (midY - pinchRef.current.startMidY) / rect.height)
          ).toFixed(3)
        );

        setActiveTransformLabel(`${Math.round(nextScale * 100)}% · ${nextRot > 0 ? "+" : ""}${nextRot}°`);
        onUpdateClothes({
          scale: nextScale,
          rotationDeg: nextRot,
          offsetX: nextOffX,
          offsetY: nextOffY,
        });
        return;
      }
    }

    if (!dragRef.current.active || !previewCanvasRef.current) return;
    const rect = previewCanvasRef.current.getBoundingClientRect();
    const dxNorm = (e.clientX - dragRef.current.startX) / rect.width;
    const dyNorm = (e.clientY - dragRef.current.startY) / rect.height;

    if (activeStep === "crop") {
      const maxOff = Math.max(0.65, transform.zoom * 0.65);
      onUpdateTransform({
        offsetX: Math.max(-maxOff, Math.min(maxOff, dragRef.current.origOffsetX + dxNorm)),
        offsetY: Math.max(-maxOff, Math.min(maxOff, dragRef.current.origOffsetY + dyNorm)),
      });
    } else if (activeStep === "clothes" && clothes.attireId !== "none") {
      const nextOffX = Number(Math.max(-0.25, Math.min(0.25, dragRef.current.origOffsetX + dxNorm)).toFixed(3));
      const nextOffY = Number(Math.max(-0.22, Math.min(0.22, dragRef.current.origOffsetY + dyNorm)).toFixed(3));
      setActiveTransformLabel(`Pos ${Math.round(nextOffX * 100)}%, ${Math.round(nextOffY * 100)}%`);
      onUpdateClothes({
        offsetX: nextOffX,
        offsetY: nextOffY,
      });
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    isBrushingRef.current = false;
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      pinchRef.current = null;
    }
    if (activePointersRef.current.size === 0) {
      dragRef.current.active = false;
      setActiveTransformLabel(null);
    }
    lastBrushPtRef.current = null;
  };

  const handleTransformHandleDown = (
    mode: "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e" | "rotate",
    e: React.PointerEvent<HTMLButtonElement>
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (!previewContainerRef.current || !attireBox) return;
    e.currentTarget.setPointerCapture(e.pointerId);

    const rect = previewContainerRef.current.getBoundingClientRect();
    const boxW = (attireBox.widthPct / 100) * rect.width;
    const boxH = (attireBox.heightPct / 100) * rect.height;
    const pivotClientX = rect.left + attireBox.pivotPreviewXPct * rect.width;
    const pivotClientY = rect.top + attireBox.pivotPreviewYPct * rect.height;

    handleDragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      boxW: Math.max(40, boxW),
      boxH: Math.max(40, boxH),
      pivotClientX,
      pivotClientY,
      startTheta: Math.atan2(e.clientY - pivotClientY, e.clientX - pivotClientX),
      origClothes: { ...clothes },
    };
  };

  const handleTransformHandleMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    const drag = handleDragRef.current;
    if (!drag) return;
    e.stopPropagation();

    const { mode, origClothes, boxW, boxH, pivotClientX, pivotClientY, startTheta } = drag;

    if (mode === "rotate") {
      const curTheta = Math.atan2(e.clientY - pivotClientY, e.clientX - pivotClientX);
      const deltaRad = Math.atan2(
        Math.sin(curTheta - startTheta),
        Math.cos(curTheta - startTheta)
      );
      const nextRot = Number(
        Math.max(-12, Math.min(12, origClothes.rotationDeg + (deltaRad * 180) / Math.PI)).toFixed(1)
      );
      setActiveTransformLabel(`Tilt ${nextRot > 0 ? "+" : ""}${nextRot}°`);
      onUpdateClothes({ rotationDeg: nextRot });
      return;
    }

    const dx = e.clientX - drag.startX;
    const dy = e.clientY - drag.startY;
    const rad = (-origClothes.rotationDeg * Math.PI) / 180;
    const localDx = dx * Math.cos(rad) - dy * Math.sin(rad);
    const localDy = dx * Math.sin(rad) + dy * Math.cos(rad);

    if (mode === "e" || mode === "w") {
      const sign = mode === "e" ? 1 : -1;
      const nextWidth = Number(
        Math.max(
          0.7,
          Math.min(1.4, origClothes.widthScale * (1 + (sign * localDx * 1.65) / boxW))
        ).toFixed(2)
      );
      setActiveTransformLabel(`Width ${Math.round(nextWidth * 100)}%`);
      onUpdateClothes({ widthScale: nextWidth });
      return;
    }

    if (mode === "n" || mode === "s") {
      const sign = mode === "s" ? 1 : -1;
      const nextHeight = Number(
        Math.max(
          0.75,
          Math.min(1.35, origClothes.heightScale * (1 + (sign * localDy * 1.65) / boxH))
        ).toFixed(2)
      );
      setActiveTransformLabel(`Height ${Math.round(nextHeight * 100)}%`);
      onUpdateClothes({ heightScale: nextHeight });
      return;
    }

    // 4 Corner handles -> smooth proportional overall resize from any corner
    const sx = mode === "ne" || mode === "se" ? 1 : -1;
    const sy = mode === "sw" || mode === "se" ? 1 : -1;
    const diagDelta = ((sx * localDx) / boxW + (sy * localDy) / boxH) * 0.9;
    const nextScale = Number(
      Math.max(0.55, Math.min(1.65, origClothes.scale * (1 + diagDelta))).toFixed(2)
    );
    setActiveTransformLabel(`Size ${Math.round(nextScale * 100)}%`);
    onUpdateClothes({ scale: nextScale });
  };

  const handleTransformHandleUp = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    handleDragRef.current = null;
    setActiveTransformLabel(null);
  };

  const showPrintSheet = activeStep === "print" && printSettings.previewMode === "sheet";
  const isManualCropMode = activeStep === "crop" && manualCropActive && !showPrintSheet;
  const showChecker =
    activeStep === "bg-remove" &&
    bgRemove.enabled &&
    !compareOriginal &&
    !isScanningCutout;

  const imgRatio = sourceImg.naturalWidth / Math.max(1, sourceImg.naturalHeight);
  const stdAspect = standard.widthMm / Math.max(1, standard.heightMm);
  const normAspectRatio = stdAspect / imgRatio;

  const clampNum = (v: number, min: number, max: number) =>
    Math.max(min, Math.min(max, v));

  const startCropDrag = (
    mode: "move" | "nw" | "ne" | "sw" | "se" | "n" | "s" | "w" | "e",
    e: React.PointerEvent<HTMLElement>
  ) => {
    e.stopPropagation();
    e.preventDefault();
    if (!cropStageRef.current) return;
    const stageRect = cropStageRef.current.getBoundingClientRect();
    e.currentTarget.setPointerCapture(e.pointerId);
    cropDragRef.current = {
      mode,
      startX: e.clientX,
      startY: e.clientY,
      orig: { ...cropRect },
      stageW: Math.max(40, stageRect.width),
      stageH: Math.max(40, stageRect.height),
    };
  };

  const moveCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    const drag = cropDragRef.current;
    if (!drag) return;
    e.stopPropagation();

    const { mode, startX, startY, orig, stageW, stageH } = drag;
    const dx = (e.clientX - startX) / stageW;
    const dy = (e.clientY - startY) / stageH;
    const minW = 0.12;
    const minH = 0.12;

    if (mode === "move") {
      setCropRect({
        ...orig,
        x: clampNum(orig.x + dx, 0, 1 - orig.w),
        y: clampNum(orig.y + dy, 0, 1 - orig.h),
      });
      return;
    }

    if (mode === "nw" || mode === "ne" || mode === "sw" || mode === "se") {
      const sx = mode === "ne" || mode === "se" ? 1 : -1;
      const sy = mode === "sw" || mode === "se" ? 1 : -1;
      const ax = sx > 0 ? orig.x : orig.x + orig.w;
      const ay = sy > 0 ? orig.y : orig.y + orig.h;

      if (!ratioLocked) {
        let nx = orig.x;
        let nw = orig.w;
        let ny = orig.y;
        let nh = orig.h;
        if (sx > 0) {
          nw = clampNum(orig.w + dx, minW, 1 - ax);
          nx = ax;
        } else {
          nx = clampNum(orig.x + dx, 0, ax - minW);
          nw = ax - nx;
        }
        if (sy > 0) {
          nh = clampNum(orig.h + dy, minH, 1 - ay);
          ny = ay;
        } else {
          ny = clampNum(orig.y + dy, 0, ay - minH);
          nh = ay - ny;
        }
        setCropRect({ x: nx, y: ny, w: nw, h: nh });
        return;
      }

      const maxW = sx > 0 ? 1 - ax : ax;
      const maxH = sy > 0 ? 1 - ay : ay;
      const boundMaxW = Math.min(maxW, maxH * normAspectRatio);
      const boundMinW = Math.min(boundMaxW, Math.max(minW, minH * normAspectRatio));
      const wFromX = orig.w + sx * dx;
      const wFromY = (orig.h + sy * dy) * normAspectRatio;
      const desiredW = Math.abs(dx) >= Math.abs(dy) ? wFromX : wFromY;
      const nw = clampNum(desiredW, boundMinW, boundMaxW);
      const nh = nw / normAspectRatio;
      const nx = sx > 0 ? ax : ax - nw;
      const ny = sy > 0 ? ay : ay - nh;
      setCropRect({ x: nx, y: ny, w: nw, h: nh });
      return;
    }

    if (!ratioLocked) {
      if (mode === "w") {
        const ax = orig.x + orig.w;
        const nx = clampNum(orig.x + dx, 0, ax - minW);
        setCropRect({ ...orig, x: nx, w: ax - nx });
      } else if (mode === "e") {
        const nw = clampNum(orig.w + dx, minW, 1 - orig.x);
        setCropRect({ ...orig, w: nw });
      } else if (mode === "n") {
        const ay = orig.y + orig.h;
        const ny = clampNum(orig.y + dy, 0, ay - minH);
        setCropRect({ ...orig, y: ny, h: ay - ny });
      } else if (mode === "s") {
        const nh = clampNum(orig.h + dy, minH, 1 - orig.y);
        setCropRect({ ...orig, h: nh });
      }
      return;
    }

    // Locked-aspect edge drag scales around opposite edge while centering perpendicular axis
    if (mode === "w" || mode === "e") {
      const sx = mode === "e" ? 1 : -1;
      const ax = sx > 0 ? orig.x : orig.x + orig.w;
      const maxW = Math.min(sx > 0 ? 1 - ax : ax, normAspectRatio);
      const boundMinW = Math.min(maxW, Math.max(minW, minH * normAspectRatio));
      const nw = clampNum(orig.w + sx * dx, boundMinW, maxW);
      const nh = nw / normAspectRatio;
      const nx = sx > 0 ? ax : ax - nw;
      const midY = orig.y + orig.h * 0.5;
      const ny = clampNum(midY - nh * 0.5, 0, 1 - nh);
      setCropRect({ x: nx, y: ny, w: nw, h: nh });
    } else {
      const sy = mode === "s" ? 1 : -1;
      const ay = sy > 0 ? orig.y : orig.y + orig.h;
      const maxH = Math.min(sy > 0 ? 1 - ay : ay, 1 / normAspectRatio);
      const boundMinH = Math.min(maxH, Math.max(minH, minW / normAspectRatio));
      const nh = clampNum(orig.h + sy * dy, boundMinH, maxH);
      const nw = nh * normAspectRatio;
      const ny = sy > 0 ? ay : ay - nh;
      const midX = orig.x + orig.w * 0.5;
      const nx = clampNum(midX - nw * 0.5, 0, 1 - nw);
      setCropRect({ x: nx, y: ny, w: nw, h: nh });
    }
  };

  const endCropDrag = (e: React.PointerEvent<HTMLElement>) => {
    e.stopPropagation();
    cropDragRef.current = null;
  };

  const handleToggleRatioLock = () => {
    const nextLocked = !ratioLocked;
    setRatioLocked(nextLocked);
    if (nextLocked) {
      const cx = cropRect.x + cropRect.w * 0.5;
      const cy = cropRect.y + cropRect.h * 0.5;
      let nw = cropRect.w;
      let nh = nw / normAspectRatio;
      if (nh > 1) {
        nh = 1;
        nw = nh * normAspectRatio;
      }
      if (nw > 1) {
        nw = 1;
        nh = nw / normAspectRatio;
      }
      setCropRect({
        x: clampNum(cx - nw * 0.5, 0, 1 - nw),
        y: clampNum(cy - nh * 0.5, 0, 1 - nh),
        w: nw,
        h: nh,
      });
    }
  };

  const handleCommitManualCrop = () => {
    const freeAspect = ratioLocked
      ? undefined
      : (cropRect.w * sourceImg.naturalWidth) /
        Math.max(1, cropRect.h * sourceImg.naturalHeight);
    onApplyManualCrop(cropRect, freeAspect);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-2 sm:p-3 flex flex-col items-center">
      {/* Top Preview Metadata & Quick Compare */}
      <div className="w-full flex flex-wrap items-center justify-between gap-1.5 pb-1.5 mb-1.5 border-b border-slate-100 text-[11px] text-slate-600">
        <div className="flex items-center gap-1 min-w-0">
          <span className="font-semibold text-slate-900 truncate">
            {standard.country}
          </span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums whitespace-nowrap">
            {standard.widthMm}×{standard.heightMm}
          </span>
          {isAnalyzing && (
            <>
              <span aria-hidden="true">·</span>
              <span className="text-pix-700 font-medium">Aligning...</span>
            </>
          )}
        </div>

        <div className="flex items-center gap-1 flex-wrap justify-end">
          {!isManualCropMode && (
            <button
              type="button"
              data-suit-frame-keep="true"
              title={bgColor.ultraHd > 0 ? "Disable Ultra HD" : "Enhance Photo to Ultra HD"}
              aria-label="Ultra HD Photo Enhance"
              aria-pressed={bgColor.ultraHd > 0}
              onClick={() => {
                if (bgColor.ultraHd <= 0) {
                  onUpdateBgColor({ ultraHd: 75 });
                } else {
                  onUpdateBgColor({ ultraHd: 0 });
                }
              }}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium transition-colors ${
                bgColor.ultraHd > 0
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700"
              }`}
            >
              <svg
                viewBox="0 0 24 24"
                className="w-3.5 h-3.5 shrink-0"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect x="2" y="5" width="20" height="14" rx="3" />
                <path d="M6.5 9v6M10.5 9v6M6.5 12h4M13.5 9h1.8a2.2 2.2 0 0 1 2.2 2.2v1.6a2.2 2.2 0 0 1-2.2 2.2h-1.8V9Z" />
              </svg>
              <span>Ultra HD</span>
            </button>
          )}
          {activeStep === "crop" && !showPrintSheet && (
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={onToggleManualCrop}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium transition-colors ${
                manualCropActive
                  ? "bg-slate-900 text-white"
                  : "bg-pix-50 hover:bg-pix-100 text-pix-700"
              }`}
            >
              <Crop className="w-3 h-3" aria-hidden="true" />
              <span>{manualCropActive ? "Exit Crop" : "Manual Crop"}</span>
            </button>
          )}
          {activeStep !== "print" && !isManualCropMode && (
            <button
              type="button"
              data-suit-frame-keep="true"
              onClick={() => {
                const next = !(touchUpOpen || bgRemove.brushMode !== "none");
                setTouchUpOpen(next);
                if (!next && bgRemove.brushMode !== "none") {
                  onUpdateBgRemove({ brushMode: "none" });
                } else if (next && bgRemove.brushMode === "none") {
                  onUpdateBgRemove({
                    brushMode:
                      activeStep === "clothes" && clothes.attireId !== "none"
                        ? "cut-suit"
                        : "acne",
                  });
                }
              }}
              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium transition-colors ${
                touchUpOpen || bgRemove.brushMode !== "none"
                  ? "bg-slate-900 text-white"
                  : "bg-slate-100 hover:bg-slate-200 text-slate-700"
              }`}
            >
              <Sparkles className="w-3 h-3" aria-hidden="true" />
              <span>Touch-Up</span>
            </button>
          )}
          {activeStep === "clothes" &&
            clothes.attireId !== "none" &&
            !compareOriginal &&
            bgRemove.brushMode === "none" && (
              <button
                type="button"
                data-suit-frame-keep="true"
                onClick={() => onChangeSuitHandlesVisible(!suitHandlesVisible)}
                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium transition-colors ${
                  suitHandlesVisible
                    ? "bg-pix-50 text-pix-700 hover:bg-pix-100"
                    : "bg-slate-100 hover:bg-slate-200 text-slate-700"
                }`}
              >
                {suitHandlesVisible ? (
                  <EyeOff className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Maximize2 className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{suitHandlesVisible ? "Hide Frame" : "Show Frame"}</span>
              </button>
            )}
          <button
            type="button"
            data-suit-frame-keep="true"
            onClick={() => setCompareOriginal((v) => !v)}
            className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md font-medium transition-colors ${
              compareOriginal
                ? "bg-slate-900 text-white"
                : "bg-slate-100 hover:bg-slate-200 text-slate-700"
            }`}
          >
            {compareOriginal ? (
              <EyeOff className="w-3 h-3" aria-hidden="true" />
            ) : (
              <Eye className="w-3 h-3" aria-hidden="true" />
            )}
            <span>{compareOriginal ? "Original" : "Compare"}</span>
          </button>
          <button
            type="button"
            data-suit-frame-keep="true"
            disabled={isExporting}
            onClick={onDownloadSingle}
            title="Download Single Photo"
            aria-label="Download Single Photo"
            className="inline-flex items-center justify-center w-6 h-6 rounded-md bg-pix-500 hover:bg-pix-600 text-white transition-colors disabled:opacity-60 shrink-0"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Icon-Only Touch-Up Strip — shown only when Touch-Up is activated */}
      {activeStep !== "print" &&
        !isManualCropMode &&
        (touchUpOpen || bgRemove.brushMode !== "none") && (
        <div
          data-suit-frame-keep="true"
          className="w-full mb-1.5 p-1 bg-slate-50 border border-slate-200 rounded-lg space-y-1.5 print:hidden"
        >
          <div className="flex items-center justify-between gap-1 overflow-x-auto no-scrollbar">
            <div className="flex items-center gap-1">
              <button
                type="button"
                title="Fair & Beautiful Skin"
                aria-label="Fair & Beautiful Skin"
                aria-pressed={bgColor.faceGlow > 0}
                onClick={() => {
                  if (bgColor.faceGlow <= 0) {
                    onUpdateBgColor({
                      faceGlow: 50,
                      faceSmooth: Math.max(bgColor.faceSmooth, 25),
                    });
                    setTouchUpOpen(true);
                  } else if (!touchUpOpen) {
                    setTouchUpOpen(true);
                  } else {
                    onUpdateBgColor({ faceGlow: 0 });
                  }
                }}
                className={`inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors shrink-0 ${
                  bgColor.faceGlow > 0
                    ? "bg-pix-500 text-white border-pix-500"
                    : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                }`}
              >
                <SmilePlus className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {(
                [
                  { id: "none", label: "Off / Move", icon: Hand },
                  { id: "acne", label: "Acne Remove", icon: Sparkles },
                  { id: "blackspot", label: "Spot Remove", icon: Wand2 },
                  { id: "smooth", label: "Skin Smooth Brush", icon: Droplets },
                  ...(clothes.attireId !== "none"
                    ? ([
                        { id: "cut-suit", label: "Cut Suit Collar", icon: Scissors },
                        { id: "restore-suit", label: "Restore Suit", icon: Shirt },
                      ] as const)
                    : []),
                  { id: "erase", label: "Erase Background", icon: Eraser },
                  { id: "restore", label: "Restore Subject", icon: Paintbrush },
                ] as const
              ).map((tool) => {
                const Icon = tool.icon;
                const active = bgRemove.brushMode === tool.id;
                return (
                  <button
                    key={tool.id}
                    type="button"
                    title={tool.label}
                    aria-label={tool.label}
                    aria-pressed={active}
                    onClick={() => {
                      onUpdateBgRemove({ brushMode: tool.id });
                      if (tool.id !== "none") setTouchUpOpen(true);
                    }}
                    className={`inline-flex items-center justify-center w-7 h-7 rounded-md border transition-colors shrink-0 ${
                      active
                        ? tool.id === "none"
                          ? "bg-slate-900 text-white border-slate-900"
                          : "bg-pix-500 text-white border-pix-500"
                        : "bg-white text-slate-700 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-1 shrink-0 pl-1 border-l border-slate-200">
              {canUndoTouchUp && (
                <button
                  type="button"
                  title="Undo Touch-Up"
                  aria-label="Undo Touch-Up"
                  onClick={onUndoTouchUp}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
                >
                  <Undo2 className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                title="Reset Touch-Up, Ultra HD & Face Beauty"
                aria-label="Reset Touch-Up, Ultra HD and Face Beauty"
                onClick={() => {
                  onResetBrush();
                  onUpdateBgColor({ faceSmooth: 0, faceGlow: 0, ultraHd: 0 });
                }}
                className="inline-flex items-center justify-center w-7 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-100 text-slate-700"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
              {(touchUpOpen || bgRemove.brushMode !== "none") && (
                <button
                  type="button"
                  title="Collapse Touch-Up Sliders"
                  aria-label="Collapse Touch-Up Sliders"
                  onClick={() => {
                    setTouchUpOpen(false);
                    onUpdateBgRemove({ brushMode: "none" });
                  }}
                  className="inline-flex items-center justify-center w-7 h-7 rounded-md bg-slate-900 text-white hover:bg-slate-800"
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              )}
            </div>
          </div>

          {(touchUpOpen ||
            bgRemove.brushMode !== "none" ||
            bgColor.faceSmooth > 0 ||
            bgColor.faceGlow > 0) && (
            <div className="space-y-1.5 pt-1 border-t border-slate-200/70">
              {bgRemove.brushMode !== "none" && (
                <div className="flex items-center gap-1.5 text-[10px]">
                  <span className="text-slate-600 shrink-0">Size</span>
                  <input
                    type="range"
                    min={6}
                    max={48}
                    step={2}
                    value={bgRemove.brushSize}
                    onChange={(e) =>
                      onUpdateBgRemove({ brushSize: Number(e.target.value) })
                    }
                    aria-label="Touch-up brush size"
                    className="w-full studio-slider"
                  />
                  <span className="font-mono tabular-nums text-slate-700 shrink-0 w-6 text-right">
                    {bgRemove.brushSize}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                <div className="flex items-center gap-2 text-[10px]">
                  <span className="font-medium text-slate-700 shrink-0">Fair Skin</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={bgColor.faceGlow}
                    onChange={(e) =>
                      onUpdateBgColor({ faceGlow: Number(e.target.value) })
                    }
                    aria-label="Fair and bright skin level"
                    className="w-full studio-slider"
                  />
                  <span className="font-mono tabular-nums text-slate-700 shrink-0 w-7 text-right">
                    {bgColor.faceGlow}%
                  </span>
                </div>

                <div className="flex items-center gap-2 text-[10px]">
                  <span className="font-medium text-slate-700 shrink-0">Face Smooth</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={bgColor.faceSmooth}
                    onChange={(e) =>
                      onUpdateBgColor({ faceSmooth: Number(e.target.value) })
                    }
                    aria-label="Face skin smoothness level"
                    className="w-full studio-slider"
                  />
                  <span className="font-mono tabular-nums text-slate-700 shrink-0 w-7 text-right">
                    {bgColor.faceSmooth}%
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Independent Ultra HD Intensity Bar when Ultra HD is active */}
      {!isManualCropMode && bgColor.ultraHd > 0 && (
        <div
          data-suit-frame-keep="true"
          className="w-full mb-1.5 px-2 py-1 bg-slate-50 border border-slate-200 rounded-lg flex items-center gap-2 text-[10px] print:hidden"
        >
          <span className="font-medium text-slate-700 shrink-0">Ultra HD</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={bgColor.ultraHd}
            onChange={(e) =>
              onUpdateBgColor({ ultraHd: Number(e.target.value) })
            }
            aria-label="Ultra HD sharpness and clarity level"
            className="w-full studio-slider"
          />
          <span className="font-mono tabular-nums text-slate-700 shrink-0 w-7 text-right">
            {bgColor.ultraHd}%
          </span>
        </div>
      )}

      {/* Interactive Visual Manual Crop Stage (Step 1) */}
      {isManualCropMode ? (
        <div className="w-full bg-slate-900 rounded-lg p-2 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={handleToggleRatioLock}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md font-medium transition-colors ${
                  ratioLocked
                    ? "bg-pix-500 text-white"
                    : "bg-slate-800 text-slate-200 hover:bg-slate-700 border border-slate-700"
                }`}
              >
                {ratioLocked ? (
                  <Lock className="w-3 h-3" aria-hidden="true" />
                ) : (
                  <Unlock className="w-3 h-3" aria-hidden="true" />
                )}
                <span>{ratioLocked ? `Locked ${standard.widthMm}×${standard.heightMm}` : "Free Ratio"}</span>
              </button>
              <span className="font-mono tabular-nums text-slate-400 text-[10px]">
                {Math.round(cropRect.w * sourceImg.naturalWidth)}×
                {Math.round(cropRect.h * sourceImg.naturalHeight)} px
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={onToggleManualCrop}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-slate-800 hover:bg-slate-700 text-slate-200 font-medium transition-colors"
              >
                <X className="w-3 h-3" aria-hidden="true" />
                <span>Cancel</span>
              </button>
              <button
                type="button"
                onClick={handleCommitManualCrop}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-pix-500 hover:bg-pix-600 text-white font-semibold transition-colors"
              >
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Apply Crop</span>
              </button>
            </div>
          </div>

          <div className="w-full flex items-center justify-center py-1 overflow-hidden">
            <div
              ref={cropStageRef}
              className="relative select-none touch-none overflow-hidden rounded border border-slate-700 bg-slate-950"
              style={{
                width: `min(100%, ${Math.round(280 * imgRatio)}px)`,
                aspectRatio: `${sourceImg.naturalWidth} / ${sourceImg.naturalHeight}`,
              }}
            >
              <canvas
                ref={cropSourceCanvasRef}
                aria-label="Uncropped source portrait for manual cropping"
                className="w-full h-full block pointer-events-none select-none"
              />

              {/* Draggable & Resizable Crop Selection Box */}
              <div
                onPointerDown={(e) => startCropDrag("move", e)}
                onPointerMove={moveCropDrag}
                onPointerUp={endCropDrag}
                onPointerCancel={endCropDrag}
                className="absolute border-2 border-white ring-1 ring-pix-500 cursor-move touch-none"
                style={{
                  left: `${cropRect.x * 100}%`,
                  top: `${cropRect.y * 100}%`,
                  width: `${cropRect.w * 100}%`,
                  height: `${cropRect.h * 100}%`,
                  boxShadow: "0 0 0 9999px rgba(15, 23, 42, 0.58)",
                }}
              >
                {/* Subtle 3x3 Rule-of-Thirds & Passport Eye-Line Overlay */}
                <div className="pointer-events-none absolute inset-0">
                  <div className="absolute left-1/3 top-0 bottom-0 w-px bg-white/30" />
                  <div className="absolute left-2/3 top-0 bottom-0 w-px bg-white/30" />
                  <div className="absolute top-1/3 left-0 right-0 h-px bg-white/30" />
                  <div className="absolute top-2/3 left-0 right-0 h-px bg-white/30" />
                  <div
                    className="absolute left-0 right-0 border-t border-dashed border-pix-400/90"
                    style={{
                      top: `${(1 - standard.eyeLineFromBottomPct) * 100}%`,
                    }}
                  />
                </div>

                {/* 4 Corner Handles */}
                {(
                  [
                    { mode: "nw", pos: "left-0 top-0", cursor: "cursor-nwse-resize", label: "Resize top-left crop corner" },
                    { mode: "ne", pos: "left-full top-0", cursor: "cursor-nesw-resize", label: "Resize top-right crop corner" },
                    { mode: "sw", pos: "left-0 top-full", cursor: "cursor-nesw-resize", label: "Resize bottom-left crop corner" },
                    { mode: "se", pos: "left-full top-full", cursor: "cursor-nwse-resize", label: "Resize bottom-right crop corner" },
                  ] as const
                ).map((h) => (
                  <button
                    key={h.mode}
                    type="button"
                    aria-label={h.label}
                    onPointerDown={(e) => startCropDrag(h.mode, e)}
                    onPointerMove={moveCropDrag}
                    onPointerUp={endCropDrag}
                    onPointerCancel={endCropDrag}
                    className={`touch-none absolute ${h.pos} -translate-x-1/2 -translate-y-1/2 w-8 h-8 flex items-center justify-center ${h.cursor}`}
                  >
                    <span className="w-3.5 h-3.5 rounded-sm bg-white border-2 border-pix-500 shadow" />
                  </button>
                ))}

                {/* 4 Edge Handles */}
                <button
                  type="button"
                  aria-label="Resize top crop edge"
                  onPointerDown={(e) => startCropDrag("n", e)}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={endCropDrag}
                  className="touch-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 w-9 h-7 flex items-center justify-center cursor-ns-resize"
                >
                  <span className="w-5 h-1.5 rounded-full bg-white border border-pix-500 shadow" />
                </button>
                <button
                  type="button"
                  aria-label="Resize bottom crop edge"
                  onPointerDown={(e) => startCropDrag("s", e)}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={endCropDrag}
                  className="touch-none absolute left-1/2 top-full -translate-x-1/2 -translate-y-1/2 w-9 h-7 flex items-center justify-center cursor-ns-resize"
                >
                  <span className="w-5 h-1.5 rounded-full bg-white border border-pix-500 shadow" />
                </button>
                <button
                  type="button"
                  aria-label="Resize left crop edge"
                  onPointerDown={(e) => startCropDrag("w", e)}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={endCropDrag}
                  className="touch-none absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-9 flex items-center justify-center cursor-ew-resize"
                >
                  <span className="w-1.5 h-5 rounded-full bg-white border border-pix-500 shadow" />
                </button>
                <button
                  type="button"
                  aria-label="Resize right crop edge"
                  onPointerDown={(e) => startCropDrag("e", e)}
                  onPointerMove={moveCropDrag}
                  onPointerUp={endCropDrag}
                  onPointerCancel={endCropDrag}
                  className="touch-none absolute left-full top-1/2 -translate-x-1/2 -translate-y-1/2 w-7 h-9 flex items-center justify-center cursor-ew-resize"
                >
                  <span className="w-1.5 h-5 rounded-full bg-white border border-pix-500 shadow" />
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : (
      /* Compact Interactive Canvas Frame with Smartphone Pinch & Desktop Wheel/Button Zoom */
      <div className="w-full bg-slate-100/80 rounded-lg p-1.5 sm:p-2.5 space-y-1.5">
        <div
          ref={viewportRef}
          onPointerDown={handleViewportPointerDown}
          onPointerMove={handleViewportPointerMove}
          onPointerUp={handleViewportPointerUp}
          onPointerCancel={handleViewportPointerUp}
          onDoubleClick={handleViewportDoubleClick}
          className={`w-full flex items-center justify-center overflow-hidden touch-none rounded-md ${
            isViewportZoomed && !canBrushOnCanvas
              ? "cursor-grab active:cursor-grabbing"
              : ""
          }`}
        >
          <div
            className="w-full flex items-center justify-center will-change-transform"
            style={{
              transform: `translate3d(${previewPan.x}px, ${previewPan.y}px, 0) scale(${previewZoom})`,
              transformOrigin: "center center",
              transition:
                viewportPinchRef.current?.active || viewportPanDragRef.current?.active
                  ? "none"
                  : "transform 120ms cubic-bezier(0.16, 1, 0.3, 1)",
            }}
          >
            {/* Single Photo Canvas */}
            <div
              ref={previewContainerRef}
              className={`relative shadow-sm rounded-sm overflow-hidden border border-slate-300/80 select-none ${
                showChecker ? "checkerboard-bg" : "bg-white"
              } ${showPrintSheet ? "hidden" : "block"}`}
              style={{
                width: `min(100%, clamp(${Math.round(175 * aspect)}px, 42vw, ${Math.round(235 * aspect)}px))`,
                aspectRatio: `${standard.widthMm} / ${standard.heightMm}`,
              }}
            >
              <canvas
                ref={previewCanvasRef}
                onPointerDown={handlePointerDown}
                onPointerMove={handlePointerMove}
                onPointerUp={handlePointerUp}
                onPointerLeave={() => setHoverBrushPos(null)}
                onPointerCancel={handlePointerUp}
                className={`w-full h-full block touch-none ${
                  canBrushOnCanvas
                    ? "cursor-none"
                    : isViewportZoomed
                      ? "cursor-grab active:cursor-grabbing"
                      : activeStep === "crop" || (activeStep === "clothes" && clothes.attireId !== "none")
                        ? "cursor-grab active:cursor-grabbing"
                        : "cursor-default"
                }`}
              />

          {/* Official Biometric & Thirds Guides Overlay (when Guides enabled on Step 1) */}
          {activeStep === "crop" && transform.showBiometricGuides && !compareOriginal && (
            <svg
              aria-hidden="true"
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 w-full h-full"
            >
              {/* Rule of thirds & vertical center */}
              <line x1="33.33" y1="0" x2="33.33" y2="100" stroke="rgba(255,255,255,0.45)" strokeWidth="0.35" />
              <line x1="66.66" y1="0" x2="66.66" y2="100" stroke="rgba(255,255,255,0.45)" strokeWidth="0.35" />
              <line x1="50" y1="0" x2="50" y2="100" stroke="rgba(253,120,0,0.65)" strokeWidth="0.4" strokeDasharray="2 1.5" />
              {/* Crown & Chin target bounds */}
              <line
                x1="16"
                y1={Math.max(4, (1 - standard.eyeLineFromBottomPct - standard.headHeightPct * 0.45) * 100)}
                x2="84"
                y2={Math.max(4, (1 - standard.eyeLineFromBottomPct - standard.headHeightPct * 0.45) * 100)}
                stroke="rgba(255,255,255,0.8)"
                strokeWidth="0.45"
                strokeDasharray="2.5 1.5"
              />
              <line
                x1="16"
                y1={Math.min(96, (1 - standard.eyeLineFromBottomPct + standard.headHeightPct * 0.55) * 100)}
                x2="84"
                y2={Math.min(96, (1 - standard.eyeLineFromBottomPct + standard.headHeightPct * 0.55) * 100)}
                stroke="rgba(255,255,255,0.8)"
                strokeWidth="0.45"
                strokeDasharray="2.5 1.5"
              />
              {/* Eye Line */}
              <line
                x1="0"
                y1={(1 - standard.eyeLineFromBottomPct) * 100}
                x2="100"
                y2={(1 - standard.eyeLineFromBottomPct) * 100}
                stroke="#fd7800"
                strokeWidth="0.6"
                strokeDasharray="2 1.2"
              />
            </svg>
          )}

          {/* Continuous Studio Scanning Beam Overlay until final BG cutout is shown */}
          {isScanningCutout && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-0 overflow-hidden bg-slate-950/15"
            >
              <div className="absolute inset-0 bg-gradient-to-b from-[#fd7800]/12 via-transparent to-amber-400/12 animate-pulse" />
              <div className="absolute inset-0 animate-bg-scan-beam will-change-transform">
                <div className="-translate-y-1/2">
                  <div className="h-9 w-full bg-gradient-to-b from-transparent via-[#fd7800]/25 to-[#fd7800]/80" />
                  <div className="h-1 w-full bg-gradient-to-r from-amber-200 via-[#fd7800] to-amber-200 shadow-[0_0_20px_6px_rgba(253,120,0,0.85)]" />
                  <div className="h-9 w-full bg-gradient-to-b from-[#fd7800]/80 via-[#fd7800]/25 to-transparent" />
                </div>
              </div>
            </div>
          )}

          {/* Top-to-Bottom Wipe Reveal directly unveiling Final Cutout Photo */}
          {revealActive && !isScanningCutout && (
            <>
              <canvas
                key={`wipe-${revealAnimKey}`}
                ref={wipeCanvasRef}
                className="pointer-events-none absolute inset-0 w-full h-full block animate-bg-wipe-reveal"
              />
              <div
                key={`beam-${revealAnimKey}`}
                aria-hidden="true"
                className="pointer-events-none absolute left-0 right-0 h-1 bg-gradient-to-r from-amber-300 via-[#fd7800] to-amber-300 shadow-[0_0_18px_5px_rgba(253,120,0,0.75)] animate-bg-wipe-line"
              />
            </>
          )}

          {/* Live Touch-Up Brush Circle Indicator */}
          {canBrushOnCanvas && hoverBrushPos && (
            <div
              className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 rounded-full border border-white ring-1 ring-slate-900/80 shadow-xs"
              style={{
                left: `${hoverBrushPos.x}px`,
                top: `${hoverBrushPos.y}px`,
                width: `${bgRemove.brushSize / previewZoom}px`,
                height: `${bgRemove.brushSize / previewZoom}px`,
              }}
            />
          )}

          {/* Interactive Suit Transform Handles (Step 4: corners, edges, rotate, pinch/drag) */}
          {attireBox && (
            <div
              className="absolute inset-0 pointer-events-none print:hidden"
              aria-label="Suit transform handles"
            >
              <div
                className="absolute border-x border-b border-dashed border-pix-500/60 rounded-b-sm"
                style={{
                  left: `${attireBox.leftPct}%`,
                  top: `${attireBox.topPct}%`,
                  width: `${attireBox.widthPct}%`,
                  height: `${attireBox.heightPct}%`,
                  transform: `rotate(${clothes.rotationDeg}deg)`,
                  transformOrigin: `${attireBox.pivotInBoxXPct}% ${attireBox.pivotInBoxYPct}%`,
                }}
              >
                {/* Rotate handle placed cleanly at bottom chest edge so nothing ever crosses the face */}
                <button
                  type="button"
                  aria-label="Rotate suit"
                  onPointerDown={(e) => handleTransformHandleDown("rotate", e)}
                  onPointerMove={handleTransformHandleMove}
                  onPointerUp={handleTransformHandleUp}
                  onPointerCancel={handleTransformHandleUp}
                  className="pointer-events-auto touch-none absolute left-1/2 top-[calc(100%+18px)] -translate-x-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center cursor-grab active:cursor-grabbing"
                >
                  <span className="w-6 h-6 rounded-full bg-pix-500 text-white border-2 border-white shadow-md flex items-center justify-center">
                    <RotateCw className="w-3 h-3" aria-hidden="true" />
                  </span>
                </button>

                {/* 4 Corner Handles (Overall Proportional Resize) */}
                {(
                  [
                    { mode: "nw", pos: "left-0 top-0", cursor: "cursor-nwse-resize", label: "Resize top-left corner" },
                    { mode: "ne", pos: "left-full top-0", cursor: "cursor-nesw-resize", label: "Resize top-right corner" },
                    { mode: "sw", pos: "left-0 top-full", cursor: "cursor-nesw-resize", label: "Resize bottom-left corner" },
                    { mode: "se", pos: "left-full top-full", cursor: "cursor-nwse-resize", label: "Resize bottom-right corner" },
                  ] as const
                ).map((h) => (
                  <button
                    key={h.mode}
                    type="button"
                    aria-label={h.label}
                    onPointerDown={(e) => handleTransformHandleDown(h.mode, e)}
                    onPointerMove={handleTransformHandleMove}
                    onPointerUp={handleTransformHandleUp}
                    onPointerCancel={handleTransformHandleUp}
                    className={`pointer-events-auto touch-none absolute ${h.pos} -translate-x-1/2 -translate-y-1/2 w-9 h-9 flex items-center justify-center ${h.cursor}`}
                  >
                    <span className="w-3.5 h-3.5 rounded-full bg-white border-2 border-pix-500 shadow-md" />
                  </button>
                ))}

                {/* 4 Edge Handles (Width & Height Stretch) */}
                <button
                  type="button"
                  aria-label="Stretch suit top height"
                  onPointerDown={(e) => handleTransformHandleDown("n", e)}
                  onPointerMove={handleTransformHandleMove}
                  onPointerUp={handleTransformHandleUp}
                  onPointerCancel={handleTransformHandleUp}
                  className="pointer-events-auto touch-none absolute left-1/2 top-0 -translate-x-1/2 -translate-y-1/2 w-10 h-8 flex items-center justify-center cursor-ns-resize"
                >
                  <span className="w-3.5 h-2 rounded-full bg-pix-500/90 border border-white shadow" />
                </button>
                <button
                  type="button"
                  aria-label="Stretch suit bottom height"
                  onPointerDown={(e) => handleTransformHandleDown("s", e)}
                  onPointerMove={handleTransformHandleMove}
                  onPointerUp={handleTransformHandleUp}
                  onPointerCancel={handleTransformHandleUp}
                  className="pointer-events-auto touch-none absolute left-1/2 top-full -translate-x-1/2 -translate-y-1/2 w-10 h-8 flex items-center justify-center cursor-ns-resize"
                >
                  <span className="w-4 h-2 rounded-full bg-pix-500/90 border border-white shadow" />
                </button>
                <button
                  type="button"
                  aria-label="Stretch suit left shoulder width"
                  onPointerDown={(e) => handleTransformHandleDown("w", e)}
                  onPointerMove={handleTransformHandleMove}
                  onPointerUp={handleTransformHandleUp}
                  onPointerCancel={handleTransformHandleUp}
                  className="pointer-events-auto touch-none absolute left-0 top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-10 flex items-center justify-center cursor-ew-resize"
                >
                  <span className="w-2.5 h-5 rounded-full bg-white border-2 border-pix-500 shadow" />
                </button>
                <button
                  type="button"
                  aria-label="Stretch suit right shoulder width"
                  onPointerDown={(e) => handleTransformHandleDown("e", e)}
                  onPointerMove={handleTransformHandleMove}
                  onPointerUp={handleTransformHandleUp}
                  onPointerCancel={handleTransformHandleUp}
                  className="pointer-events-auto touch-none absolute left-full top-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-10 flex items-center justify-center cursor-ew-resize"
                >
                  <span className="w-2.5 h-5 rounded-full bg-white border-2 border-pix-500 shadow" />
                </button>
              </div>

              {activeTransformLabel && (
                <div className="absolute top-2.5 left-1/2 -translate-x-1/2 px-2.5 py-1 rounded-md bg-slate-900/85 text-white text-[11px] font-mono tabular-nums shadow">
                  {activeTransformLabel}
                </div>
              )}
            </div>
          )}

        </div>

        {/* Multi-Copy Print Sheet Preview (Step 5 sheet mode) */}
        {showPrintSheet && (
          <div id="print-sheet-target" className="w-full flex justify-center">
            <canvas
              ref={sheetCanvasRef}
              className="max-w-full max-h-[205px] sm:max-h-[270px] w-auto h-auto rounded shadow-sm border border-slate-300 bg-white touch-none"
            />
          </div>
        )}
          </div>
        </div>

        {/* Compact Preview Zoom Controls (- / 100% / +) for Desktop & Smartphone */}
        <div className="flex items-center justify-center gap-1 print:hidden">
          <button
            type="button"
            disabled={previewZoom <= 1.01}
            onClick={() => setViewportZoomAndPan(previewZoom - 0.4)}
            aria-label="Zoom out preview"
            className="inline-flex items-center justify-center w-8 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 transition-colors"
          >
            <ZoomOut className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => setViewportZoomAndPan(1)}
            aria-label="Reset preview zoom"
            className={`inline-flex items-center justify-center min-w-[52px] h-7 px-2 rounded-md border text-[11px] font-mono tabular-nums transition-colors ${
              isViewportZoomed
                ? "border-pix-300 bg-pix-50 text-pix-700 font-semibold hover:bg-pix-100"
                : "border-slate-200 bg-white text-slate-600"
            }`}
          >
            {Math.round(previewZoom * 100)}%
          </button>
          <button
            type="button"
            disabled={previewZoom >= 3.99}
            onClick={() => setViewportZoomAndPan(previewZoom + 0.4)}
            aria-label="Zoom in preview"
            className="inline-flex items-center justify-center w-8 h-7 rounded-md border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 disabled:opacity-40 transition-colors"
          >
            <ZoomIn className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
      )}

      {/* Compact Studio Lighting Balance directly below photo preview */}
      <div className="w-full mt-1 pt-1 border-t border-slate-100 print:hidden">
        <div className="flex items-center justify-between gap-1.5">
          <button
            type="button"
            onClick={() => setLightingOpen((v) => !v)}
            aria-expanded={lightingOpen}
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-pix-700 transition-colors min-h-[22px]"
          >
            <SunMedium className="w-3 h-3 text-pix-500 shrink-0" aria-hidden="true" />
            <span>Lighting</span>
            {lightingOpen ? (
              <ChevronUp className="w-3 h-3 text-slate-400" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-3 h-3 text-slate-400" aria-hidden="true" />
            )}
          </button>

          <div className="flex items-center gap-1.5">
            {!lightingOpen && (
              <button
                type="button"
                onClick={() => setLightingOpen(true)}
                className="text-[10px] font-mono tabular-nums text-slate-500 hover:text-slate-800 px-1 py-0.5 rounded bg-slate-50"
              >
                B{bgColor.brightness >= 0 ? "+" : ""}{bgColor.brightness} · C{bgColor.contrast >= 0 ? "+" : ""}{bgColor.contrast} · W{bgColor.warmth >= 0 ? "+" : ""}{bgColor.warmth}
              </button>
            )}
            {(bgColor.brightness !== 0 ||
              bgColor.contrast !== 0 ||
              bgColor.warmth !== 0) && (
              <button
                type="button"
                onClick={() =>
                  onUpdateBgColor({ brightness: 0, contrast: 0, warmth: 0 })
                }
                aria-label="Reset lighting balance"
                className="inline-flex items-center gap-0.5 text-[10px] text-slate-500 hover:text-slate-900 min-h-[22px] px-1 rounded hover:bg-slate-100 transition-colors"
              >
                <RotateCcw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        {lightingOpen && (
          <div className="grid grid-cols-3 gap-1.5 pt-1">
            <div className="space-y-0">
              <div className="flex justify-between text-[10px] leading-none">
                <span className="text-slate-600">Bright</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {bgColor.brightness > 0 ? "+" : ""}
                  {bgColor.brightness}
                </span>
              </div>
              <input
                type="range"
                min={-20}
                max={25}
                step={1}
                value={bgColor.brightness}
                onChange={(e) =>
                  onUpdateBgColor({ brightness: Number(e.target.value) })
                }
                aria-label="Portrait brightness"
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-0">
              <div className="flex justify-between text-[10px] leading-none">
                <span className="text-slate-600">Contrast</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {bgColor.contrast > 0 ? "+" : ""}
                  {bgColor.contrast}
                </span>
              </div>
              <input
                type="range"
                min={-15}
                max={20}
                step={1}
                value={bgColor.contrast}
                onChange={(e) =>
                  onUpdateBgColor({ contrast: Number(e.target.value) })
                }
                aria-label="Portrait contrast"
                className="w-full studio-slider"
              />
            </div>

            <div className="space-y-0">
              <div className="flex justify-between text-[10px] leading-none">
                <span className="text-slate-600">Warmth</span>
                <span className="font-mono tabular-nums text-slate-700">
                  {bgColor.warmth > 0 ? "+" : ""}
                  {bgColor.warmth}
                </span>
              </div>
              <input
                type="range"
                min={-15}
                max={15}
                step={1}
                value={bgColor.warmth}
                onChange={(e) =>
                  onUpdateBgColor({ warmth: Number(e.target.value) })
                }
                aria-label="Skin tone warmth"
                className="w-full studio-slider"
              />
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
