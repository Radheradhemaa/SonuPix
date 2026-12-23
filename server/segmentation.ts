import crypto from "crypto";
import fs from "fs";
import os from "os";
import path from "path";
import ort from "onnxruntime-node";
import { PNG } from "pngjs";

const MODELS_CACHE_DIR = path.resolve(process.cwd(), "models_cache");
const MODNET_MODEL_URL =
  "https://huggingface.co/Xenova/modnet/resolve/main/onnx/model.onnx";
const RMBG_MODEL_URL =
  "https://huggingface.co/briaai/RMBG-1.4/resolve/main/onnx/model_quantized.onnx";

interface RawMaskOutput {
  maskBytes: Buffer;
  width: number;
  height: number;
}

const MAX_MASK_CACHE = 8;
const modnetMaskCache = new Map<string, RawMaskOutput>();
const rmbgMaskCache = new Map<string, RawMaskOutput>();

let modnetSessionPromise: Promise<ort.InferenceSession> | null = null;
let rmbgSessionPromise: Promise<ort.InferenceSession> | null = null;
let modnetWarmed = false;
let rmbgLoaded = false;

// Single serialized CPU queue so concurrent requests never fight over the same CPU cores
let cpuQueue: Promise<unknown> = Promise.resolve();

const INTRA_THREADS = Math.max(1, Math.min(2, os.cpus().length || 2));

const ORT_SESSION_OPTIONS: ort.InferenceSession.SessionOptions = {
  graphOptimizationLevel: "all",
  enableCpuMemArena: true,
  enableMemPattern: true,
  executionMode: "sequential",
  intraOpNumThreads: INTRA_THREADS,
  interOpNumThreads: 1,
};

const RMBG_INPUT_SIZE = 320;
const RMBG_PLANE = RMBG_INPUT_SIZE * RMBG_INPUT_SIZE;
let activeRmbgInputSize = RMBG_INPUT_SIZE;
let rmbgTensorBuffer = new Float32Array(3 * RMBG_PLANE);
const modnetTensorBuffers = new Map<string, Float32Array>();

function cacheMask(map: Map<string, RawMaskOutput>, key: string, value: RawMaskOutput): void {
  if (map.has(key)) map.delete(key);
  map.set(key, {
    maskBytes: Buffer.from(value.maskBytes),
    width: value.width,
    height: value.height,
  });
  while (map.size > MAX_MASK_CACHE) {
    const oldest = map.keys().next().value;
    if (oldest !== undefined) map.delete(oldest);
    else break;
  }
}

function computeBufferKey(
  prefix: string,
  buf: Buffer,
  width: number,
  height: number,
  channels: number,
  extra = ""
): string {
  const hash = crypto.createHash("sha1");
  hash.update(`${prefix}:${width}x${height}x${channels}:${extra}:`);
  hash.update(buf);
  return hash.digest("hex");
}

function runOnCpuQueue<T>(task: () => Promise<T>): Promise<T> {
  const next = cpuQueue.then(task, task);
  cpuQueue = next.catch(() => undefined);
  return next;
}

function getLocalModnetPath(): string {
  return path.join(MODELS_CACHE_DIR, "Xenova", "modnet", "onnx", "model.onnx");
}

function getLocalRmbgPath(): string {
  return path.join(MODELS_CACHE_DIR, "briaai", "RMBG-1.4", "onnx", "model_quantized.onnx");
}

function getFastRmbgPath(): string {
  return path.join(MODELS_CACHE_DIR, "briaai", "RMBG-1.4", "onnx", `model_fast_${RMBG_INPUT_SIZE}.onnx`);
}

function readPbVarint(buf: Buffer, pos: number): [number, number] {
  let res = 0n;
  let shift = 0n;
  let p = pos;
  while (p < buf.length) {
    const b = buf[p++];
    res |= BigInt(b & 0x7f) << shift;
    if ((b & 0x80) === 0) break;
    shift += 7n;
  }
  return [Number(res), p];
}

function encodePbVarint(n: number): Buffer {
  const out: number[] = [];
  let v = BigInt(n);
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) b |= 0x80;
    out.push(b);
  } while (v > 0n);
  return Buffer.from(out);
}

function skipPbField(buf: Buffer, pos: number, wire: number): number {
  if (wire === 0) return readPbVarint(buf, pos)[1];
  if (wire === 1) return pos + 8;
  if (wire === 2) {
    const [len, p] = readPbVarint(buf, pos);
    return p + len;
  }
  if (wire === 5) return pos + 4;
  throw new Error(`Unsupported protobuf wire type: ${wire}`);
}

/**
 * Strips precomputed 1024x1024 value_info shape hints from the purely convolutional RMBG-1.4 ONNX graph
 * and sets its input spatial dimensions to RMBG_INPUT_SIZE x RMBG_INPUT_SIZE for ~15x faster CPU inference.
 */
function ensureFastRmbgModel(sourcePath: string, targetPath: string, targetSize: number): boolean {
  if (fs.existsSync(targetPath)) return true;
  try {
    const raw = fs.readFileSync(sourcePath);
    const modelChunks: Buffer[] = [];
    let pos = 0;
    while (pos < raw.length) {
      const start = pos;
      const [tag, p1] = readPbVarint(raw, pos);
      const field = tag >>> 3;
      const wire = tag & 7;
      if (field === 7 && wire === 2) {
        const [len, p2] = readPbVarint(raw, p1);
        const graphBuf = raw.subarray(p2, p2 + len);
        const graphChunks: Buffer[] = [];
        let gpos = 0;
        while (gpos < graphBuf.length) {
          const gstart = gpos;
          const [gtag, gp1] = readPbVarint(graphBuf, gpos);
          const gfield = gtag >>> 3;
          const gwire = gtag & 7;
          const gend = skipPbField(graphBuf, gp1, gwire);
          // Drop field 13 (value_info) so ONNX Runtime re-infers shapes for the target spatial size
          if (gfield !== 13) {
            graphChunks.push(graphBuf.subarray(gstart, gend));
          }
          gpos = gend;
        }
        const gNew = Buffer.concat(graphChunks as unknown as readonly Uint8Array[]);
        modelChunks.push(encodePbVarint(tag), encodePbVarint(gNew.length), gNew);
        pos = p2 + len;
      } else {
        const end = skipPbField(raw, p1, wire);
        modelChunks.push(raw.subarray(start, end));
        pos = end;
      }
    }
    const out = Buffer.concat(modelChunks as unknown as readonly Uint8Array[]);
    const marker = Buffer.from("batch_size\x0a\x02\x08\x03\x0a\x03\x08\x80\x08\x0a\x03\x08\x80\x08", "latin1");
    const idx = out.indexOf(marker);
    if (idx < 0 || targetSize < 128 || targetSize > 1024) {
      return false;
    }
    const lo = (targetSize & 0x7f) | 0x80;
    const hi = targetSize >> 7;
    out[idx + 17] = lo;
    out[idx + 18] = hi;
    out[idx + 22] = lo;
    out[idx + 23] = hi;
    const tmpPath = `${targetPath}.tmp.${process.pid}`;
    fs.writeFileSync(tmpPath, out as unknown as Uint8Array);
    fs.renameSync(tmpPath, targetPath);
    return true;
  } catch {
    return false;
  }
}

async function ensureFileDownloaded(localPath: string, url: string): Promise<void> {
  if (fs.existsSync(localPath)) return;
  fs.mkdirSync(path.dirname(localPath), { recursive: true });
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Failed to download model (${res.status}) from ${url}`);
  }
  const tmpPath = `${localPath}.tmp.${process.pid}`;
  const data = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(tmpPath, data);
  fs.renameSync(tmpPath, localPath);
}

async function ensureModnetSession(): Promise<ort.InferenceSession> {
  if (!modnetSessionPromise) {
    modnetSessionPromise = (async () => {
      const localPath = getLocalModnetPath();
      await ensureFileDownloaded(localPath, MODNET_MODEL_URL);
      return await ort.InferenceSession.create(localPath, ORT_SESSION_OPTIONS);
    })().catch((err) => {
      modnetSessionPromise = null;
      throw err;
    });
  }
  return modnetSessionPromise;
}

async function ensureRmbgSession(): Promise<ort.InferenceSession> {
  if (!rmbgSessionPromise) {
    rmbgSessionPromise = (async () => {
      const localPath = getLocalRmbgPath();
      await ensureFileDownloaded(localPath, RMBG_MODEL_URL);
      const fastPath = getFastRmbgPath();
      if (ensureFastRmbgModel(localPath, fastPath, RMBG_INPUT_SIZE)) {
        try {
          const fastSession = await ort.InferenceSession.create(fastPath, ORT_SESSION_OPTIONS);
          activeRmbgInputSize = RMBG_INPUT_SIZE;
          rmbgTensorBuffer = new Float32Array(3 * activeRmbgInputSize * activeRmbgInputSize);
          rmbgLoaded = true;
          return fastSession;
        } catch {
          // Fall back cleanly to original 1024x1024 model if patched graph fails
        }
      }
      const session = await ort.InferenceSession.create(localPath, ORT_SESSION_OPTIONS);
      activeRmbgInputSize = 1024;
      rmbgTensorBuffer = new Float32Array(3 * activeRmbgInputSize * activeRmbgInputSize);
      rmbgLoaded = true;
      return session;
    })().catch((err) => {
      rmbgSessionPromise = null;
      throw err;
    });
  }
  return rmbgSessionPromise;
}

/**
 * Pre-warms BOTH MODNet (fast CPU matting) and RMBG-1.4 (fast 320px graph) into memory
 * on startup so the very first click completes all 3 models together under 1 second.
 */
export function warmupSegmentationModels(): void {
  if (modnetWarmed && rmbgLoaded) return;
  void runOnCpuQueue(async () => {
    if (!modnetWarmed) {
      const session = await ensureModnetSession();
      const iw = 256;
      const ih = 320;
      const key = `${iw}x${ih}`;
      let buf = modnetTensorBuffers.get(key);
      if (!buf) {
        buf = new Float32Array(3 * iw * ih);
        modnetTensorBuffers.set(key, buf);
      }
      buf.fill(0);
      const inputName = session.inputNames[0] || "input";
      const dummy = new ort.Tensor("float32", buf, [1, 3, ih, iw]);
      await session.run({ [inputName]: dummy }).catch(() => null);
      modnetWarmed = true;
    }
    if (!rmbgLoaded) {
      const session = await ensureRmbgSession().catch(() => null);
      if (session) {
        rmbgTensorBuffer.fill(0);
        const inputName = session.inputNames[0] || "input";
        const dummy = new ort.Tensor("float32", rmbgTensorBuffer, [
          1,
          3,
          activeRmbgInputSize,
          activeRmbgInputSize,
        ]);
        await session.run({ [inputName]: dummy }).catch(() => null);
      }
    }
  }).catch((err) => {
    console.error("Segmentation warmup warning:", err);
  });
}

export function getSegmentationStatus(): { modnetWarmed: boolean; rmbgLoaded: boolean } {
  return { modnetWarmed, rmbgLoaded };
}

function decodePngBase64ToPixels(base64Png: string): {
  pixels: Uint8Array;
  width: number;
  height: number;
  channels: 3 | 4;
} {
  const clean = base64Png.replace(/^data:image\/\w+;base64,/, "").trim();
  if (!clean) {
    throw new Error("Empty PNG image payload.");
  }
  const buf = Buffer.from(clean, "base64");
  if (buf.length < 8) {
    throw new Error("Invalid PNG image payload.");
  }
  const png = PNG.sync.read(buf);
  if (png.width <= 0 || png.height <= 0 || png.width > 4096 || png.height > 4096) {
    throw new Error("Image dimensions exceed supported bounds.");
  }
  return {
    pixels: png.data,
    width: png.width,
    height: png.height,
    channels: 4,
  };
}

function validateRawBuffer(
  buffer: Buffer,
  width: number,
  height: number,
  channels = 4
): { ch: 3 | 4 } {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width <= 0 ||
    height <= 0 ||
    width > 2048 ||
    height > 2048
  ) {
    throw new Error("Invalid raw image dimensions.");
  }
  const ch: 3 | 4 = channels === 3 ? 3 : 4;
  const expected = width * height * ch;
  if (buffer.length < expected) {
    throw new Error("Incomplete raw pixel payload.");
  }
  return { ch };
}

/**
 * Fast fixed-point bilinear resize directly from RGB/RGBA bytes into a planar CHW float32 tensor.
 * Avoids intermediate RawImage/sharp allocations and extra GC pressure.
 */
function fillPlanarBilinearTensor(
  src: Uint8Array | Buffer,
  sw: number,
  sh: number,
  ch: 3 | 4,
  dw: number,
  dh: number,
  dst: Float32Array,
  scale: number,
  offset: number
): void {
  const plane = dw * dh;
  const plane2 = plane * 2;
  const scaleX = sw / dw;
  const scaleY = sh / dh;

  const x0Arr = new Int32Array(dw);
  const x1Arr = new Int32Array(dw);
  const fxArr = new Int32Array(dw);
  for (let x = 0; x < dw; x++) {
    const sx = Math.max(0, Math.min(sw - 1.0001, (x + 0.5) * scaleX - 0.5));
    const ix = sx | 0;
    x0Arr[x] = ix * ch;
    x1Arr[x] = (ix + 1 < sw ? ix + 1 : ix) * ch;
    fxArr[x] = Math.round((sx - ix) * 256);
  }

  const rowStride = sw * ch;
  const inv65536Scale = scale / 65536;
  for (let y = 0; y < dh; y++) {
    const sy = Math.max(0, Math.min(sh - 1.0001, (y + 0.5) * scaleY - 0.5));
    const iy = sy | 0;
    const fy = Math.round((sy - iy) * 256);
    const fy1 = 256 - fy;
    const r0 = iy * rowStride;
    const r1 = (iy + 1 < sh ? iy + 1 : iy) * rowStride;
    const dstRow = y * dw;

    for (let x = 0; x < dw; x++) {
      const fx = fxArr[x];
      const fx1 = 256 - fx;
      const w00 = fx1 * fy1;
      const w01 = fx * fy1;
      const w10 = fx1 * fy;
      const w11 = fx * fy;
      const p00 = r0 + x0Arr[x];
      const p01 = r0 + x1Arr[x];
      const p10 = r1 + x0Arr[x];
      const p11 = r1 + x1Arr[x];
      const idx = dstRow + x;

      dst[idx] =
        (src[p00] * w00 + src[p01] * w01 + src[p10] * w10 + src[p11] * w11) * inv65536Scale + offset;
      dst[plane + idx] =
        (src[p00 + 1] * w00 + src[p01 + 1] * w01 + src[p10 + 1] * w10 + src[p11 + 1] * w11) *
          inv65536Scale +
        offset;
      dst[plane2 + idx] =
        (src[p00 + 2] * w00 + src[p01 + 2] * w01 + src[p10 + 2] * w10 + src[p11 + 2] * w11) *
          inv65536Scale +
        offset;
    }
  }
}

/**
 * Bilinearly encodes a float32 mask tensor into compact 1-byte-per-pixel grayscale bytes,
 * optionally downsampling to a smaller target size to slash HTTP transfer size.
 */
function encodeMaskTensorToGrayscaleBytes(
  data: Float32Array,
  srcW: number,
  srcH: number,
  outW: number,
  outH: number,
  minMaxNormalize: boolean
): Buffer {
  let minVal = 0;
  let maxVal = 1;
  if (minMaxNormalize) {
    let rawMin = Infinity;
    let rawMax = -Infinity;
    for (let i = 0; i < data.length; i += 4) {
      const v = data[i];
      if (v < rawMin) rawMin = v;
      if (v > rawMax) rawMax = v;
    }
    const useMinMax =
      Number.isFinite(rawMin) &&
      Number.isFinite(rawMax) &&
      rawMin <= 0.15 &&
      rawMax >= 0.25 &&
      (rawMax < 0.92 || rawMin > 0.02);
    if (useMinMax) {
      minVal = rawMin;
      maxVal = rawMax;
    }
  }
  const span = Math.max(1e-6, maxVal - minVal);
  const invSpan255 = 255 / span;
  const out = Buffer.allocUnsafe(outW * outH);

  if (srcW === outW && srcH === outH) {
    for (let i = 0; i < out.length; i++) {
      const raw = data[i];
      if (!Number.isFinite(raw)) {
        out[i] = 0;
        continue;
      }
      const scaled = (raw - minVal) * invSpan255;
      out[i] = scaled <= 0 ? 0 : scaled >= 255 ? 255 : Math.round(scaled);
    }
    return out;
  }

  const scaleX = srcW / outW;
  const scaleY = srcH / outH;
  const x0Arr = new Int32Array(outW);
  const x1Arr = new Int32Array(outW);
  const fxArr = new Float32Array(outW);
  for (let x = 0; x < outW; x++) {
    const sx = Math.max(0, Math.min(srcW - 1.0001, (x + 0.5) * scaleX - 0.5));
    const ix = sx | 0;
    x0Arr[x] = ix;
    x1Arr[x] = ix + 1 < srcW ? ix + 1 : ix;
    fxArr[x] = sx - ix;
  }

  for (let y = 0; y < outH; y++) {
    const sy = Math.max(0, Math.min(srcH - 1.0001, (y + 0.5) * scaleY - 0.5));
    const iy = sy | 0;
    const fy = sy - iy;
    const fy1 = 1 - fy;
    const r0 = iy * srcW;
    const r1 = (iy + 1 < srcH ? iy + 1 : iy) * srcW;
    const dstRow = y * outW;
    for (let x = 0; x < outW; x++) {
      const x0 = x0Arr[x];
      const x1 = x1Arr[x];
      const fx = fxArr[x];
      const fx1 = 1 - fx;
      const raw =
        (data[r0 + x0] * fx1 + data[r0 + x1] * fx) * fy1 +
        (data[r1 + x0] * fx1 + data[r1 + x1] * fx) * fy;
      if (!Number.isFinite(raw)) {
        out[dstRow + x] = 0;
        continue;
      }
      const scaled = (raw - minVal) * invSpan255;
      out[dstRow + x] = scaled <= 0 ? 0 : scaled >= 255 ? 255 : Math.round(scaled);
    }
  }
  return out;
}

function encodeGrayscaleToPng(gray: Buffer, width: number, height: number): Buffer {
  const outPng = new PNG({ width, height, colorType: 6, inputHasAlpha: true });
  const dst = outPng.data;
  for (let i = 0; i < width * height; i++) {
    const byte = gray[i];
    const idx = i * 4;
    dst[idx] = byte;
    dst[idx + 1] = byte;
    dst[idx + 2] = byte;
    dst[idx + 3] = 255;
  }
  return PNG.sync.write(outPng, { deflateLevel: 1, filterType: 0 });
}

async function inferModnetDirect(
  pixels: Uint8Array | Buffer,
  width: number,
  height: number,
  channels: 3 | 4,
  maxDim: number
): Promise<RawMaskOutput> {
  return runOnCpuQueue(async () => {
    const session = await ensureModnetSession();
    const clampedMax = Math.max(256, Math.min(448, maxDim));
    const scale = Math.min(1, clampedMax / Math.max(width, height));
    const iw = Math.max(160, Math.round((width * scale) / 32) * 32);
    const ih = Math.max(160, Math.round((height * scale) / 32) * 32);

    const key = `${iw}x${ih}`;
    let tensorBuf = modnetTensorBuffers.get(key);
    if (!tensorBuf) {
      if (modnetTensorBuffers.size > 6) modnetTensorBuffers.clear();
      tensorBuf = new Float32Array(3 * iw * ih);
      modnetTensorBuffers.set(key, tensorBuf);
    }

    fillPlanarBilinearTensor(pixels, width, height, channels, iw, ih, tensorBuf, 1 / 127.5, -1);

    const inputName = session.inputNames[0] || "input";
    const outputName = session.outputNames[0] || "output";
    const inputTensor = new ort.Tensor("float32", tensorBuf, [1, 3, ih, iw]);
    const outputs = await session.run({ [inputName]: inputTensor });
    const outTensor = outputs[outputName];
    const dims = outTensor.dims as number[];
    const outH = dims[dims.length - 2];
    const outW = dims[dims.length - 1];
    modnetWarmed = true;

    return {
      maskBytes: encodeMaskTensorToGrayscaleBytes(
        outTensor.data as Float32Array,
        outW,
        outH,
        outW,
        outH,
        false
      ),
      width: outW,
      height: outH,
    };
  });
}

async function runRmbgInsideSession(
  pixels: Uint8Array | Buffer,
  width: number,
  height: number,
  channels: 3 | 4
): Promise<RawMaskOutput> {
  const session = await ensureRmbgSession();
  const inSize = activeRmbgInputSize;

  // Direct fixed-point resize into pre-allocated CHW float32 buffer (320x320 runs in ~540ms vs ~6.3-9s @ 1024px)
  fillPlanarBilinearTensor(
    pixels,
    width,
    height,
    channels,
    inSize,
    inSize,
    rmbgTensorBuffer,
    1 / 255,
    -0.5
  );

  const inputName = session.inputNames[0] || "input";
  const outputName = session.outputNames[0] || "output";
  const inputTensor = new ort.Tensor("float32", rmbgTensorBuffer, [1, 3, inSize, inSize]);
  const outputs = await session.run({ [inputName]: inputTensor });
  const outTensor = outputs[outputName];
  const dims = outTensor.dims as number[];
  const outH = dims[dims.length - 2];
  const outW = dims[dims.length - 1];

  const outScale = Math.min(1, 384 / Math.max(width, height));
  const retW = Math.max(32, Math.round(width * outScale));
  const retH = Math.max(32, Math.round(height * outScale));

  return {
    maskBytes: encodeMaskTensorToGrayscaleBytes(
      outTensor.data as Float32Array,
      outW,
      outH,
      retW,
      retH,
      true
    ),
    width: retW,
    height: retH,
  };
}

async function runModnetInsideSession(
  pixels: Uint8Array | Buffer,
  width: number,
  height: number,
  channels: 3 | 4,
  maxDim: number
): Promise<RawMaskOutput> {
  const session = await ensureModnetSession();
  const clampedMax = Math.max(256, Math.min(448, maxDim));
  const scale = Math.min(1, clampedMax / Math.max(width, height));
  const iw = Math.max(160, Math.round((width * scale) / 32) * 32);
  const ih = Math.max(160, Math.round((height * scale) / 32) * 32);

  const key = `${iw}x${ih}`;
  let tensorBuf = modnetTensorBuffers.get(key);
  if (!tensorBuf) {
    if (modnetTensorBuffers.size > 6) modnetTensorBuffers.clear();
    tensorBuf = new Float32Array(3 * iw * ih);
    modnetTensorBuffers.set(key, tensorBuf);
  }

  fillPlanarBilinearTensor(pixels, width, height, channels, iw, ih, tensorBuf, 1 / 127.5, -1);

  const inputName = session.inputNames[0] || "input";
  const outputName = session.outputNames[0] || "output";
  const inputTensor = new ort.Tensor("float32", tensorBuf, [1, 3, ih, iw]);
  const outputs = await session.run({ [inputName]: inputTensor });
  const outTensor = outputs[outputName];
  const dims = outTensor.dims as number[];
  const outH = dims[dims.length - 2];
  const outW = dims[dims.length - 1];
  modnetWarmed = true;

  return {
    maskBytes: encodeMaskTensorToGrayscaleBytes(
      outTensor.data as Float32Array,
      outW,
      outH,
      outW,
      outH,
      false
    ),
    width: outW,
    height: outH,
  };
}

async function inferRmbgDirect(
  pixels: Uint8Array | Buffer,
  width: number,
  height: number,
  channels: 3 | 4,
  shouldSkip?: () => boolean
): Promise<RawMaskOutput | null> {
  return runOnCpuQueue(async () => {
    if (shouldSkip?.()) return null;
    return await runRmbgInsideSession(pixels, width, height, channels);
  });
}

export async function runModnetMask(imagePngBase64: string): Promise<Buffer> {
  const { pixels, width, height, channels } = decodePngBase64ToPixels(imagePngBase64);
  const res = await inferModnetDirect(pixels, width, height, channels, 448);
  return encodeGrayscaleToPng(res.maskBytes, res.width, res.height);
}

export async function runModnetRawMask(
  buffer: Buffer,
  width: number,
  height: number,
  channels = 4,
  options?: { maxDim?: number }
): Promise<RawMaskOutput> {
  const { ch } = validateRawBuffer(buffer, width, height, channels);
  const maxDim = options?.maxDim ?? 448;
  const cacheKey = computeBufferKey("modnet", buffer, width, height, ch, String(maxDim));
  const cached = modnetMaskCache.get(cacheKey);
  if (cached) return cached;

  const out = await inferModnetDirect(buffer, width, height, ch, maxDim);
  cacheMask(modnetMaskCache, cacheKey, out);
  return out;
}

export async function runRmbgMask(imagePngBase64: string): Promise<Buffer> {
  const { pixels, width, height, channels } = decodePngBase64ToPixels(imagePngBase64);
  const res = await inferRmbgDirect(pixels, width, height, channels);
  if (!res) throw new Error("RMBG-1.4 request aborted.");
  return encodeGrayscaleToPng(res.maskBytes, res.width, res.height);
}

export async function runRmbgRawMask(
  buffer: Buffer,
  width: number,
  height: number,
  channels = 4,
  options?: { shouldSkip?: () => boolean }
): Promise<RawMaskOutput | null> {
  const { ch } = validateRawBuffer(buffer, width, height, channels);
  const cacheKey = computeBufferKey("rmbg", buffer, width, height, ch);
  const cached = rmbgMaskCache.get(cacheKey);
  if (cached) return cached;

  const out = await inferRmbgDirect(buffer, width, height, ch, options?.shouldSkip);
  if (out) {
    cacheMask(rmbgMaskCache, cacheKey, out);
  }
  return out;
}

/**
 * Executes BOTH MODNet (fp32 @ 320/384px) and RMBG-1.4 (fast 320px graph) in one single
 * atomic call (~660-830ms combined on 2 CPU cores) so all 3 models (with browser MediaPipe)
 * complete together under 1 second with zero deferred Stage 2 background work.
 */
export async function runAllRawMasks(
  buffer: Buffer,
  width: number,
  height: number,
  channels = 4,
  options?: { maxDim?: number; shouldSkip?: () => boolean }
): Promise<{ modnet: RawMaskOutput; rmbg: RawMaskOutput } | null> {
  const { ch } = validateRawBuffer(buffer, width, height, channels);
  const maxDim = options?.maxDim ?? 320;
  const modKey = computeBufferKey("modnet", buffer, width, height, ch, String(maxDim));
  const rmbgKey = computeBufferKey("rmbg", buffer, width, height, ch);

  const cachedMod = modnetMaskCache.get(modKey);
  const cachedRmbg = rmbgMaskCache.get(rmbgKey);
  if (cachedMod && cachedRmbg) {
    return { modnet: cachedMod, rmbg: cachedRmbg };
  }

  return runOnCpuQueue(async () => {
    if (options?.shouldSkip?.()) return null;
    const modnet =
      cachedMod ?? (await runModnetInsideSession(buffer, width, height, ch, maxDim));
    if (!cachedMod) cacheMask(modnetMaskCache, modKey, modnet);

    if (options?.shouldSkip?.()) return null;
    const rmbg =
      cachedRmbg ?? (await runRmbgInsideSession(buffer, width, height, ch));
    if (!cachedRmbg) cacheMask(rmbgMaskCache, rmbgKey, rmbg);

    return { modnet, rmbg };
  });
}
