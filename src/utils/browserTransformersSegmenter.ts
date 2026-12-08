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
let serverSegProbePromise: Promise<boolean> | null = null;
let onnxInferChain: Promise<unknown> = Promise.resolve();

let modnetReady = false;
let rmbgReady = false;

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

export function isBrowserModnetReady(): boolean {
  return modnetReady;
}

export function isBrowserRmbgReady(): boolean {
  return rmbgReady;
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
        if (msg.model === "modnet" && msg.ok) {
          modnetReady = true;
        } else if (msg.model === "rmbg" && msg.ok) {
          rmbgReady = true;
        }
        return;
      }

      const pending = pendingWorkerReqs.get(msg.id);
      if (!pending) return;
      pendingWorkerReqs.delete(msg.id);
      if (msg.type === "result") {
        if (pending.model === "modnet") {
          modnetReady = true;
        } else if (pending.model === "rmbg") {
          rmbgReady = true;
        }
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
      workerUnavailableFlags[which] = true;
      modelWorkers[which] = null;
      pendingWorkerReqs.forEach((p, id) => {
        if (p.model === which) {
          p.reject(new Error(`Segmentation worker (${which}) failed.`));
          pendingWorkerReqs.delete(id);
        }
      });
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

let lastFailedProbeAt = 0;

/**
 * Checks whether a Node ONNX backend (/api/health) is mounted.
 * Caches positive results permanently and retries negative probes after a brief cooldown.
 */
export function probeNodeSegmentationServer(): Promise<boolean> {
  if (serverSegProbePromise) return serverSegProbePromise;

  const now = Date.now();
  if (lastFailedProbeAt > 0 && now - lastFailedProbeAt < 2000) {
    return Promise.resolve(false);
  }

  serverSegProbePromise = (async () => {
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), 2500);
    try {
      const res = await fetch("/api/health", {
        method: "GET",
        signal: ctrl.signal,
        cache: "no-store",
      });
      if (!res.ok) return false;
      const ct = res.headers.get("content-type") ?? "";
      if (!ct.toLowerCase().includes("application/json")) return false;
      const data = (await res.json()) as { ok?: boolean };
      return data?.ok === true;
    } catch {
      return false;
    } finally {
      window.clearTimeout(timer);
    }
  })().then((ok) => {
    if (!ok) {
      lastFailedProbeAt = Date.now();
      serverSegProbePromise = null;
    }
    return ok;
  });

  return serverSegProbePromise;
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
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.useBrowserCache = true;

  if (env.backends?.onnx?.wasm) {
    if (typeof globalThis !== "undefined" && !globalThis.crossOriginIsolated) {
      env.backends.onnx.wasm.numThreads = 1;
    }
  }

  const model = await withTimeout(
    AutoModel.from_pretrained(modelId, {
      dtype: "q8",
      device: "wasm",
    }),
    12000,
    `Load ${modelId}`
  );

  return { model, Tensor };
}

function getBrowserModnetFallback(): Promise<LoadedBrowserModel> {
  if (!browserModnetPromise) {
    browserModnetPromise = loadQuantizedModelFallback("Xenova/modnet")
      .then((m) => {
        modnetReady = true;
        return m;
      })
      .catch((err) => {
        browserModnetPromise = null;
        throw err;
      });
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
 * Pre-warms quantized MODNet (~6.4MB) in its dedicated worker on startup
 * so static browser cutouts finish cleanly under 1 second.
 */
export function warmupBrowserSegmentation(): void {
  const mw = getSegWorker("modnet");
  if (mw) {
    const msg: SegWorkerRequest = { type: "warmup", model: "modnet" };
    mw.postMessage(msg);
    return;
  }
  void getBrowserModnetFallback().catch(() => undefined);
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

function tensorMaskToAlpha(
  data: Float32Array,
  maskW: number,
  maskH: number,
  targetW: number,
  targetH: number,
  minMaxNormalize: boolean
): Uint8ClampedArray {
  let minVal = 0;
  let maxVal = 1;
  if (minMaxNormalize) {
    minVal = Infinity;
    maxVal = -Infinity;
    for (let i = 0; i < data.length; i++) {
      const v = data[i];
      if (v < minVal) minVal = v;
      if (v > maxVal) maxVal = v;
    }
  }
  const span = Math.max(1e-6, maxVal - minVal);

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = maskW;
  maskCanvas.height = maskH;
  const mCtx = maskCanvas.getContext("2d")!;
  const imgData = mCtx.createImageData(maskW, maskH);
  const dst = imgData.data;

  for (let i = 0; i < maskW * maskH; i++) {
    const norm = Math.max(0, Math.min(1, (data[i] - minVal) / span));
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
 * Browser-side MODNet & RMBG-1.4 inference running inside a dedicated Web Worker
 * with zero main-thread blocking and compact 32-divisible MODNet tensors.
 */
export async function runBrowserTransformersMask(
  which: "modnet" | "rmbg",
  sourceImg: HTMLImageElement,
  targetW: number,
  targetH: number
): Promise<Uint8ClampedArray> {
  if (!sourceImg.naturalWidth || !sourceImg.naturalHeight) {
    throw new Error("Portrait image is not ready for segmentation.");
  }

  let iw = 1024;
  let ih = 1024;

  if (which === "modnet") {
    const maxDim = 384;
    const scale = Math.min(
      1,
      maxDim / Math.max(sourceImg.naturalWidth, sourceImg.naturalHeight)
    );
    iw = Math.max(160, Math.round((sourceImg.naturalWidth * scale) / 32) * 32);
    ih = Math.max(160, Math.round((sourceImg.naturalHeight * scale) / 32) * 32);
  }

  const rgba = extractResizedRgba(sourceImg, iw, ih);
  const worker = getSegWorker(which);

  if (worker) {
    try {
      const id = nextWorkerReqId++;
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
            rgbaBuffer,
            iw,
            ih,
          };
          worker.postMessage(req, [rgbaBuffer]);
        }),
        which === "modnet" ? 10000 : 25000,
        `Worker ${which}`
      ).catch((err) => {
        pendingWorkerReqs.delete(id);
        throw err;
      });

      return tensorMaskToAlpha(
        workerResult.data,
        workerResult.maskW,
        workerResult.maskH,
        targetW,
        targetH,
        workerResult.minMaxNormalize
      );
    } catch {
      // Mark failing worker unavailable and fall back to main-thread ONNX WASM
      workerUnavailableFlags[which] = true;
      modelWorkers[which] = null;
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
      return res.output ?? Object.values(res)[0];
    }),
    which === "modnet" ? 8000 : 22000,
    `Infer ${which}`
  );

  const [, , outH, outW] = output.dims as number[];

  return tensorMaskToAlpha(
    output.data as Float32Array,
    outW,
    outH,
    targetW,
    targetH,
    which === "rmbg"
  );
}
