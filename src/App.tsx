import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Download, ExternalLink, Printer, RotateCcw, X } from "lucide-react";
import { Header } from "./components/Header";
import { StepRail, STEPS } from "./components/StepRail";
import { UploadScreen } from "./components/UploadScreen";
import { CameraModal } from "./components/CameraModal";
import { StudioPreview } from "./components/StudioPreview";
import { StepCrop } from "./components/steps/StepCrop";
import { StepBgRemove } from "./components/steps/StepBgRemove";
import { StepBgColor } from "./components/steps/StepBgColor";
import { StepClothes } from "./components/steps/StepClothes";
import { StepPrint } from "./components/steps/StepPrint";
import {
  ATTIRE_CATALOG,
  PAPER_PRESETS,
  PASSPORT_STANDARDS,
} from "./data/standards";
import {
  BgColorState,
  BgRemoveState,
  ClothesState,
  CropTransform,
  ManualCropRect,
  PassportStandard,
  PhotoLandmarks,
  PrintSettings,
  SegmentationStage,
  StudioStep,
} from "./types/passport";
import {
  encodePortraitForSegmentation,
  extractAttireSprite,
  fetchServerMaskAlpha,
  fuseTriModelMattes,
  MatteResult,
  TriModelMaskBuffers,
} from "./utils/backgroundRemoval";
import {
  runMediaPipeSelfieSegmentation,
  warmupMediaPipeSegmenter,
} from "./utils/mediapipeSegmenter";
import {
  isBrowserModnetReady,
  probeNodeSegmentationServer,
  runBrowserTransformersMask,
  warmupBrowserSegmentation,
} from "./utils/browserTransformersSegmenter";
import {
  detectPortraitLandmarksLocally,
  warmupFaceLandmarker,
} from "./utils/localLandmarkDetector";
import {
  computeAutoAlignTransform,
  cropRectToTransform,
  mmToPixels,
  renderPassportComposite,
  renderPrintSheet,
} from "./utils/passportRenderer";
import {
  generateFaceSmoothCanvas,
  generateUltraHdCanvas,
} from "./utils/skinRetouch";

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("Could not load selected image."));
    img.src = src;
  });
}

/**
 * Downscales oversized 12-48MP smartphone photos once to <=1600px max edge
 * (still >4x 600 DPI passport pixels) so canvas compositing stays 60fps with zero freeze.
 */
async function normalizePortraitImage(
  img: HTMLImageElement
): Promise<HTMLImageElement> {
  const maxDim = 1600;
  const nw = img.naturalWidth;
  const nh = img.naturalHeight;
  if (Math.max(nw, nh) <= maxDim) return img;

  const scale = maxDim / Math.max(nw, nh);
  const w = Math.max(64, Math.round(nw * scale));
  const h = Math.max(64, Math.round(nh * scale));
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d");
  if (!ctx) return img;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(img, 0, 0, w, h);

  const dataUrl = canvas.toDataURL("image/jpeg", 0.94);
  return await loadImageElement(dataUrl);
}

export default function App() {
  const hiddenFileInputRef = useRef<HTMLInputElement>(null);
  const attireCacheRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const brushMaskCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const retouchCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const suitMaskMapRef = useRef<Map<string, HTMLCanvasElement>>(new Map());
  const touchUpHistoryRef = useRef<
    Array<{
      mask: ImageData;
      retouch: ImageData;
      suitId?: string;
      suitMask?: ImageData;
    }>
  >([]);
  const [canUndoTouchUp, setCanUndoTouchUp] = useState(false);
  const userToggledBgRef = useRef(false);
  const segAbortRef = useRef<AbortController | null>(null);
  const segSourceImgRef = useRef<HTMLImageElement | null>(null);
  const segRunningRef = useRef(false);
  const activeObjectUrlRef = useRef<string | null>(null);

  const [sourceImg, setSourceImg] = useState<HTMLImageElement | null>(null);
  const [activeStep, setActiveStep] = useState<StudioStep>("crop");
  const [completedSteps, setCompletedSteps] = useState<Set<StudioStep>>(
    () => new Set()
  );
  const [cameraOpen, setCameraOpen] = useState(false);

  // Standard & Custom dimensions
  const [selectedStandardId, setSelectedStandardId] = useState("in-passport");
  const [customMm, setCustomMm] = useState({ width: 35, height: 45 });

  const activeStandard: PassportStandard = useMemo(() => {
    if (selectedStandardId === "custom") {
      return {
        id: "custom",
        country: "Custom",
        documentName: `Custom (${customMm.width}×${customMm.height} mm)`,
        widthMm: customMm.width,
        heightMm: customMm.height,
        eyeLineFromBottomPct: 0.60,
        headHeightPct: 0.70,
        headMinMm: Math.round(customMm.height * 0.62),
        headMaxMm: Math.round(customMm.height * 0.76),
        recommendedBg: "#FFFFFF",
        notes: "Custom physical dimensions calibrated at 300/600 DPI.",
      };
    }
    return (
      PASSPORT_STANDARDS.find((s) => s.id === selectedStandardId) ??
      PASSPORT_STANDARDS[0]
    );
  }, [selectedStandardId, customMm]);

  // Step 1: Crop & Landmarks
  const [landmarks, setLandmarks] = useState<PhotoLandmarks | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);
  const [transform, setTransform] = useState<CropTransform>({
    zoom: 1.05,
    offsetX: 0,
    offsetY: 0,
    rotationDeg: 0,
    showBiometricGuides: false,
  });
  const [manualCropActive, setManualCropActive] = useState(false);

  // Step 2: Background Removal
  const [bgRemove, setBgRemove] = useState<BgRemoveState>({
    enabled: false,
    sensitivity: 50,
    feather: 1,
    brushMode: "none",
    brushSize: 18,
    maskVersion: 0,
  });
  const [matteResult, setMatteResult] = useState<MatteResult | null>(null);
  const [maskBuffers, setMaskBuffers] = useState<TriModelMaskBuffers | null>(null);
  const [segStage, setSegStage] = useState<SegmentationStage>("idle");
  const [segError, setSegError] = useState<string | null>(null);

  // Step 3: Background Color & Studio Lighting
  const [bgColor, setBgColor] = useState<BgColorState>({
    color: "#FFFFFF",
    brightness: 2,
    contrast: 2,
    warmth: 0,
    faceSmooth: 0,
    faceGlow: 0,
    ultraHd: 0,
  });

  // Step 4: Formal Clothes
  const [clothes, setClothes] = useState<ClothesState>({
    attireId: "none",
    offsetX: 0,
    offsetY: 0,
    scale: 1.0,
    widthScale: 1.0,
    heightScale: 1.0,
    rotationDeg: 0,
    brightness: 0,
    opacity: 1.0,
  });
  const [attireSprite, setAttireSprite] = useState<HTMLCanvasElement | null>(
    null
  );
  const [activeSuitMaskCanvas, setActiveSuitMaskCanvas] =
    useState<HTMLCanvasElement | null>(null);
  const [suitHandlesVisible, setSuitHandlesVisible] = useState(true);

  // Step 5: Print & Export
  const [printSettings, setPrintSettings] = useState<PrintSettings>({
    dpi: 300,
    format: "image/png",
    jpegQuality: 0.95,
    paperId: "4x6",
    copies: 0,
    gapMm: 2,
    showCutMarks: true,
    previewMode: "sheet",
  });
  const [isExporting, setIsExporting] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const printCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [printModal, setPrintModal] = useState<{
    blobUrl: string;
    filename: string;
    label: string;
    widthMm: number;
    heightMm: number;
  } | null>(null);

  const activePaper = useMemo(
    () => PAPER_PRESETS.find((p) => p.id === printSettings.paperId) ?? PAPER_PRESETS[0],
    [printSettings.paperId]
  );

  const activeAttireOption = useMemo(
    () => ATTIRE_CATALOG.find((a) => a.id === clothes.attireId) ?? ATTIRE_CATALOG[0],
    [clothes.attireId]
  );

  const smoothedSubjectCanvas = useMemo(() => {
    if (!sourceImg || (bgColor.faceSmooth <= 0 && bgColor.faceGlow <= 0)) {
      return null;
    }
    return generateFaceSmoothCanvas(
      sourceImg,
      landmarks,
      bgColor.faceSmooth,
      bgColor.faceGlow
    );
  }, [sourceImg, landmarks, bgColor.faceSmooth, bgColor.faceGlow]);

  const ultraHdSourceCanvas = useMemo(() => {
    if (!sourceImg || bgColor.ultraHd <= 0) return null;
    return generateUltraHdCanvas(sourceImg, bgColor.ultraHd, 1400);
  }, [sourceImg, bgColor.ultraHd]);

  const ultraHdDecontaminatedCanvas = useMemo(() => {
    if (!matteResult?.decontaminatedCanvas || bgColor.ultraHd <= 0) return null;
    return generateUltraHdCanvas(
      matteResult.decontaminatedCanvas,
      bgColor.ultraHd,
      1024
    );
  }, [matteResult?.decontaminatedCanvas, bgColor.ultraHd]);

  // Analyze facial landmarks, hair crown, neck, and shoulders locally without any API key
  const analyzeAndAlignPhoto = useCallback(
    async (img: HTMLImageElement, standardToUse: PassportStandard) => {
      setIsAnalyzing(true);
      setAnalysisError(null);
      try {
        const detected = await detectPortraitLandmarksLocally(img);
        setLandmarks(detected);
        const aligned = computeAutoAlignTransform(
          img.naturalWidth,
          img.naturalHeight,
          standardToUse,
          detected
        );
        setTransform(aligned);
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Could not auto-analyze face.";
        setAnalysisError(msg);
      } finally {
        setIsAnalyzing(false);
      }
    },
    []
  );

  // Pre-warm MediaPipe, landmarks, MODNet (q8), and RMBG-1.4 (q8) in parallel on mount
  useEffect(() => {
    const timer = window.setTimeout(() => {
      void warmupFaceLandmarker();
      void warmupMediaPipeSegmenter();
      void probeNodeSegmentationServer().then((hasNodeApi) => {
        if (!hasNodeApi) {
          warmupBrowserSegmentation();
        }
      });
    }, 150);
    return () => window.clearTimeout(timer);
  }, []);

  // Runs MediaPipe Selfie Segmentation + MODNet + RMBG-1.4 in parallel for instant <1s cutout
  const runTriModelSegmentation = useCallback(async (img: HTMLImageElement) => {
    segAbortRef.current?.abort();
    const controller = new AbortController();
    segAbortRef.current = controller;
    const { signal } = controller;
    segSourceImgRef.current = img;
    segRunningRef.current = true;

    const matteScale = Math.min(
      1,
      768 / Math.max(img.naturalWidth, img.naturalHeight)
    );
    const width = Math.max(64, Math.round(img.naturalWidth * matteScale));
    const height = Math.max(64, Math.round(img.naturalHeight * matteScale));

    let fastModnetPngBase64: string | null = null;
    const getFastModnetPngBase64 = () => {
      if (!fastModnetPngBase64) {
        fastModnetPngBase64 = encodePortraitForSegmentation(
          img,
          384,
          768
        ).pngBase64;
      }
      return fastModnetPngBase64;
    };

    let rmbgPngBase64: string | null = null;
    const getRmbgPngBase64 = () => {
      if (!rmbgPngBase64) {
        rmbgPngBase64 = encodePortraitForSegmentation(
          img,
          512,
          768
        ).pngBase64;
      }
      return rmbgPngBase64;
    };

    const localBuffers: TriModelMaskBuffers = {
      width,
      height,
      mpAlpha: null,
      modnetAlpha: null,
      rmbgAlpha: null,
    };

    setSegStage("running-fast");
    setSegError(null);
    setMatteResult(null);
    setMaskBuffers({ ...localBuffers });

    let fastFallbackTimer: number | null = null;
    const clearFastTimer = () => {
      if (fastFallbackTimer !== null) {
        window.clearTimeout(fastFallbackTimer);
        fastFallbackTimer = null;
      }
    };
    signal.addEventListener("abort", clearFastTimer, { once: true });

    // Never wait on /api/health before running local MediaPipe segmentation
    const serverProbePromise = probeNodeSegmentationServer();

    const mpPromise = runMediaPipeSelfieSegmentation(img, width, height)
      .then((res) => {
        if (signal.aborted) return;
        localBuffers.mpAlpha = res.alpha;
        setMaskBuffers({ ...localBuffers });
        // Guarantee <= 1s cutout even if MODNet is cold-downloading on static client
        fastFallbackTimer = window.setTimeout(() => {
          if (signal.aborted) return;
          setSegStage((prev) =>
            prev === "running-fast" ? "fast-ready" : prev
          );
        }, 550);
      })
      .catch((err) => {
        console.warn("MediaPipe segmentation warning:", err);
      });

    const modnetPromise = serverProbePromise
      .then((hasServerApi) => {
        if (signal.aborted) throw new DOMException("Aborted", "AbortError");
        return hasServerApi
          ? fetchServerMaskAlpha(
              "/api/remove-bg/modnet",
              getFastModnetPngBase64(),
              width,
              height,
              signal
            ).catch((err) => {
              if (signal.aborted) throw err;
              return runBrowserTransformersMask("modnet", img, width, height);
            })
          : runBrowserTransformersMask("modnet", img, width, height);
      })
      .then((alpha) => {
        clearFastTimer();
        if (signal.aborted) return;
        localBuffers.modnetAlpha = alpha;
        setMaskBuffers({ ...localBuffers });
        setSegStage((prev) =>
          prev === "combined-ready" ? prev : "modnet-ready"
        );
      })
      .catch((err) => {
        clearFastTimer();
        if (!signal.aborted) {
          console.warn("MODNet segmentation warning:", err);
          if (localBuffers.mpAlpha) {
            setSegStage((prev) =>
              prev === "combined-ready" || prev === "modnet-ready"
                ? prev
                : "fast-ready"
            );
          }
        }
      });

    // Give MODNet 100% uncontended CPU first (~290ms), then immediately refine with RMBG-1.4
    const rmbgWait = isBrowserModnetReady() ? Promise.resolve() : modnetPromise;
    const rmbgPromise = rmbgWait
      .then(() => serverProbePromise)
      .then((hasServerApi) => {
        if (signal.aborted) throw new DOMException("Aborted", "AbortError");
        return hasServerApi
          ? fetchServerMaskAlpha(
              "/api/remove-bg/rmbg",
              getRmbgPngBase64(),
              width,
              height,
              signal
            ).catch((err) => {
              if (signal.aborted) throw err;
              return runBrowserTransformersMask("rmbg", img, width, height);
            })
          : runBrowserTransformersMask("rmbg", img, width, height);
      })
      .then((rmbgAlpha) => {
        clearFastTimer();
        if (signal.aborted) return;
        localBuffers.rmbgAlpha = rmbgAlpha;
        setMaskBuffers({ ...localBuffers });
        setSegStage("combined-ready");
      })
      .catch((err) => {
        clearFastTimer();
        if (signal.aborted) return;
        if (localBuffers.mpAlpha || localBuffers.modnetAlpha) {
          setSegStage("combined-ready");
        } else {
          setSegStage("error");
          setSegError(
            err instanceof Error ? err.message : "Background removal failed."
          );
        }
      });

    await Promise.all([mpPromise, modnetPromise, rmbgPromise]);
    clearFastTimer();
    if (signal.aborted) return;
    segRunningRef.current = false;

    if (localBuffers.mpAlpha || localBuffers.modnetAlpha || localBuffers.rmbgAlpha) {
      setSegStage("combined-ready");
    } else {
      setSegStage("error");
      setSegError((prev) => prev ?? "Could not segment background automatically.");
    }
  }, []);

  // Load a new portrait (from file, camera, or sample)
  const loadNewPortrait = useCallback(
    async (src: string, isObjectUrl = false) => {
      try {
        const rawImg = await loadImageElement(src);
        const img = await normalizePortraitImage(rawImg);

        if (activeObjectUrlRef.current && activeObjectUrlRef.current !== img.src) {
          URL.revokeObjectURL(activeObjectUrlRef.current);
          activeObjectUrlRef.current = null;
        }
        if (isObjectUrl) {
          if (img === rawImg) {
            // Keep the active object URL alive while sourceImg points to it
            activeObjectUrlRef.current = src;
          } else {
            URL.revokeObjectURL(src);
          }
        }

        // Prepare fresh brush & skin-retouch canvases matching 768px matte resolution
        const maxDim = 768;
        const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
        const bw = Math.max(64, Math.round(img.naturalWidth * scale));
        const bh = Math.max(64, Math.round(img.naturalHeight * scale));
        const bCanvas = document.createElement("canvas");
        bCanvas.width = bw;
        bCanvas.height = bh;
        brushMaskCanvasRef.current = bCanvas;

        const rCanvas = document.createElement("canvas");
        rCanvas.width = bw;
        rCanvas.height = bh;
        retouchCanvasRef.current = rCanvas;
        suitMaskMapRef.current.clear();
        setActiveSuitMaskCanvas(null);
        touchUpHistoryRef.current = [];
        setCanUndoTouchUp(false);

        userToggledBgRef.current = false;
        setManualCropActive(false);
        setSourceImg(img);
        setActiveStep("crop");
        setCompletedSteps(new Set());
        setLandmarks(null);
        setMatteResult(null);
        setMaskBuffers(null);
        setSegStage("idle");
        setSegError(null);
        setTransform({
          zoom: 1.05,
          offsetX: 0,
          offsetY: 0.02,
          rotationDeg: 0,
          showBiometricGuides: false,
        });
        setBgRemove({
          enabled: false,
          sensitivity: 50,
          feather: 1,
          brushMode: "none",
          brushSize: 18,
          maskVersion: 0,
        });
        setBgColor({
          color: "#FFFFFF",
          brightness: 2,
          contrast: 2,
          warmth: 0,
          faceSmooth: 0,
          faceGlow: 0,
          ultraHd: 0,
        });
        setClothes({
          attireId: "none",
          offsetX: 0,
          offsetY: 0,
          scale: 1.0,
          widthScale: 1.0,
          heightScale: 1.0,
          rotationDeg: 0,
          brightness: 0,
          opacity: 1.0,
        });

        // Paint the newly selected photo first before running biometric alignment & segmentation
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => window.setTimeout(resolve, 0))
        );
        void runTriModelSegmentation(img);
        await analyzeAndAlignPhoto(img, activeStandard);
      } catch (err) {
        console.error(err);
      }
    },
    [activeStandard, analyzeAndAlignPhoto, runTriModelSegmentation]
  );

  // Fuse matte immediately once fast/MODNet is ready (<1s), then silently refine when RMBG-1.4 arrives
  useEffect(() => {
    if (!sourceImg || !maskBuffers) return;
    if (
      segStage !== "fast-ready" &&
      segStage !== "modnet-ready" &&
      segStage !== "combined-ready" &&
      segStage !== "error"
    ) {
      return;
    }
    if (!maskBuffers.mpAlpha && !maskBuffers.modnetAlpha && !maskBuffers.rmbgAlpha) {
      return;
    }
    const res = fuseTriModelMattes(
      sourceImg,
      maskBuffers,
      bgRemove.sensitivity,
      bgRemove.feather
    );
    setMatteResult(res);
  }, [sourceImg, maskBuffers, segStage, bgRemove.sensitivity, bgRemove.feather]);

  const getOrCreateSuitMask = useCallback(
    (attireId: string, sprite: HTMLCanvasElement): HTMLCanvasElement => {
      const existing = suitMaskMapRef.current.get(attireId);
      if (
        existing &&
        existing.width === sprite.width &&
        existing.height === sprite.height
      ) {
        return existing;
      }
      const canvas = document.createElement("canvas");
      canvas.width = sprite.width;
      canvas.height = sprite.height;
      suitMaskMapRef.current.set(attireId, canvas);
      return canvas;
    },
    []
  );

  // Load & extract formal attire sprite when selected
  useEffect(() => {
    const option = ATTIRE_CATALOG.find((a) => a.id === clothes.attireId);
    if (!option || !option.imageUrl) {
      setAttireSprite(null);
      setActiveSuitMaskCanvas(null);
      return;
    }

    const cached = attireCacheRef.current.get(option.id);
    if (cached) {
      setAttireSprite(cached);
      setActiveSuitMaskCanvas(getOrCreateSuitMask(option.id, cached));
      return;
    }

    let cancelled = false;
    loadImageElement(option.imageUrl)
      .then((img) => {
        if (cancelled) return;
        const sprite = extractAttireSprite(img, option);
        attireCacheRef.current.set(option.id, sprite);
        setAttireSprite(sprite);
        setActiveSuitMaskCanvas(getOrCreateSuitMask(option.id, sprite));
      })
      .catch((err) => console.error("Attire load failed:", err));

    return () => {
      cancelled = true;
    };
  }, [clothes.attireId, getOrCreateSuitMask]);

  // Step transition helper: automatically enables BG removal when entering step 2+
  const goToStep = (nextStep: StudioStep) => {
    setCompletedSteps((prev) => {
      const next = new Set(prev);
      next.add(activeStep);
      return next;
    });
    if (nextStep !== "crop") {
      setManualCropActive(false);
    }
    if (nextStep !== "crop" && !userToggledBgRef.current) {
      setBgRemove((prev) => (prev.enabled ? prev : { ...prev, enabled: true }));
    }
    if (nextStep === "clothes") {
      setSuitHandlesVisible(true);
    }
    if (nextStep === "print") {
      setBgRemove((prev) =>
        prev.brushMode !== "none" ? { ...prev, brushMode: "none" } : prev
      );
    }
    setActiveStep(nextStep);
  };

  const handleReorientSource = useCallback(
    async (op: "cw" | "ccw" | "flip") => {
      if (!sourceImg) return;
      const w = sourceImg.naturalWidth;
      const h = sourceImg.naturalHeight;
      const canvas = document.createElement("canvas");
      canvas.width = op === "flip" ? w : h;
      canvas.height = op === "flip" ? h : w;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";
      ctx.save();
      if (op === "flip") {
        ctx.translate(w, 0);
        ctx.scale(-1, 1);
        ctx.drawImage(sourceImg, 0, 0);
      } else {
        ctx.translate(canvas.width * 0.5, canvas.height * 0.5);
        ctx.rotate(op === "cw" ? Math.PI * 0.5 : -Math.PI * 0.5);
        ctx.drawImage(sourceImg, -w * 0.5, -h * 0.5);
      }
      ctx.restore();

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob(resolve, "image/jpeg", 0.95)
      );
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      await loadNewPortrait(url, true);
    },
    [sourceImg, loadNewPortrait]
  );

  const handleApplyManualCrop = (
    rect: ManualCropRect,
    freeAspectRatio?: number
  ) => {
    if (!sourceImg) return;
    let targetStd = activeStandard;

    if (typeof freeAspectRatio === "number" && Number.isFinite(freeAspectRatio) && freeAspectRatio > 0) {
      const targetH = Math.max(25, Math.min(100, activeStandard.heightMm));
      const targetW = Math.max(15, Math.min(120, Math.round(targetH * freeAspectRatio)));
      setSelectedStandardId("custom");
      setCustomMm({ width: targetW, height: targetH });
      targetStd = {
        ...activeStandard,
        id: "custom",
        country: "Custom",
        documentName: `Custom (${targetW}×${targetH} mm)`,
        widthMm: targetW,
        heightMm: targetH,
      };
    }

    setTransform(
      cropRectToTransform(
        sourceImg.naturalWidth,
        sourceImg.naturalHeight,
        targetStd,
        rect,
        transform.rotationDeg,
        transform.showBiometricGuides
      )
    );
    setManualCropActive(false);
  };

  const handleSelectStandard = (id: string) => {
    setSelectedStandardId(id);
    const std =
      id === "custom"
        ? activeStandard
        : PASSPORT_STANDARDS.find((s) => s.id === id) ?? activeStandard;
    if (sourceImg && landmarks) {
      setTransform(
        computeAutoAlignTransform(
          sourceImg.naturalWidth,
          sourceImg.naturalHeight,
          std,
          landmarks
        )
      );
    }
  };

  const handleBrushStrokeStart = () => {
    const bCanvas = brushMaskCanvasRef.current;
    const rCanvas = retouchCanvasRef.current;
    if (!bCanvas || !rCanvas) return;
    const bCtx = bCanvas.getContext("2d", { willReadFrequently: true })!;
    const rCtx = rCanvas.getContext("2d", { willReadFrequently: true })!;
    let suitId: string | undefined;
    let suitMask: ImageData | undefined;
    if (clothes.attireId !== "none" && activeSuitMaskCanvas) {
      const sCtx = activeSuitMaskCanvas.getContext("2d", {
        willReadFrequently: true,
      });
      if (sCtx) {
        suitId = clothes.attireId;
        suitMask = sCtx.getImageData(
          0,
          0,
          activeSuitMaskCanvas.width,
          activeSuitMaskCanvas.height
        );
      }
    }
    const snap = {
      mask: bCtx.getImageData(0, 0, bCanvas.width, bCanvas.height),
      retouch: rCtx.getImageData(0, 0, rCanvas.width, rCanvas.height),
      suitId,
      suitMask,
    };
    const next = [...touchUpHistoryRef.current, snap];
    if (next.length > 20) next.shift();
    touchUpHistoryRef.current = next;
    setCanUndoTouchUp(true);
  };

  const handleUndoTouchUp = () => {
    const bCanvas = brushMaskCanvasRef.current;
    const rCanvas = retouchCanvasRef.current;
    const stack = touchUpHistoryRef.current;
    if (!bCanvas || !rCanvas || stack.length === 0) return;
    const last = stack.pop()!;
    bCanvas.getContext("2d")!.putImageData(last.mask, 0, 0);
    rCanvas.getContext("2d")!.putImageData(last.retouch, 0, 0);
    if (last.suitId && last.suitMask) {
      const sCanvas = suitMaskMapRef.current.get(last.suitId);
      if (
        sCanvas &&
        sCanvas.width === last.suitMask.width &&
        sCanvas.height === last.suitMask.height
      ) {
        sCanvas.getContext("2d")!.putImageData(last.suitMask, 0, 0);
      }
    }
    setCanUndoTouchUp(stack.length > 0);
    setBgRemove((prev) => ({ ...prev, maskVersion: prev.maskVersion + 1 }));
  };

  const handleClearSuitCut = () => {
    if (!activeSuitMaskCanvas) return;
    handleBrushStrokeStart();
    activeSuitMaskCanvas
      .getContext("2d")
      ?.clearRect(0, 0, activeSuitMaskCanvas.width, activeSuitMaskCanvas.height);
    setBgRemove((prev) => ({ ...prev, maskVersion: prev.maskVersion + 1 }));
  };

  const handleResetBrush = () => {
    const bCanvas = brushMaskCanvasRef.current;
    const rCanvas = retouchCanvasRef.current;
    if (bCanvas) {
      bCanvas.getContext("2d")!.clearRect(0, 0, bCanvas.width, bCanvas.height);
    }
    if (rCanvas) {
      rCanvas.getContext("2d")!.clearRect(0, 0, rCanvas.width, rCanvas.height);
    }
    suitMaskMapRef.current.forEach((canvas) => {
      canvas.getContext("2d")?.clearRect(0, 0, canvas.width, canvas.height);
    });
    touchUpHistoryRef.current = [];
    setCanUndoTouchUp(false);
    setBgRemove((prev) => ({ ...prev, maskVersion: prev.maskVersion + 1 }));
  };

  const handleExportSingle = () => {
    if (!sourceImg) return;
    setIsExporting(true);
    try {
      const outW = mmToPixels(activeStandard.widthMm, printSettings.dpi);
      const outH = mmToPixels(activeStandard.heightMm, printSettings.dpi);
      const exportCanvas = document.createElement("canvas");

      renderPassportComposite({
        targetCanvas: exportCanvas,
        sourceImg,
        matteCanvas: matteResult?.maskCanvas ?? null,
        decontaminatedCanvas: matteResult?.decontaminatedCanvas ?? null,
        brushMaskCanvas: brushMaskCanvasRef.current,
        ultraHdSourceCanvas,
        ultraHdDecontaminatedCanvas,
        smoothedSubjectCanvas,
        retouchCanvas: retouchCanvasRef.current,
        suitMaskCanvas: activeSuitMaskCanvas,
        attireSprite,
        attireOption: activeAttireOption,
        standard: activeStandard,
        landmarks,
        transform,
        bgRemove,
        bgColor,
        clothes,
        outputWidth: outW,
        outputHeight: outH,
      });

      const ext = printSettings.format === "image/png" ? "png" : "jpg";
      const dataUrl = exportCanvas.toDataURL(
        printSettings.format,
        printSettings.jpegQuality
      );
      const link = document.createElement("a");
      link.download = `passport-${activeStandard.id}-${printSettings.dpi}dpi.${ext}`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportSheet = () => {
    if (!sourceImg) return;
    setIsExporting(true);
    try {
      const singleW = mmToPixels(activeStandard.widthMm, printSettings.dpi);
      const singleH = mmToPixels(activeStandard.heightMm, printSettings.dpi);
      const singleCanvas = document.createElement("canvas");

      renderPassportComposite({
        targetCanvas: singleCanvas,
        sourceImg,
        matteCanvas: matteResult?.maskCanvas ?? null,
        decontaminatedCanvas: matteResult?.decontaminatedCanvas ?? null,
        brushMaskCanvas: brushMaskCanvasRef.current,
        ultraHdSourceCanvas,
        ultraHdDecontaminatedCanvas,
        smoothedSubjectCanvas,
        retouchCanvas: retouchCanvasRef.current,
        suitMaskCanvas: activeSuitMaskCanvas,
        attireSprite,
        attireOption: activeAttireOption,
        standard: activeStandard,
        landmarks,
        transform,
        bgRemove,
        bgColor,
        clothes,
        outputWidth: singleW,
        outputHeight: singleH,
      });

      const sheetCanvas = document.createElement("canvas");
      renderPrintSheet(
        sheetCanvas,
        singleCanvas,
        activeStandard,
        activePaper,
        printSettings,
        printSettings.dpi
      );

      const ext = printSettings.format === "image/png" ? "png" : "jpg";
      const dataUrl = sheetCanvas.toDataURL(
        printSettings.format,
        printSettings.jpegQuality
      );
      const link = document.createElement("a");
      link.download = `passport-sheet-${activePaper.id}-${printSettings.dpi}dpi.${ext}`;
      link.href = dataUrl;
      link.click();
    } finally {
      setIsExporting(false);
    }
  };

  // Cleanup blob URL when print fallback modal closes
  useEffect(() => {
    return () => {
      if (printModal?.blobUrl) {
        URL.revokeObjectURL(printModal.blobUrl);
      }
    };
  }, [printModal]);

  // Trigger synchronous native browser print on high-res canvas with iframe-sandbox fallback
  const handlePrintNow = () => {
    if (!sourceImg) return;
    setIsPrinting(true);

    try {
      const printDpi = Math.min(300, printSettings.dpi);
      const singleW = mmToPixels(activeStandard.widthMm, printDpi);
      const singleH = mmToPixels(activeStandard.heightMm, printDpi);
      const singleCanvas = document.createElement("canvas");

      renderPassportComposite({
        targetCanvas: singleCanvas,
        sourceImg,
        matteCanvas: matteResult?.maskCanvas ?? null,
        decontaminatedCanvas: matteResult?.decontaminatedCanvas ?? null,
        brushMaskCanvas: brushMaskCanvasRef.current,
        ultraHdSourceCanvas,
        ultraHdDecontaminatedCanvas,
        smoothedSubjectCanvas,
        retouchCanvas: retouchCanvasRef.current,
        suitMaskCanvas: activeSuitMaskCanvas,
        attireSprite,
        attireOption: activeAttireOption,
        standard: activeStandard,
        landmarks,
        transform,
        bgRemove,
        bgColor,
        clothes,
        outputWidth: singleW,
        outputHeight: singleH,
      });

      let targetCanvas = singleCanvas;
      let widthMm = activeStandard.widthMm;
      let heightMm = activeStandard.heightMm;
      let filename = `passport-${activeStandard.id}-${printDpi}dpi.png`;
      let label = `${activeStandard.country} (${activeStandard.widthMm}×${activeStandard.heightMm} mm)`;

      if (printSettings.previewMode === "sheet") {
        const sheetCanvas = document.createElement("canvas");
        const layout = renderPrintSheet(
          sheetCanvas,
          singleCanvas,
          activeStandard,
          activePaper,
          printSettings,
          printDpi
        );
        targetCanvas = sheetCanvas;
        widthMm = layout.paperWidthMm;
        heightMm = layout.paperHeightMm;
        filename = `passport-sheet-${activePaper.id}-${printDpi}dpi.png`;
        label = `${activePaper.label} Print Sheet (${layout.usedCopies} photos)`;
      }

      // 1. Copy pixels synchronously into the always-mounted #direct-print-portal canvas
      const portalCanvas = printCanvasRef.current;
      if (portalCanvas) {
        portalCanvas.width = targetCanvas.width;
        portalCanvas.height = targetCanvas.height;
        portalCanvas.style.width = `${widthMm}mm`;
        portalCanvas.style.height = `${heightMm}mm`;
        const pCtx = portalCanvas.getContext("2d");
        pCtx?.drawImage(targetCanvas, 0, 0);
      }

      // 2. Synchronously inject exact physical @page dimensions
      let styleEl = document.getElementById("dynamic-print-page") as HTMLStyleElement | null;
      if (!styleEl) {
        styleEl = document.createElement("style");
        styleEl.id = "dynamic-print-page";
        document.head.appendChild(styleEl);
      }
      styleEl.textContent = `@page { size: ${widthMm}mm ${heightMm}mm; margin: 0; }`;

      // 3. Call window.print() synchronously inside user gesture while detecting sandbox suppression
      let printDialogOpened = false;
      const onBeforePrint = () => {
        printDialogOpened = true;
      };
      const onAfterPrint = () => {
        setIsPrinting(false);
        window.removeEventListener("beforeprint", onBeforePrint);
        window.removeEventListener("afterprint", onAfterPrint);
      };
      window.addEventListener("beforeprint", onBeforePrint);
      window.addEventListener("afterprint", onAfterPrint);

      const t0 = performance.now();
      window.print();
      const elapsed = performance.now() - t0;

      // If embedded preview iframe sandbox blocked window.print() (returned immediately without beforeprint),
      // present a crisp ready-to-print modal with direct new-tab printable link & download
      if (!printDialogOpened && elapsed < 120) {
        window.removeEventListener("beforeprint", onBeforePrint);
        window.removeEventListener("afterprint", onAfterPrint);
        setIsPrinting(false);
        targetCanvas.toBlob((blob) => {
          if (!blob) return;
          const blobUrl = URL.createObjectURL(blob);
          setPrintModal({ blobUrl, filename, label, widthMm, heightMm });
        }, "image/png");
      } else {
        window.setTimeout(() => {
          setIsPrinting(false);
          window.removeEventListener("beforeprint", onBeforePrint);
        }, 600);
      }
    } catch (err) {
      console.error("Direct print failed:", err);
      setIsPrinting(false);
    }
  };

  const currentStepIdx = STEPS.findIndex((s) => s.id === activeStep);
  const prevStep = currentStepIdx > 0 ? STEPS[currentStepIdx - 1] : null;
  const nextStep =
    currentStepIdx < STEPS.length - 1 ? STEPS[currentStepIdx + 1] : null;

  return (
    <>
      <div className="no-print-shell min-h-screen flex flex-col bg-[#F7F8FA] text-[#0F172A]">
      <Header
        hasPhoto={!!sourceImg}
        onResetToUpload={() => setSourceImg(null)}
        onTriggerUpload={() => hiddenFileInputRef.current?.click()}
      />

      {/* Global hidden file input for header "New Photo / Upload Photo" button */}
      <input
        ref={hiddenFileInputRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            const url = URL.createObjectURL(file);
            loadNewPortrait(url, true);
            e.target.value = "";
          }
        }}
      />

      {/* Stepper Rail shown only when a photo is active */}
      {sourceImg && (
        <StepRail
          activeStep={activeStep}
          completedSteps={completedSteps}
          onSelectStep={goToStep}
        />
      )}

      <main className="flex-1">
        {!sourceImg ? (
          <UploadScreen
            selectedStandardId={selectedStandardId}
            onSelectStandard={setSelectedStandardId}
            onFileSelected={(file) => {
              const url = URL.createObjectURL(file);
              loadNewPortrait(url, true);
            }}
            onSampleSelected={(url) => loadNewPortrait(url, false)}
            onOpenCamera={() => setCameraOpen(true)}
          />
        ) : (
          <section
            id="studio-workspace"
            className="max-w-5xl mx-auto px-2 sm:px-4 py-1.5 sm:py-3"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-2.5 lg:gap-4 items-start">
              {/* Left / Top Preview Stage + Next/Back Buttons directly below preview */}
              <div className="lg:col-span-5 space-y-2">
                <StudioPreview
                  activeStep={activeStep}
                  sourceImg={sourceImg}
                  matteCanvas={matteResult?.maskCanvas ?? null}
                  decontaminatedCanvas={matteResult?.decontaminatedCanvas ?? null}
                  brushMaskCanvas={brushMaskCanvasRef.current}
                  ultraHdSourceCanvas={ultraHdSourceCanvas}
                  ultraHdDecontaminatedCanvas={ultraHdDecontaminatedCanvas}
                  smoothedSubjectCanvas={smoothedSubjectCanvas}
                  retouchCanvas={retouchCanvasRef.current}
                  suitMaskCanvas={activeSuitMaskCanvas}
                  attireSprite={attireSprite}
                  attireOption={activeAttireOption}
                  standard={activeStandard}
                  paper={activePaper}
                  landmarks={landmarks}
                  transform={transform}
                  bgRemove={bgRemove}
                  bgColor={bgColor}
                  clothes={clothes}
                  printSettings={printSettings}
                  segStage={segStage}
                  isAnalyzing={isAnalyzing}
                  suitHandlesVisible={suitHandlesVisible}
                  canUndoTouchUp={canUndoTouchUp}
                  onChangeSuitHandlesVisible={setSuitHandlesVisible}
                  onUpdateTransform={(patch) =>
                    setTransform((prev) => ({ ...prev, ...patch }))
                  }
                  onUpdateBgRemove={(patch) => {
                    if (patch.brushMode === "none" && activeStep === "clothes") {
                      setSuitHandlesVisible(true);
                    }
                    setBgRemove((prev) => ({ ...prev, ...patch }));
                  }}
                  onUpdateBgColor={(patch) =>
                    setBgColor((prev) => ({ ...prev, ...patch }))
                  }
                  onUpdateClothes={(patch) =>
                    setClothes((prev) => ({ ...prev, ...patch }))
                  }
                  onBrushStrokeStart={handleBrushStrokeStart}
                  onBrushStrokeEnd={() =>
                    setBgRemove((prev) => ({
                      ...prev,
                      maskVersion: prev.maskVersion + 1,
                    }))
                  }
                  onUndoTouchUp={handleUndoTouchUp}
                  onResetBrush={handleResetBrush}
                  isExporting={isExporting}
                  onDownloadSingle={handleExportSingle}
                  manualCropActive={manualCropActive}
                  onToggleManualCrop={() => setManualCropActive((v) => !v)}
                  onApplyManualCrop={handleApplyManualCrop}
                />

                {/* Back & Next Step Navigation right below photo preview */}
                <div className="bg-white border border-slate-200 rounded-xl p-1.5 flex items-center justify-between gap-2 print:hidden">
                  {prevStep ? (
                    <button
                      type="button"
                      onClick={() => goToStep(prevStep.id)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[34px] bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg transition-colors"
                    >
                      <ArrowLeft className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Back: {prevStep.shortLabel}</span>
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setSourceImg(null)}
                      className="inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[34px] bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-medium rounded-lg transition-colors"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>Change</span>
                    </button>
                  )}

                  {nextStep && (
                    <button
                      type="button"
                      onClick={() => goToStep(nextStep.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 px-3 py-1.5 min-h-[34px] bg-pix-500 hover:bg-pix-600 text-white text-xs font-semibold rounded-lg transition-colors"
                    >
                      <span>Next: {nextStep.fullLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    </button>
                  )}
                </div>
              </div>

              {/* Right / Bottom Focused Step Control Panel (ONLY active step open) */}
              <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-2.5 sm:p-4 space-y-2.5 print:hidden">
                {activeStep === "crop" && (
                  <StepCrop
                    selectedStandardId={selectedStandardId}
                    customMm={customMm}
                    standard={activeStandard}
                    transform={transform}
                    landmarks={landmarks}
                    isAnalyzing={isAnalyzing}
                    analysisError={analysisError}
                    manualCropActive={manualCropActive}
                    onSelectStandard={handleSelectStandard}
                    onChangeCustomMm={setCustomMm}
                    onUpdateTransform={(patch) =>
                      setTransform((prev) => ({ ...prev, ...patch }))
                    }
                    onToggleManualCrop={() => setManualCropActive((v) => !v)}
                    onRotateQuarter={(dir) =>
                      void handleReorientSource(dir === 1 ? "cw" : "ccw")
                    }
                    onFlipHorizontal={() => void handleReorientSource("flip")}
                    onAutoAlign={() => {
                      setManualCropActive(false);
                      if (landmarks) {
                        setTransform(
                          computeAutoAlignTransform(
                            sourceImg.naturalWidth,
                            sourceImg.naturalHeight,
                            activeStandard,
                            landmarks
                          )
                        );
                      } else {
                        analyzeAndAlignPhoto(sourceImg, activeStandard);
                      }
                    }}
                    onResetCrop={() => {
                      setManualCropActive(false);
                      setTransform({
                        zoom: 1.0,
                        offsetX: 0,
                        offsetY: 0,
                        rotationDeg: 0,
                        showBiometricGuides: false,
                      });
                    }}
                  />
                )}

                {activeStep === "bg-remove" && (
                  <StepBgRemove
                    bgRemove={bgRemove}
                    segError={segError}
                    onUpdateBgRemove={(patch) =>
                      setBgRemove((prev) => ({ ...prev, ...patch }))
                    }
                  />
                )}

                {activeStep === "bg-color" && (
                  <StepBgColor
                    bgColor={bgColor}
                    bgRemoveEnabled={bgRemove.enabled}
                    onEnableBgRemove={() => {
                      userToggledBgRef.current = true;
                      setBgRemove((prev) => ({ ...prev, enabled: true }));
                    }}
                    onUpdateBgColor={(patch) =>
                      setBgColor((prev) => ({ ...prev, ...patch }))
                    }
                  />
                )}

                {activeStep === "clothes" && (
                  <StepClothes
                    clothes={clothes}
                    brushMode={bgRemove.brushMode}
                    suitHandlesVisible={suitHandlesVisible}
                    onToggleSuitHandles={() =>
                      setSuitHandlesVisible((prev) => {
                        const next = !prev;
                        if (next) {
                          setBgRemove((b) =>
                            b.brushMode !== "none" ? { ...b, brushMode: "none" } : b
                          );
                        }
                        return next;
                      })
                    }
                    onUpdateClothes={(patch) => {
                      if (patch.attireId && patch.attireId !== "none") {
                        setSuitHandlesVisible(true);
                        setBgRemove((prev) =>
                          prev.brushMode !== "none"
                            ? { ...prev, brushMode: "none" }
                            : prev
                        );
                      } else if (patch.attireId === "none") {
                        setBgRemove((prev) =>
                          prev.brushMode === "cut-suit" ||
                          prev.brushMode === "restore-suit"
                            ? { ...prev, brushMode: "none" }
                            : prev
                        );
                      }
                      setClothes((prev) => ({ ...prev, ...patch }));
                    }}
                    onSelectBrushMode={(mode) => {
                      if (mode === "none") {
                        setSuitHandlesVisible(true);
                      }
                      setBgRemove((prev) => ({ ...prev, brushMode: mode }));
                    }}
                    onClearSuitCut={handleClearSuitCut}
                    onResetClothesFit={() =>
                      setClothes((prev) => ({
                        ...prev,
                        offsetX: 0,
                        offsetY: 0,
                        scale: 1.0,
                        widthScale: 1.0,
                        heightScale: 1.0,
                        rotationDeg: 0,
                        brightness: 0,
                        opacity: 1.0,
                      }))
                    }
                  />
                )}

                {activeStep === "print" && (
                  <StepPrint
                    standard={activeStandard}
                    paper={activePaper}
                    printSettings={printSettings}
                    isExporting={isExporting}
                    isPrinting={isPrinting}
                    onUpdatePrint={(patch) =>
                      setPrintSettings((prev) => ({ ...prev, ...patch }))
                    }
                    onDownloadSingle={handleExportSingle}
                    onDownloadSheet={handleExportSheet}
                    onPrintNow={handlePrintNow}
                  />
                )}
              </div>
            </div>
          </section>
        )}
      </main>

      <footer className="bg-white border-t border-slate-200 py-1.5 px-3 text-[10px] text-slate-500 print:hidden">
        <div className="max-w-5xl mx-auto flex items-center justify-between gap-2">
          <p className="font-medium text-slate-700">SonuPix</p>
          <p>300 &amp; 600 DPI</p>
        </div>
      </footer>

      <CameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCapture={(dataUrl) => loadNewPortrait(dataUrl, false)}
      />

      {/* Fallback Printable Sheet Modal when an embedded preview iframe blocks window.print() */}
      {printModal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/60 backdrop-blur-xs flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Printable Passport Sheet"
        >
          <div className="bg-white border border-slate-200 rounded-2xl max-w-lg w-full p-5 space-y-4 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="font-display text-base font-semibold text-slate-900">
                  Print Sheet Ready
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  {printModal.label} · {printModal.widthMm} × {printModal.heightMm} mm
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPrintModal(null)}
                aria-label="Close print preview"
                className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="bg-slate-100 rounded-xl p-3 flex items-center justify-center max-h-[340px] overflow-hidden">
              <img
                src={printModal.blobUrl}
                alt={printModal.label}
                className="max-h-[310px] w-auto h-auto rounded border border-slate-300 shadow-sm bg-white"
              />
            </div>

            <p className="text-xs text-slate-600">
              Preview iframe blocks native printer dialogs directly. Open the sheet in a browser tab to print immediately, or download it at 300 DPI.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <a
                href={printModal.blobUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-slate-900 text-white text-sm font-semibold rounded-xl hover:bg-slate-800 transition-colors"
              >
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Open &amp; Print in Tab</span>
              </a>
              <a
                href={printModal.blobUrl}
                download={printModal.filename}
                className="inline-flex items-center justify-center gap-2 min-h-[44px] px-4 py-2.5 bg-pix-500 text-white text-sm font-semibold rounded-xl hover:bg-pix-600 transition-colors"
              >
                <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Download Sheet</span>
              </a>
            </div>
          </div>
        </div>
      )}
      </div>

      {/* Dedicated always-mounted high-res print canvas portal (hidden on screen, sole output in @media print) */}
      <div id="direct-print-portal" aria-hidden="true">
        <canvas ref={printCanvasRef} />
      </div>
    </>
  );
}
