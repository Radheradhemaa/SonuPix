import { FilesetResolver, ImageSegmenter } from "@mediapipe/tasks-vision";
import { enqueueMediaPipeInit } from "./mediapipeQueue";

let segmenterPromise: Promise<ImageSegmenter> | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = window.setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms
    );
    promise.then(
      (val) => {
        window.clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        window.clearTimeout(timer);
        reject(err);
      }
    );
  });
}

async function getSegmenter(): Promise<ImageSegmenter> {
  if (segmenterPromise) return segmenterPromise;

  segmenterPromise = withTimeout(
    enqueueMediaPipeInit(async () => {
      const vision = await FilesetResolver.forVisionTasks("/mediapipe/wasm");
      // CPU XNNPACK SIMD avoids 300-800ms WebGL shader warmup & mobile WebGL hangs on single still photos
      try {
        return await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/models/selfie_segmenter.tflite",
            delegate: "CPU",
          },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      } catch {
        return await ImageSegmenter.createFromOptions(vision, {
          baseOptions: {
            modelAssetPath: "/models/selfie_segmenter.tflite",
            delegate: "GPU",
          },
          runningMode: "IMAGE",
          outputConfidenceMasks: true,
          outputCategoryMask: false,
        });
      }
    }),
    15000,
    "MediaPipe segmenter init"
  ).catch((err) => {
    segmenterPromise = null;
    throw err;
  });

  return segmenterPromise;
}

export async function warmupMediaPipeSegmenter(): Promise<void> {
  await getSegmenter().catch(() => undefined);
}

export interface MediaPipeMaskResult {
  width: number;
  height: number;
  /** 0..255 foreground confidence per pixel */
  alpha: Uint8ClampedArray;
}

let cachedMpMask: {
  img: HTMLImageElement;
  width: number;
  height: number;
  alpha: Uint8ClampedArray;
} | null = null;

let inflightMpTask: {
  img: HTMLImageElement;
  promise: Promise<{ width: number; height: number; alpha: Uint8ClampedArray }>;
} | null = null;

function resampleAlphaBilinear(
  src: Uint8ClampedArray,
  sw: number,
  sh: number,
  tw: number,
  th: number
): Uint8ClampedArray {
  if (sw === tw && sh === th) return new Uint8ClampedArray(src);
  const out = new Uint8ClampedArray(tw * th);
  for (let y = 0; y < th; y++) {
    const sy = Math.min(sh - 1, Math.max(0, (y / Math.max(1, th - 1)) * (sh - 1)));
    const y0 = Math.floor(sy);
    const y1 = Math.min(sh - 1, y0 + 1);
    const fy = sy - y0;
    for (let x = 0; x < tw; x++) {
      const sx = Math.min(sw - 1, Math.max(0, (x / Math.max(1, tw - 1)) * (sw - 1)));
      const x0 = Math.floor(sx);
      const x1 = Math.min(sw - 1, x0 + 1);
      const fx = sx - x0;
      const v00 = src[y0 * sw + x0] ?? 0;
      const v10 = src[y0 * sw + x1] ?? 0;
      const v01 = src[y1 * sw + x0] ?? 0;
      const v11 = src[y1 * sw + x1] ?? 0;
      out[y * tw + x] = Math.round(
        (v00 * (1 - fx) + v10 * fx) * (1 - fy) + (v01 * (1 - fx) + v11 * fx) * fy
      );
    }
  }
  return out;
}

/**
 * Runs MediaPipe Selfie Segmentation locally in browser (<150ms) with per-image deduplication.
 * Outputs a smooth 0..255 foreground confidence mask.
 */
export async function runMediaPipeSelfieSegmentation(
  sourceImg: HTMLImageElement,
  targetW: number,
  targetH: number
): Promise<MediaPipeMaskResult> {
  if (!sourceImg.naturalWidth || !sourceImg.naturalHeight) {
    throw new Error("Portrait image is not ready for segmentation.");
  }

  if (cachedMpMask && cachedMpMask.img === sourceImg) {
    return {
      width: targetW,
      height: targetH,
      alpha: resampleAlphaBilinear(
        cachedMpMask.alpha,
        cachedMpMask.width,
        cachedMpMask.height,
        targetW,
        targetH
      ),
    };
  }

  let basePromise: Promise<{ width: number; height: number; alpha: Uint8ClampedArray }>;
  if (inflightMpTask && inflightMpTask.img === sourceImg) {
    basePromise = inflightMpTask.promise;
  } else {
    basePromise = (async () => {
      // Selfie segmenter operates internally at 256x256; 384px max keeps rasterization ultra-fast
      const segScale = Math.min(
        1,
        384 / Math.max(sourceImg.naturalWidth, sourceImg.naturalHeight)
      );
      const sw = Math.max(64, Math.round(sourceImg.naturalWidth * segScale));
      const sh = Math.max(64, Math.round(sourceImg.naturalHeight * segScale));

      const tmpCanvas = document.createElement("canvas");
      tmpCanvas.width = sw;
      tmpCanvas.height = sh;
      const ctx = tmpCanvas.getContext("2d")!;
      ctx.drawImage(sourceImg, 0, 0, sw, sh);

      const executeSegment = async () => {
        const segmenter = await getSegmenter();
        const result = segmenter.segment(tmpCanvas);
        const masks = result.confidenceMasks;
        if (!masks || masks.length === 0) {
          result.close();
          throw new Error("MediaPipe returned no confidence masks.");
        }

        // Selfie segmenter outputs either 1 mask (foreground) or 2 masks [bg, fg]
        const fgMask = masks.length > 1 ? masks[1] : masks[0];
        const mw = fgMask.width || sw;
        const mh = fgMask.height || sh;
        const floatData = fgMask.getAsFloat32Array();
        const rawAlpha = new Uint8ClampedArray(mw * mh);
        let maxVal = 0;
        for (let i = 0; i < rawAlpha.length; i++) {
          const v = floatData[i] ?? 0;
          const b = Math.max(0, Math.min(255, Math.round(v * 255)));
          rawAlpha[i] = b;
          if (b > maxVal) maxVal = b;
        }
        result.close();
        if (maxVal === 0) {
          throw new Error("MediaPipe returned an empty foreground mask.");
        }
        return { width: mw, height: mh, alpha: rawAlpha };
      };

      let segOutput: { width: number; height: number; alpha: Uint8ClampedArray };
      try {
        segOutput = await executeSegment();
      } catch {
        // Recover cleanly from transient WASM session failures
        segmenterPromise = null;
        segOutput = await executeSegment();
      }

      const entry = {
        img: sourceImg,
        width: segOutput.width,
        height: segOutput.height,
        alpha: segOutput.alpha,
      };
      cachedMpMask = entry;
      return entry;
    })().finally(() => {
      if (inflightMpTask?.img === sourceImg) {
        inflightMpTask = null;
      }
    });

    inflightMpTask = { img: sourceImg, promise: basePromise };
  }

  const base = await basePromise;
  return {
    width: targetW,
    height: targetH,
    alpha: resampleAlphaBilinear(base.alpha, base.width, base.height, targetW, targetH),
  };
}
