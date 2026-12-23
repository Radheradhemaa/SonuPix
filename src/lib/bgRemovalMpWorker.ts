import { ImageSegmenter } from "@mediapipe/tasks-vision";
import mpWasmBinaryUrl from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";
import ModuleFactory from "@mediapipe/tasks-vision/vision_wasm_module_internal.js";
import mpNoSimdWasmBinaryUrl from "@mediapipe/tasks-vision/vision_wasm_nosimd_internal.wasm?url";
import NoSimdModuleFactory from "@mediapipe/tasks-vision/vision_wasm_nosimd_internal.js";
import type { TransferableMpMasks } from "./bgRemovalWorker";
import { installMediaPipeLogGuard, wrapMediaPipeModuleFactory } from "./mediapipeLogGuard";

installMediaPipeLogGuard();

const MEDIAPIPE_SELFIE_MULTICLASS_URL =
  "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite";
const LOCAL_SELFIE_SEGMENTER_URL = "/models/selfie_segmenter.tflite";

export type MpWorkerRequest =
  | { type: "preload"; id: number }
  | {
      type: "segment";
      id: number;
      bitmap?: ImageBitmap;
      rgbaBuffer?: ArrayBuffer;
      width: number;
      height: number;
    };

let segmenter: ImageSegmenter | null = null;
let loadPromise: Promise<ImageSegmenter | null> | null = null;
let offscreen: OffscreenCanvas | null = null;
let offCtx: OffscreenCanvasRenderingContext2D | null = null;

function withTimeout<T>(promise: Promise<T>, ms: number, label = "timeout"): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(label)), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e) => {
        clearTimeout(timer);
        reject(e);
      }
    );
  });
}

async function createWithWasm(
  modelAssetPath: string,
  workerCanvas: OffscreenCanvas,
  useNoSimd: boolean
): Promise<ImageSegmenter> {
  (self as unknown as { ModuleFactory?: unknown }).ModuleFactory = wrapMediaPipeModuleFactory(
    useNoSimd ? NoSimdModuleFactory : ModuleFactory
  );
  return ImageSegmenter.createFromOptions(
    {
      wasmLoaderPath: "",
      wasmBinaryPath: useNoSimd ? mpNoSimdWasmBinaryUrl : mpWasmBinaryUrl,
    },
    {
      baseOptions: {
        modelAssetPath,
        delegate: "CPU",
      },
      runningMode: "IMAGE",
      outputConfidenceMasks: true,
      outputCategoryMask: false,
      canvas: workerCanvas,
    } as any
  );
}

async function ensureSegmenterLoaded(): Promise<ImageSegmenter | null> {
  if (segmenter) return segmenter;
  if (typeof OffscreenCanvas === "undefined") {
    return null;
  }
  if (!loadPromise) {
    loadPromise = (async () => {
      const workerCanvas = new OffscreenCanvas(1, 1);
      // 1) Try remote multiclass model first (rich hair/face/body/clothes masks) with a 3.5s cap
      try {
        segmenter = await withTimeout(
          createWithWasm(MEDIAPIPE_SELFIE_MULTICLASS_URL, workerCanvas, false),
          3500,
          "MediaPipe multiclass timeout"
        );
        return segmenter;
      } catch {
        // 2) Instant fallback to bundled 244KB local selfie_segmenter.tflite (works offline & on Vercel)
        try {
          segmenter = await createWithWasm(LOCAL_SELFIE_SEGMENTER_URL, workerCanvas, false);
          return segmenter;
        } catch {
          try {
            segmenter = await createWithWasm(LOCAL_SELFIE_SEGMENTER_URL, workerCanvas, true);
            return segmenter;
          } catch (finalErr) {
            console.warn("[MediaPipe Worker] Segmenter unavailable:", finalErr);
            loadPromise = null;
            return null;
          }
        }
      }
    })();
  }
  return loadPromise;
}

const workerScope = self as unknown as {
  onmessage: ((event: MessageEvent<MpWorkerRequest>) => void) | null;
  postMessage: (message: any, transfer?: Transferable[]) => void;
};

async function warmupMpSegmenter(seg: ImageSegmenter | null): Promise<void> {
  if (!seg) return;
  try {
    const dummy = new ImageData(64, 64);
    const res = seg.segment(dummy);
    if (res && typeof res.close === "function") res.close();
  } catch {
    // ignore warmup failure
  }
}

function closeBitmap(bitmap?: ImageBitmap) {
  if (!bitmap) return;
  try {
    bitmap.close();
  } catch {
    // ignore
  }
}

workerScope.onmessage = async (event: MessageEvent<MpWorkerRequest>) => {
  const msg = event.data;
  if (!msg) return;

  if (msg.type === "preload") {
    const seg = await ensureSegmenterLoaded();
    await warmupMpSegmenter(seg);
    workerScope.postMessage({ type: "preloaded", id: msg.id, loaded: Boolean(seg) });
    return;
  }

  if (msg.type === "segment") {
    try {
      const seg = await ensureSegmenterLoaded();
      if (!seg) {
        closeBitmap(msg.bitmap);
        workerScope.postMessage({ type: "result", id: msg.id, masks: null, hasHuman: false });
        return;
      }

      const w = msg.width;
      const h = msg.height;
      let imgData: ImageData;

      if (msg.rgbaBuffer) {
        closeBitmap(msg.bitmap);
        imgData = new ImageData(new Uint8ClampedArray(msg.rgbaBuffer), w, h);
      } else if (msg.bitmap) {
        if (!offscreen) {
          offscreen = new OffscreenCanvas(w, h);
          offCtx = offscreen.getContext("2d", { willReadFrequently: true });
        } else if (offscreen.width !== w || offscreen.height !== h) {
          offscreen.width = w;
          offscreen.height = h;
        }

        if (!offCtx) {
          closeBitmap(msg.bitmap);
          workerScope.postMessage({ type: "result", id: msg.id, masks: null, hasHuman: false });
          return;
        }

        offCtx.clearRect(0, 0, w, h);
        offCtx.imageSmoothingEnabled = true;
        offCtx.imageSmoothingQuality = "high";
        offCtx.drawImage(msg.bitmap, 0, 0, w, h);
        closeBitmap(msg.bitmap);
        imgData = offCtx.getImageData(0, 0, w, h);
      } else {
        workerScope.postMessage({ type: "result", id: msg.id, masks: null, hasHuman: false });
        return;
      }

      const t0 = performance.now();
      const result = seg.segment(imgData);
      try {
        const masks = result?.confidenceMasks;
        if (!masks || masks.length === 0) {
          workerScope.postMessage({ type: "result", id: msg.id, masks: null, hasHuman: false });
          return;
        }

        const mw = masks[0].width;
        const mh = masks[0].height;
        const inferMs = Math.round(performance.now() - t0);
        let payload: TransferableMpMasks;
        let hasHuman = false;

        if (masks.length >= 5) {
          const copyBuf = (idx: number): ArrayBuffer =>
            masks[idx]
              ? new Float32Array(masks[idx].getAsFloat32Array()).buffer
              : new Float32Array(mw * mh).buffer;

          const bgArr = masks[0].getAsFloat32Array();
          let fgCount = 0;
          let samples = 0;
          for (let i = 0; i < bgArr.length; i += 4) {
            if (bgArr[i] < 0.5) fgCount++;
            samples++;
          }
          hasHuman = samples > 0 && fgCount / samples >= 0.012;

          payload = {
            width: mw,
            height: mh,
            bg: copyBuf(0),
            hair: copyBuf(1),
            bodySkin: copyBuf(2),
            faceSkin: copyBuf(3),
            clothes: copyBuf(4),
            others: masks.length > 5 ? copyBuf(5) : new Float32Array(mw * mh).buffer,
          };
        } else {
          // Single-mask fallback from local /models/selfie_segmenter.tflite
          const raw = masks[0].getAsFloat32Array();
          const len = mw * mh;
          const bg = new Float32Array(len);
          const fg = new Float32Array(len);
          let fgCount = 0;
          let samples = 0;
          for (let i = 0; i < len; i++) {
            const v = Math.max(0, Math.min(1, raw[i] ?? 0));
            fg[i] = v;
            bg[i] = 1 - v;
            if ((i & 3) === 0) {
              if (v >= 0.5) fgCount++;
              samples++;
            }
          }
          hasHuman = samples > 0 && fgCount / samples >= 0.012;
          payload = {
            width: mw,
            height: mh,
            bg: bg.buffer,
            hair: new Float32Array(len).buffer,
            bodySkin: new Float32Array(len).buffer,
            faceSkin: fg.buffer,
            clothes: new Float32Array(fg).buffer,
            others: new Float32Array(len).buffer,
          };
        }

        workerScope.postMessage({ type: "result", id: msg.id, masks: payload, hasHuman, inferMs }, [
          payload.bg,
          payload.hair,
          payload.bodySkin,
          payload.faceSkin,
          payload.clothes,
          payload.others,
        ]);
      } finally {
        if (result && typeof result.close === "function") {
          result.close();
        }
      }
    } catch {
      closeBitmap(msg.bitmap);
      workerScope.postMessage({ type: "result", id: msg.id, masks: null, hasHuman: false });
    }
  }
};
