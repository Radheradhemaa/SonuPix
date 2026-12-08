import path from "path";
import { AutoModel, AutoProcessor, RawImage, Tensor, env } from "@huggingface/transformers";
import { PNG } from "pngjs";

env.cacheDir = path.resolve(process.cwd(), "models_cache");
env.allowRemoteModels = true;

interface LoadedModel {
  model: Awaited<ReturnType<typeof AutoModel.from_pretrained>>;
  processor?: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
}

let modnetPromise: Promise<LoadedModel> | null = null;
let rmbgPromise: Promise<LoadedModel> | null = null;

type QueueTask = {
  run: () => Promise<void>;
};
const highPriorityQueue: QueueTask[] = [];
const normalPriorityQueue: QueueTask[] = [];
let queueDraining = false;

async function drainOnnxQueue(): Promise<void> {
  if (queueDraining) return;
  queueDraining = true;
  try {
    while (highPriorityQueue.length > 0 || normalPriorityQueue.length > 0) {
      const next = highPriorityQueue.shift() ?? normalPriorityQueue.shift();
      if (next) {
        await next.run();
      }
    }
  } finally {
    queueDraining = false;
  }
}

function enqueueServerOnnx<T>(
  task: () => Promise<T>,
  priority: "high" | "normal" = "normal"
): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const entry: QueueTask = {
      run: async () => {
        try {
          resolve(await task());
        } catch (err) {
          reject(err);
        }
      },
    };
    if (priority === "high") {
      highPriorityQueue.push(entry);
    } else {
      normalPriorityQueue.push(entry);
    }
    void drainOnnxQueue();
  });
}

export function getModnet(): Promise<LoadedModel> {
  if (!modnetPromise) {
    modnetPromise = (async () => {
      const model = await AutoModel.from_pretrained("Xenova/modnet", {
        dtype: "q8",
      });
      return { model };
    })().catch((err) => {
      modnetPromise = null;
      throw err;
    });
  }
  return modnetPromise;
}

export function getRmbg(): Promise<LoadedModel> {
  if (!rmbgPromise) {
    rmbgPromise = (async () => {
      const model = await AutoModel.from_pretrained("briaai/RMBG-1.4", {
        dtype: "q8",
      });
      return { model };
    })().catch((err) => {
      rmbgPromise = null;
      throw err;
    });
  }
  return rmbgPromise;
}

/**
 * Pre-warms quantized MODNet (~250ms from cache) immediately on server boot,
 * then warms quantized RMBG-1.4 cleanly without blocking initial /api/health checks.
 */
export function warmupSegmentationModels(): void {
  void getModnet()
    .then(() => {
      setTimeout(() => {
        void getRmbg().catch((err) => {
          console.error("RMBG warmup warning:", err);
        });
      }, 1500);
    })
    .catch((err) => {
      console.error("Segmentation warmup warning:", err);
    });
}

function decodePngBase64ToRawImage(base64Png: string): RawImage {
  const clean = base64Png.replace(/^data:image\/\w+;base64,/, "");
  const buf = Buffer.from(clean, "base64");
  const png = PNG.sync.read(buf);
  if (!png.width || !png.height) {
    throw new Error("Invalid PNG dimensions for segmentation.");
  }
  return new RawImage(
    new Uint8ClampedArray(png.data),
    png.width,
    png.height,
    4
  ).rgb();
}

function encodeMaskTensorToPng(
  data: Float32Array,
  width: number,
  height: number,
  minMaxNormalize: boolean
): Buffer {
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

  const outPng = new PNG({ width, height });
  const dst = outPng.data;
  for (let i = 0; i < width * height; i++) {
    const norm = Math.max(0, Math.min(1, (data[i] - minVal) / span));
    const byte = Math.round(norm * 255);
    const idx = i * 4;
    dst[idx] = byte;
    dst[idx + 1] = byte;
    dst[idx + 2] = byte;
    dst[idx + 3] = 255;
  }

  return PNG.sync.write(outPng, { deflateLevel: 1 });
}

export async function runModnetMask(imagePngBase64: string): Promise<Buffer> {
  const raw = decodePngBase64ToRawImage(imagePngBase64);
  const { model } = await getModnet();

  const maxDim = 416;
  const scale = Math.min(1, maxDim / Math.max(raw.width, raw.height));
  const iw = Math.max(160, Math.round((raw.width * scale) / 32) * 32);
  const ih = Math.max(160, Math.round((raw.height * scale) / 32) * 32);
  const resized =
    raw.width === iw && raw.height === ih ? raw : await raw.resize(iw, ih);

  const hw = iw * ih;
  const tensorData = new Float32Array(3 * hw);
  const src = resized.data;
  const normScale = 1 / 127.5;
  for (let i = 0; i < hw; i++) {
    const j = i * 3;
    tensorData[i] = src[j] * normScale - 1;
    tensorData[hw + i] = src[j + 1] * normScale - 1;
    tensorData[2 * hw + i] = src[j + 2] * normScale - 1;
  }

  const pixelValues = new Tensor("float32", tensorData, [1, 3, ih, iw]);
  const output = await enqueueServerOnnx(async () => {
    const res = await model({ input: pixelValues });
    return (res.output ?? Object.values(res)[0]) as Tensor;
  }, "high");
  const [, , outH, outW] = output.dims as number[];
  return encodeMaskTensorToPng(output.data as Float32Array, outW, outH, false);
}

export async function runRmbgMask(imagePngBase64: string): Promise<Buffer> {
  const raw = decodePngBase64ToRawImage(imagePngBase64);

  const targetSize = 1024;
  const resized =
    raw.width === targetSize && raw.height === targetSize
      ? raw
      : await raw.resize(targetSize, targetSize);

  const hw = targetSize * targetSize;
  const tensorData = new Float32Array(3 * hw);
  const src = resized.data;
  const normScale = 1 / 255;
  for (let i = 0; i < hw; i++) {
    const j = i * 3;
    tensorData[i] = src[j] * normScale - 0.5;
    tensorData[hw + i] = src[j + 1] * normScale - 0.5;
    tensorData[2 * hw + i] = src[j + 2] * normScale - 0.5;
  }

  const pixelValues = new Tensor("float32", tensorData, [1, 3, targetSize, targetSize]);
  const output = await enqueueServerOnnx(async () => {
    const { model } = await getRmbg();
    const res = await model({ input: pixelValues });
    return (res.output ?? Object.values(res)[0]) as Tensor;
  }, "normal");
  const [, , outH, outW] = output.dims as number[];
  return encodeMaskTensorToPng(output.data as Float32Array, outW, outH, true);
}
