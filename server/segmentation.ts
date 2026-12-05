import path from "path";
import { AutoModel, AutoProcessor, RawImage, env } from "@huggingface/transformers";
import { PNG } from "pngjs";

env.cacheDir = path.resolve(process.cwd(), "models_cache");
env.allowRemoteModels = true;

interface LoadedModel {
  model: Awaited<ReturnType<typeof AutoModel.from_pretrained>>;
  processor: Awaited<ReturnType<typeof AutoProcessor.from_pretrained>>;
}

let modnetPromise: Promise<LoadedModel> | null = null;
let rmbgPromise: Promise<LoadedModel> | null = null;

export function getModnet(): Promise<LoadedModel> {
  if (!modnetPromise) {
    modnetPromise = (async () => {
      const [model, processor] = await Promise.all([
        AutoModel.from_pretrained("Xenova/modnet", { dtype: "fp32" }),
        AutoProcessor.from_pretrained("Xenova/modnet"),
      ]);
      return { model, processor };
    })();
  }
  return modnetPromise;
}

export function getRmbg(): Promise<LoadedModel> {
  if (!rmbgPromise) {
    rmbgPromise = (async () => {
      const [model, processor] = await Promise.all([
        AutoModel.from_pretrained("briaai/RMBG-1.4", { dtype: "fp32" }),
        AutoProcessor.from_pretrained("briaai/RMBG-1.4"),
      ]);
      return { model, processor };
    })();
  }
  return rmbgPromise;
}

/**
 * Pre-warms both MODNet and RMBG-1.4 sessions in the background after server boot
 * so the first user photo completes in ~1–3 seconds without cold-load latency.
 */
export function warmupSegmentationModels(): void {
  void Promise.all([getModnet(), getRmbg()]).catch((err) => {
    console.error("Segmentation warmup warning:", err);
  });
}

function decodePngBase64ToRawImage(base64Png: string): RawImage {
  const clean = base64Png.replace(/^data:image\/\w+;base64,/, "");
  const buf = Buffer.from(clean, "base64");
  const png = PNG.sync.read(buf);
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

  return PNG.sync.write(outPng);
}

export async function runModnetMask(imagePngBase64: string): Promise<Buffer> {
  const raw = decodePngBase64ToRawImage(imagePngBase64);
  const { model, processor } = await getModnet();
  const { pixel_values } = await processor(raw);
  const { output } = await model({ input: pixel_values });
  const [, , outH, outW] = output.dims as number[];
  return encodeMaskTensorToPng(output.data as Float32Array, outW, outH, false);
}

export async function runRmbgMask(imagePngBase64: string): Promise<Buffer> {
  const raw = decodePngBase64ToRawImage(imagePngBase64);
  const { model, processor } = await getRmbg();
  const { pixel_values } = await processor(raw);
  const { output } = await model({ input: pixel_values });
  const [, , outH, outW] = output.dims as number[];
  return encodeMaskTensorToPng(output.data as Float32Array, outW, outH, true);
}
