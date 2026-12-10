import ortWasmUrl from "@/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url";
import type {
  SegWorkerRequest,
  SegWorkerResponse,
} from "./transformersSegWorker";

type LoadedBrowserModel = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Tensor: any;
};

let browserModnetPromise: Promise<LoadedBrowserModel> | null = null;
let browserRmbgPromise: Promise<LoadedBrowserModel> | null = null;
let onnxInferChain: Promise<unknown> = Promise.resolve();
let mainEnvConfigured = false;

let rmbgWarmRequested = false;

const modelWorkers: Record<"modnet" | "rmbg", Worker | null> = {
  modnet: null,
  rmbg: null,
};
const workerUnavailableFlags: Record<"modnet" | "rmbg", boolean> = {
  modnet: false,
  rmbg: false,
};

let nextWorkerReqId = 1;
const pendingWorkerReqs = new Map<
  number,
  {
    model: "modnet" | "rmbg";
    resolve: (res: {
      maskW: number;
      maskH: number;
      data: Float32Array;
      minMaxNormalize: boolean;
    }) => void;
    reject: (err: Error) => void;
  }
>();

function getPageOrigin(): string {
  if (typeof window !== "undefined" && window.location?.origin && window.location.origin !== "null") {
    return window.location.origin.replace(/\/+$/, "");
  }
  return "";
}

function resolveMainWasmUrl(origin: string): string {
  if (/^(https?:|blob:|data:)/i.test(ortWasmUrl)) return ortWasmUrl;
  if (origin && ortWasmUrl.startsWith("/")) return `${origin}${ortWasmUrl}`;
  return ortWasmUrl;
}

function disableAndTerminateWorker(which: "modnet" | "rmbg", reason: string): void {
  workerUnavailableFlags[which] = true;
  const w = modelWorkers[which];
  modelWorkers[which] = null;
  if (w) {
    try {
      w.terminate();
    } catch {
      // ignore termination failures
    }
  }
  pendingWorkerReqs.forEach((p, id) => {
    if (p.model === which) {
      pendingWorkerReqs.delete(id);
      p.reject(new Error(reason));
    }
  });
}

function getSegWorker(which: "modnet" | "rmbg"): Worker | null {
  if (workerUnavailableFlags[which] || typeof Worker === "undefined") return null;
  const existing = modelWorkers[which];
  if (existing) return existing;

  try {
    const w = new Worker(
      new URL("./transformersSegWorker.ts", import.meta.url),
      { type: "module" }
    );
    w.onmessage = (event: MessageEvent<SegWorkerResponse>) => {
      const msg = event.data;
      if (msg.type === "warmed") {
        if (msg.model === "modnet" && msg.ok && !rmbgWarmRequested) {
          rmbgWarmRequested = true;
          const rw = getSegWorker("rmbg");
          if (rw) {
            const warmMsg: SegWorkerRequest = {
              type: "warmup",
              model: "rmbg",
              origin: getPageOrigin(),
            };
            rw.postMessage(warmMsg);
          }
        }
        return;
      }

      const pending = pendingWorkerReqs.get(msg.id);
      if (!pending) return;
      pendingWorkerReqs.delete(msg.id);
      if (msg.type === "result") {
        pending.resolve({
          maskW: msg.maskW,
          maskH: msg.maskH,
          data: new Float32Array(msg.dataBuffer),
          minMaxNormalize: msg.minMaxNormalize,
        });
      } else {
        pending.reject(new Error(msg.message));
      }
    };
    w.onerror = () => {
      disableAndTerminateWorker(which, `Segmentation worker (${which}) failed.`);
    };
    modelWorkers[which] = w;
    return w;
  } catch {
    workerUnavailableFlags[which] = true;
    return null;
  }
}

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

function enqueueOnnxInference<T>(task: () => Promise<T>): Promise<T> {
  const run = onnxInferChain.then(task, task);
  onnxInferChain = run.catch(() => undefined);
  return run;
}

async function loadQuantizedModelFallback(
  modelId: "Xenova/modnet" | "briaai/RMBG-1.4"
): Promise<LoadedBrowserModel> {
  const { AutoModel, Tensor, env } = await import("@huggingface/transformers");
  const origin = getPageOrigin();

  if (!mainEnvConfigured) {
    env.allowLocalModels = true;
    env.allowRemoteModels = false;
    env.localModelPath = origin ? `${origin}/models/` : "/models/";
    env.useBrowserCache = true;
    env.cacheKey = "sonupix-local-models-v4";

    const nativeFetch = globalThis.fetch.bind(globalThis);
    env.fetch = async (input: string | URL, init?: RequestInit) => {
      const res = await nativeFetch(input, init);
      const urlStr = typeof input === "string" ? input : input.toString();
      const ct = (res.headers.get("content-type") ?? "").toLowerCase();
      if (
        res.ok &&
        ct.includes("text/html") &&
        (/\.(onnx|json|tflite|wasm|bin)(\?|$)/i.test(urlStr) || urlStr.includes("/models/"))
      ) {
        return new Response("Model asset returned HTML instead of binary/JSON", {
          status: 404,
          statusText: "Not Found",
          headers: { "content-type": "text/plain" },
        });
      }
      return res;
    };

    if (env.backends?.onnx?.wasm) {
      env.backends.onnx.wasm.numThreads = 1;
      env.backends.onnx.wasm.wasmPaths = {
        wasm: resolveMainWasmUrl(origin),
      };
    }
    mainEnvConfigured = true;
  }

  const model = await withTimeout(
    AutoModel.from_pretrained(modelId, {
      dtype: "q8",
      device: "wasm",
    }),
    90000,
    `Load ${modelId}`
  );

  return { model, Tensor };
}

function getBrowserModnetFallback(): Promise<LoadedBrowserModel> {
  if (!browserModnetPromise) {
    browserModnetPromise = loadQuantizedModelFallback("Xenova/modnet").catch(
      (err) => {
        browserModnetPromise = null;
        throw err;
      }
    );
  }
  return browserModnetPromise;
}

function getBrowserRmbgFallback(): Promise<LoadedBrowserModel> {
  if (!browserRmbgPromise) {
    browserRmbgPromise = loadQuantizedModelFallback("briaai/RMBG-1.4").catch(
      (err) => {
        browserRmbgPromise = null;
        throw err;
      }
    );
  }
  return browserRmbgPromise;
}

/**
 * Pre-warms quantized MODNet (~6.4MB) in its own dedicated worker first, then
 * chains RMBG-1.4 (~43MB) into a second dedicated worker so neither stalls the other.
 */
export function warmupBrowserSegmentation(): void {
  const origin = getPageOrigin();
  const mw = getSegWorker("modnet");
  if (mw) {
    const msg: SegWorkerRequest = { type: "warmup", model: "modnet", origin };
    mw.postMessage(msg);
    return;
  }
  void getBrowserModnetFallback()
    .then(() => getBrowserRmbgFallback())
    .catch(() => undefined);
}

function extractResizedRgba(
  sourceImg: HTMLImageElement,
  iw: number,
  ih: number
): Uint8ClampedArray {
  const c = document.createElement("canvas");
  c.width = iw;
  c.height = ih;
  const ctx = c.getContext("2d", { willReadFrequently: true })!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(sourceImg, 0, 0, iw, ih);
  return ctx.getImageData(0, 0, iw, ih).data;
}

function buildNormalizedChwTensor(
  rgba: Uint8ClampedArray,
  iw: number,
  ih: number,
  mode: "modnet" | "rmbg",
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  TensorCtor: any
) {
  const hw = iw * ih;
  const data = new Float32Array(3 * hw);

  if (mode === "modnet") {
    const scale = 1 / 127.5;
    for (let i = 0; i < hw; i++) {
      const idx = i * 4;
      data[i] = rgba[idx] * scale - 1;
      data[hw + i] = rgba[idx + 1] * scale - 1;
      data[2 * hw + i] = rgba[idx + 2] * scale - 1;
    }
  } else {
    const scale = 1 / 255;
    for (let i = 0; i < hw; i++) {
      const idx = i * 4;
      data[i] = rgba[idx] * scale - 0.5;
      data[hw + i] = rgba[idx + 1] * scale - 0.5;
      data[2 * hw + i] = rgba[idx + 2] * scale - 0.5;
    }
  }

  return new TensorCtor("float32", data, [1, 3, ih, iw]);
}

function isMaskPlausible(alpha: Uint8ClampedArray): boolean {
  if (alpha.length === 0) return false;
  let minVal = 255;
  let maxVal = 0;
  let bgSamples = 0;
  let totalSamples = 0;
  const step = Math.max(1, Math.floor(alpha.length / 4096));

  for (let i = 0; i < alpha.length; i += step) {
    const v = alpha[i];
    if (v < minVal) minVal = v;
    if (v > maxVal) maxVal = v;
    if (v < 220) bgSamples++;
    totalSamples++;
  }

  if (maxVal < 32 || maxVal - minVal < 24) return false;
  return bgSamples / Math.max(1, totalSamples) >= 0.0005 || minVal < 210;
}

function tensorMaskToAlpha(
  data: Float32Array,
  maskW: number,
  maskH: number,
  targetW: number,
  targetH: number,
  minMaxNormalize: boolean
): Uint8ClampedArray {
  const count = maskW * maskH;
  if (data.length < count) {
    throw new Error("Unexpected segmentation tensor output size.");
  }

  let minVal = 0;
  let maxVal = 1;
  if (minMaxNormalize) {
    minVal = Infinity;
    maxVal = -Infinity;
    for (let i = 0; i < count; i++) {
      const v = data[i];
      if (!Number.isFinite(v)) continue;
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
    if (!Number.isFinite(minVal) || !Number.isFinite(maxVal)) {
      minVal = 0;
      maxVal = 1;
    }
  }
  const span = Math.max(1e-6, maxVal - minVal);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  const mCtx = maskCanvas.getContext("2d")!;
  const imgData = mCtx.createImageData(maskW, maskH);
  const dst = imgData.data;

  for (let i = 0; i < count; i++) {
    const raw = Number.isFinite(data[i]) ? data[i] : 0;
    const norm = Math.max(0, Math.min(1, (raw - minVal) / span));
    const byte = Math.round(norm * 255);
    const idx = i * 4;
    dst[idx] = byte;
    dst[idx + 1] = byte;
    dst[idx + 2] = byte;
    dst[idx + 3] = 255;
  }
  mCtx.putImageData(imgData, 0, 0);

  const outCanvas = document.createElement("canvas");
  outCanvas.width = targetW;
  outCanvas.height = targetH;
  const oCtx = outCanvas.getContext("2d", { willReadFrequently: true })!;
  oCtx.imageSmoothingEnabled = true;
  oCtx.imageSmoothingQuality = "high";
  oCtx.drawImage(maskCanvas, 0, 0, targetW, targetH);

  const resampled = oCtx.getImageData(0, 0, targetW, targetH).data;
  const alpha = new Uint8ClampedArray(targetW * targetH);
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = resampled[i * 4];
  }
  return alpha;
}

/**
 * Pure client-side browser MODNet & RMBG-1.4 inference running in dedicated Web Workers
 * with automatic main-thread ONNX fallback and zero external APIs or CDNs.
 */
export async function runBrowserTransformersMask(
  which: "modnet" | "rmbg",
  sourceImg: HTMLImageElement,
  targetW: number,
  targetH: number
): Promise<Uint8ClampedArray> {
  // RMBG-1.4 strictly expects [1, 3, 1024, 1024] input tensor
  let iw = 1024;
  let ih = 1024;

  if (which === "modnet") {
    const maxDim = 512;
    const scale = Math.min(
      1,
      maxDim / Math.max(sourceImg.naturalWidth, sourceImg.naturalHeight)
    );
    iw = Math.max(256, Math.round((sourceImg.naturalWidth * scale) / 32) * 32);
    ih = Math.max(256, Math.round((sourceImg.naturalHeight * scale) / 32) * 32);
  }

  const rgba = extractResizedRgba(sourceImg, iw, ih);
  const worker = getSegWorker(which);

  if (worker) {
    const id = nextWorkerReqId++;
    try {
      const workerResult = await withTimeout(
        new Promise<{
          maskW: number;
          maskH: number;
          data: Float32Array;
          minMaxNormalize: boolean;
        }>((resolve, reject) => {
          pendingWorkerReqs.set(id, { model: which, resolve, reject });
          const rgbaCopy = new Uint8ClampedArray(rgba.length);
          rgbaCopy.set(rgba);
          const rgbaBuffer = rgbaCopy.buffer;
          const req: SegWorkerRequest = {
            type: "infer",
            id,
            model: which,
            origin: getPageOrigin(),
            rgbaBuffer,
            iw,
            ih,
          };
          worker.postMessage(req, [rgbaBuffer]);
        }),
        which === "modnet" ? 60000 : 120000,
        `Worker ${which}`
      );

      const alpha = tensorMaskToAlpha(
        workerResult.data,
        workerResult.maskW,
        workerResult.maskH,
        targetW,
        targetH,
        workerResult.minMaxNormalize
      );
      if (!isMaskPlausible(alpha)) {
        throw new Error(`Model ${which} produced an implausible matte.`);
      }
      return alpha;
    } catch (err) {
      pendingWorkerReqs.delete(id);
      const msg = err instanceof Error ? err.message : String(err);
      console.warn(`Worker (${which}) falling back to main thread:`, msg);
      disableAndTerminateWorker(which, msg);
    }
  }

  const { model, Tensor } =
    which === "modnet"
      ? await getBrowserModnetFallback()
      : await getBrowserRmbgFallback();

  const pixelValues = buildNormalizedChwTensor(rgba, iw, ih, which, Tensor);

  const output = await withTimeout(
    enqueueOnnxInference(async () => {
      const res = await model({ input: pixelValues });
      const firstKey = Object.keys(res)[0];
      const out = res.output ?? (firstKey ? res[firstKey] : null);
      if (!out) {
        throw new Error(`Model ${which} returned empty output tensor.`);
      }
      return out;
    }),
    which === "modnet" ? 25000 : 60000,
    `Infer ${which}`
  );

  const dims = output.dims as number[];
  const outH = dims[dims.length - 2] ?? ih;
  const outW = dims[dims.length - 1] ?? iw;

  const alpha = tensorMaskToAlpha(
    output.data as Float32Array,
    outW,
    outH,
    targetW,
    targetH,
    which === "rmbg"
  );
  if (!isMaskPlausible(alpha)) {
    throw new Error(`Model ${which} produced an implausible matte.`);
  }
  return alpha;
}
