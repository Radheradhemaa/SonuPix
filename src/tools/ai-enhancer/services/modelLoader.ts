import * as ort from 'onnxruntime-web/webgpu';
import type { ExecutionBackend, FaceModelId } from '../types';
import { detectDeviceProfile, throwIfAborted } from '../utils/memoryManager';

const CACHE_NAME = 'sonupix-ai-enhancer-models-v1';

export interface ModelSpec {
  id: string;
  label: string;
  localUrl?: string;
  localParts?: string[];
  remoteUrl: string;
  approxBytes: number;
  license: string;
}

export const ENHANCER_MODELS: Record<'esrgan' | 'yunet' | FaceModelId, ModelSpec> = {
  esrgan: {
    id: 'realesr-general-x4v3',
    label: 'Real-ESRGAN x4v3 (Super-Resolution)',
    localUrl: '/models/enhancer/realesr-general-x4v3.onnx',
    remoteUrl: 'https://huggingface.co/CoderViking/realesr-general-x4v3-onnx/resolve/main/realesr-general-x4v3.onnx',
    approxBytes: 4_866_417,
    license: 'BSD-3-Clause',
  },
  yunet: {
    id: 'yunet-2023mar',
    label: 'YuNet Face & Landmark Detector',
    localUrl: '/models/enhancer/yunet_2023mar.onnx',
    remoteUrl: 'https://huggingface.co/cgb/photo-restore-onnx/resolve/main/yunet_2023mar.onnx',
    approxBytes: 232_589,
    license: 'MIT',
  },
  'restoreformer-int8': {
    id: 'restoreformer-pp-int8',
    label: 'RestoreFormer++ INT8 (Fast Face Restore)',
    localUrl: '/models/enhancer/restoreformer_pp_int8w.onnx',
    remoteUrl: 'https://huggingface.co/Saimon8420/restoreformer-pp-web/resolve/main/restoreformer_pp_int8w.onnx',
    approxBytes: 74_375_477,
    license: 'Apache-2.0',
  },
  'gfpgan-fp16': {
    id: 'gfpgan-v1.4-fp16',
    label: 'GFPGAN v1.4 FP16 (High Quality Face Restore)',
    localParts: [
      '/models/enhancer/gfpgan_v1.4_fp16.onnx.part0',
      '/models/enhancer/gfpgan_v1.4_fp16.onnx.part1',
      '/models/enhancer/gfpgan_v1.4_fp16.onnx.part2',
    ],
    remoteUrl: 'https://huggingface.co/cgb/photo-restore-onnx/resolve/main/gfpgan_v1.4_fp16.onnx',
    approxBytes: 170_298_336,
    license: 'Apache-2.0',
  },
};

export interface ModelLoadProgress {
  modelId: string;
  label: string;
  loadedBytes: number;
  totalBytes: number;
  fromCache: boolean;
}

let ortInitPromise: Promise<void> | null = null;
let ortMjsBlobUrl: string | null = null;
let webGpuSupportedCache: boolean | null = null;

// Lazily held sessions (never preload heavy face models simultaneously)
const sessionCache = new Map<string, { session: ort.InferenceSession; backend: ExecutionBackend }>();
const inFlightModelBytes = new Map<string, Promise<ArrayBuffer>>();
const inFlightSessions = new Map<string, Promise<{ session: ort.InferenceSession; backend: ExecutionBackend; spec: ModelSpec }>>();
// Strictly serialize all InferenceSession.create calls so ORT never hits "multiple calls to 'initWasm()'"
let sessionCreateQueue: Promise<unknown> = Promise.resolve();

function enqueueSessionCreate<T>(task: () => Promise<T>): Promise<T> {
  const run = sessionCreateQueue.then(task, task);
  sessionCreateQueue = run.then(
    () => undefined,
    () => undefined
  );
  return run;
}

function isValidWasmBinary(buf: ArrayBuffer): boolean {
  if (buf.byteLength < 8) return false;
  const header = new Uint8Array(buf, 0, 4);
  return header[0] === 0x00 && header[1] === 0x61 && header[2] === 0x73 && header[3] === 0x6d;
}

function getOrtVersion(): string {
  const versions = (ort.env as unknown as { versions?: { web?: string; common?: string } }).versions;
  return versions?.web || versions?.common || '1.31.1';
}

function getOrtAssetUrls() {
  const ortVersion = getOrtVersion();
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const localWasmUrl = `${origin}/ort/ort-wasm-simd-threaded.asyncify.wasm?v=${ortVersion}`;
  const localMjsUrl = `${origin}/ort/ort-wasm-simd-threaded.asyncify.mjs?v=${ortVersion}`;
  const cdnBase = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ortVersion}/dist`;
  const unpkgBase = `https://unpkg.com/onnxruntime-web@${ortVersion}/dist`;
  return {
    ortVersion,
    localWasmUrl,
    localMjsUrl,
    cdnWasmUrl: `${cdnBase}/ort-wasm-simd-threaded.asyncify.wasm`,
    cdnMjsUrl: `${cdnBase}/ort-wasm-simd-threaded.asyncify.mjs`,
    unpkgWasmUrl: `${unpkgBase}/ort-wasm-simd-threaded.asyncify.wasm`,
  };
}

async function fetchHeadWithTimeout(url: string, timeoutMs = 3500): Promise<Response | null> {
  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = ctrl ? window.setTimeout(() => ctrl.abort(), timeoutMs) : undefined;
  try {
    return await fetch(url, {
      method: 'HEAD',
      credentials: 'same-origin',
      signal: ctrl?.signal,
    });
  } catch {
    return null;
  } finally {
    if (timer !== undefined) window.clearTimeout(timer);
  }
}

async function resolveOrtWasmUrl(localWasmUrl: string, cdnWasmUrl: string): Promise<string> {
  const head = await fetchHeadWithTimeout(localWasmUrl);
  if (!head) {
    // Offline or blocked HEAD — keep local first and let session retry fallback handle CDN
    return localWasmUrl;
  }
  if (head.status === 405) {
    // Server disallows HEAD; assume asset may exist and let GET/retry verify
    return localWasmUrl;
  }
  const contentType = (head.headers.get('content-type') || '').toLowerCase();
  const contentLength = Number(head.headers.get('content-length') || 0);
  const looksHtml = contentType.includes('text/html');
  const looksTooSmall = contentLength > 0 && contentLength < 100_000;
  if (head.ok && !looksHtml && !looksTooSmall) {
    return localWasmUrl;
  }
  console.warn(
    `[AI Enhancer] Local ORT WASM unavailable (HTTP ${head.status}, type=${contentType || 'unknown'}), switching to CDN fallback.`
  );
  return cdnWasmUrl;
}

async function resolveOrtMjsUrl(
  localMjsUrl: string,
  cdnMjsUrl: string,
  wasmTargetUrl: string
): Promise<string> {
  // In production builds (Vercel), prefer the real static /ort/*.mjs file when served
  // with a JavaScript MIME type so no blob: URL is needed under strict browser/CSP policies.
  if (import.meta.env.PROD) {
    const head = await fetchHeadWithTimeout(localMjsUrl);
    const contentType = (head?.headers.get('content-type') || '').toLowerCase();
    if (head?.ok && (contentType.includes('javascript') || contentType.includes('ecmascript'))) {
      return localMjsUrl;
    }
  }

  // Load the tiny ~53KB MJS glue via Vite ?raw -> Blob URL so Vite dev (and hosts returning
  // application/octet-stream for .mjs) never reject dynamic import().
  try {
    const mod = await import('onnxruntime-web/ort-wasm-simd-threaded.asyncify.mjs?raw');
    const rawSource = typeof mod.default === 'string' ? mod.default : '';
    if (rawSource.length > 100) {
      const patchedSource = rawSource.replaceAll(
        'import.meta.url',
        JSON.stringify(wasmTargetUrl)
      );
      if (ortMjsBlobUrl) {
        try {
          URL.revokeObjectURL(ortMjsBlobUrl);
        } catch {
          // Ignore revoke errors
        }
      }
      ortMjsBlobUrl = URL.createObjectURL(
        new Blob([patchedSource], { type: 'text/javascript' })
      );
      return ortMjsBlobUrl;
    }
  } catch {
    // Fallback: fetch raw text from /public/ort and wrap as Blob URL
    try {
      const res = await fetch(localMjsUrl, { credentials: 'same-origin', cache: 'reload' });
      if (res.ok) {
        const text = await res.text();
        if (text.length > 100 && !text.trimStart().startsWith('<')) {
          const patchedSource = text.replaceAll(
            'import.meta.url',
            JSON.stringify(wasmTargetUrl)
          );
          ortMjsBlobUrl = URL.createObjectURL(
            new Blob([patchedSource], { type: 'text/javascript' })
          );
          return ortMjsBlobUrl;
        }
      }
    } catch {
      // Fall through to CDN matching .mjs URL
    }
  }

  return cdnMjsUrl;
}

export function configureOrtRuntime(): Promise<void> {
  if (ortInitPromise) return ortInitPromise;

  ortInitPromise = (async () => {
    const { localWasmUrl, localMjsUrl, cdnWasmUrl, cdnMjsUrl } = getOrtAssetUrls();
    const wasmUrl = await resolveOrtWasmUrl(localWasmUrl, cdnWasmUrl);
    const mjsUrl = await resolveOrtMjsUrl(localMjsUrl, cdnMjsUrl, wasmUrl);

    ort.env.wasm.wasmPaths = {
      wasm: wasmUrl,
      mjs: mjsUrl,
    };
    const canThread = typeof crossOriginIsolated !== 'undefined' && crossOriginIsolated;
    ort.env.wasm.numThreads = canThread
      ? Math.min(4, Math.max(1, navigator.hardwareConcurrency || 2))
      : 1;
    // CRITICAL for Vercel / Vite production builds: keep proxy=false so ORT does NOT try to
    // spawn the code-split AiPhotoEnhancer chunk as an "ort-wasm-proxy-worker" (which crashes
    // inside the worker on DOM imports and permanently locks initWasm() as failed).
    // The pipeline already uses small tiled inference + yieldToMain() to keep the UI responsive.
    ort.env.wasm.proxy = false;
    ort.env.logLevel = 'error';
  })();

  return ortInitPromise;
}

export async function isWebGpuAvailable(): Promise<boolean> {
  if (webGpuSupportedCache !== null) return webGpuSupportedCache;
  try {
    const nav = navigator as Navigator & {
      gpu?: { requestAdapter: () => Promise<unknown | null> };
    };
    if (!nav?.gpu || typeof nav.gpu.requestAdapter !== 'function') {
      webGpuSupportedCache = false;
      return false;
    }
    const adapter = await nav.gpu.requestAdapter();
    webGpuSupportedCache = Boolean(adapter);
  } catch {
    webGpuSupportedCache = false;
  }
  return webGpuSupportedCache;
}

async function readFromCache(url: string): Promise<ArrayBuffer | null> {
  try {
    if (typeof caches === 'undefined') return null;
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(url);
    if (!match || !match.ok) return null;
    const buf = await match.arrayBuffer();
    if (buf.byteLength < 10_000 || isHtmlFallbackBuffer(buf)) {
      await cache.delete(url);
      return null;
    }
    return buf;
  } catch {
    return null;
  }
}

async function writeToCache(url: string, buffer: ArrayBuffer): Promise<void> {
  try {
    if (typeof caches === 'undefined') return;
    const cache = await caches.open(CACHE_NAME);
    const res = new Response(buffer, {
      headers: {
        'Content-Type': 'application/octet-stream',
        'Content-Length': String(buffer.byteLength),
      },
    });
    await cache.put(url, res);
  } catch {
    // Ignore storage quota / private mode failures
  }
}

async function fetchWithProgress(
  url: string,
  approxBytes: number,
  modelId: string,
  label: string,
  onProgress?: (p: ModelLoadProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  let response: Response | null = null;
  const maxAttempts = url.startsWith('http') ? 2 : 1;
  let lastFetchErr: unknown = null;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    throwIfAborted(signal);
    try {
      const res = await fetch(url, { signal });
      if (!res.ok) {
        if (res.status >= 400 && res.status < 500 && res.status !== 408 && res.status !== 429) {
          throw new Error(`HTTP ${res.status} while downloading ${label}`);
        }
        lastFetchErr = new Error(`HTTP ${res.status} while downloading ${label}`);
      } else {
        response = res;
        break;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      lastFetchErr = err;
      if (err instanceof Error && /^HTTP 4\d\d /.test(err.message)) throw err;
    }
    if (attempt + 1 < maxAttempts) {
      await new Promise((r) => window.setTimeout(r, 600));
    }
  }
  if (!response) {
    throw lastFetchErr instanceof Error
      ? lastFetchErr
      : new Error(`Network error while downloading ${label}`);
  }

  const headerLen = Number(response.headers.get('content-length') || 0);
  const totalBytes = headerLen > 0 ? headerLen : approxBytes;

  if (!response.body || typeof response.body.getReader !== 'function') {
    const buf = await response.arrayBuffer();
    onProgress?.({ modelId, label, loadedBytes: buf.byteLength, totalBytes: buf.byteLength, fromCache: false });
    return buf;
  }

  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let loaded = 0;
  let lastEmit = 0;

  while (true) {
    throwIfAborted(signal);
    const { done, value } = await reader.read();
    if (done) break;
    if (value) {
      chunks.push(value);
      loaded += value.byteLength;
      const now = performance.now();
      if (now - lastEmit > 80 || loaded >= totalBytes) {
        lastEmit = now;
        onProgress?.({
          modelId,
          label,
          loadedBytes: loaded,
          totalBytes: Math.max(totalBytes, loaded),
          fromCache: false,
        });
      }
    }
  }

  const combined = new Uint8Array(loaded);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return combined.buffer;
}

function isHtmlFallbackBuffer(buf: ArrayBuffer): boolean {
  const head = new TextDecoder().decode(new Uint8Array(buf.slice(0, 64))).trimStart().toLowerCase();
  return head.startsWith('<!doctype') || head.startsWith('<html');
}

async function fetchPartsWithProgress(
  parts: string[],
  approxBytes: number,
  modelId: string,
  label: string,
  onProgress?: (p: ModelLoadProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  const loadedPerPart = parts.map(() => 0);
  const approxPartBytes = Math.ceil(approxBytes / parts.length);
  let lastEmit = 0;

  const emitCombined = (force = false) => {
    const now = performance.now();
    const totalLoaded = loadedPerPart.reduce((sum, n) => sum + n, 0);
    if (force || now - lastEmit > 80 || totalLoaded >= approxBytes) {
      lastEmit = now;
      onProgress?.({
        modelId,
        label,
        loadedBytes: totalLoaded,
        totalBytes: Math.max(approxBytes, totalLoaded),
        fromCache: false,
      });
    }
  };

  const buffers = await Promise.all(
    parts.map(async (partUrl, idx) => {
      const partBuf = await fetchWithProgress(
        partUrl,
        approxPartBytes,
        modelId,
        label,
        (p) => {
          loadedPerPart[idx] = p.loadedBytes;
          emitCombined();
        },
        signal
      );
      if (partBuf.byteLength < 10_000 || isHtmlFallbackBuffer(partBuf)) {
        throw new Error(`Bundled model part ${partUrl} is unavailable.`);
      }
      loadedPerPart[idx] = partBuf.byteLength;
      emitCombined(true);
      return partBuf;
    })
  );

  const totalLength = buffers.reduce((sum, b) => sum + b.byteLength, 0);
  const combined = new Uint8Array(totalLength);
  let offset = 0;
  for (const buf of buffers) {
    combined.set(new Uint8Array(buf), offset);
    offset += buf.byteLength;
  }
  return combined.buffer;
}

async function fetchModelBytes(
  spec: ModelSpec,
  onProgress?: (p: ModelLoadProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  throwIfAborted(signal);

  // 1) Check persistent browser Cache API first for instant repeat runs
  const cachedRemote = await readFromCache(spec.remoteUrl);
  if (cachedRemote && cachedRemote.byteLength > 10_000) {
    onProgress?.({
      modelId: spec.id,
      label: spec.label,
      loadedBytes: cachedRemote.byteLength,
      totalBytes: cachedRemote.byteLength,
      fromCache: true,
    });
    return cachedRemote;
  }

  // 2) Try bundled local asset first (instant & zero external download)
  if (spec.localUrl) {
    try {
      const buf = await fetchWithProgress(
        spec.localUrl,
        spec.approxBytes,
        spec.id,
        spec.label,
        onProgress,
        signal
      );
      if (buf.byteLength > 10_000 && !isHtmlFallbackBuffer(buf)) {
        await writeToCache(spec.remoteUrl, buf);
        return buf;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Fall through to local parts / remote Hugging Face URL
    }
  }

  // 3) Try bundled multi-part local asset (kept < 100 MB per file for Git/hosting limits)
  if (spec.localParts && spec.localParts.length > 0) {
    try {
      const buf = await fetchPartsWithProgress(
        spec.localParts,
        spec.approxBytes,
        spec.id,
        spec.label,
        onProgress,
        signal
      );
      if (buf.byteLength > 10_000) {
        await writeToCache(spec.remoteUrl, buf);
        return buf;
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') throw err;
      // Fall through to remote Hugging Face URL
    }
  }

  // 4) Fallback: download from verified Hugging Face URL & store in browser Cache API
  const buf = await fetchWithProgress(
    spec.remoteUrl,
    spec.approxBytes,
    spec.id,
    spec.label,
    onProgress,
    signal
  );
  if (buf.byteLength < 10_000) {
    throw new Error(`Downloaded model file for ${spec.label} appears incomplete.`);
  }
  await writeToCache(spec.remoteUrl, buf);
  return buf;
}

async function loadModelBytesDeduplicated(
  spec: ModelSpec,
  onProgress?: (p: ModelLoadProgress) => void,
  signal?: AbortSignal
): Promise<ArrayBuffer> {
  // Only share the in-flight promise when caller has no abort signal that could cancel another caller
  if (!signal && inFlightModelBytes.has(spec.id)) {
    return inFlightModelBytes.get(spec.id)!;
  }
  const promise = fetchModelBytes(spec, onProgress, signal).finally(() => {
    if (inFlightModelBytes.get(spec.id) === promise) {
      inFlightModelBytes.delete(spec.id);
    }
  });
  if (!signal) {
    inFlightModelBytes.set(spec.id, promise);
  }
  return promise;
}

export async function loadOnnxSession(
  key: 'esrgan' | 'yunet' | FaceModelId,
  options: {
    preferWebGpu?: boolean;
    forceWasm?: boolean;
    onProgress?: (p: ModelLoadProgress) => void;
    signal?: AbortSignal;
  } = {}
): Promise<{ session: ort.InferenceSession; backend: ExecutionBackend; spec: ModelSpec }> {
  await configureOrtRuntime();
  const spec = ENHANCER_MODELS[key];
  const existing = sessionCache.get(spec.id);
  if (existing && (!options.forceWasm || existing.backend === 'wasm')) {
    return { session: existing.session, backend: existing.backend, spec };
  }
  if (!options.forceWasm && !options.signal && inFlightSessions.has(spec.id)) {
    return inFlightSessions.get(spec.id)!;
  }
  if (existing && options.forceWasm && existing.backend === 'webgpu') {
    sessionCache.delete(spec.id);
    try {
      await existing.session.release();
    } catch {
      // Ignore release errors
    }
  }

  const work = (async () => {
    const buffer = await loadModelBytesDeduplicated(spec, options.onProgress, options.signal);
    throwIfAborted(options.signal);

    return enqueueSessionCreate(async () => {
      throwIfAborted(options.signal);

      // Re-check cache in case a queued call already created this exact session
      const cachedNow = sessionCache.get(spec.id);
      if (cachedNow && (!options.forceWasm || cachedNow.backend === 'wasm')) {
        return { session: cachedNow.session, backend: cachedNow.backend, spec };
      }

      const tryWebGpu =
        !options.forceWasm &&
        !detectDeviceProfile().isMobile &&
        !ort.env.wasm.proxy &&
        (options.preferWebGpu ?? true) &&
        (await isWebGpuAvailable());
      const bytes = new Uint8Array(buffer);

      if (tryWebGpu) {
        try {
          const session = await ort.InferenceSession.create(bytes, {
            executionProviders: ['webgpu'],
            graphOptimizationLevel: 'all',
            logSeverityLevel: 3, // Error+ only (suppresses harmless VerifyEachNodeIsAssignedToAnEp warnings)
          });
          sessionCache.set(spec.id, { session, backend: 'webgpu' });
          return { session, backend: 'webgpu' as ExecutionBackend, spec };
        } catch (gpuErr) {
          console.warn(`[AI Enhancer] WebGPU init failed for ${spec.id}, falling back to WASM:`, gpuErr);
        }
      }

      throwIfAborted(options.signal);

      const createWasmSession = async (modelBytes: Uint8Array = bytes) => {
        const session = await ort.InferenceSession.create(modelBytes, {
          executionProviders: ['wasm'],
          graphOptimizationLevel: 'all',
          logSeverityLevel: 3,
        });
        sessionCache.set(spec.id, { session, backend: 'wasm' });
        return { session, backend: 'wasm' as ExecutionBackend, spec };
      };

      const getRetryBytes = async (): Promise<Uint8Array> =>
        bytes.byteLength > 0
          ? bytes
          : new Uint8Array(
              await loadModelBytesDeduplicated(spec, options.onProgress, options.signal)
            );

      try {
        return await createWasmSession();
      } catch (wasmErr) {
        const firstMsg = wasmErr instanceof Error ? wasmErr.message : String(wasmErr);

        // Recover cleanly if another ORT call finished initWasm() concurrently
        if (/multiple calls to ['"]?initWasm/i.test(firstMsg)) {
          await new Promise((r) => setTimeout(r, 250));
          throwIfAborted(options.signal);
          try {
            return await createWasmSession(await getRetryBytes());
          } catch (retryInitErr) {
            if (retryInitErr instanceof DOMException && retryInitErr.name === 'AbortError') {
              throw retryInitErr;
            }
          }
        }

        // Recover if proxy worker fails to spawn in a restricted environment
        if (ort.env.wasm.proxy && /worker|proxy|script source|blob|import/i.test(firstMsg)) {
          try {
            ort.env.wasm.proxy = false;
            return await createWasmSession(await getRetryBytes());
          } catch (noProxyErr) {
            if (noProxyErr instanceof DOMException && noProxyErr.name === 'AbortError') {
              throw noProxyErr;
            }
          }
        }

        // Recover automatically if a host lacked /ort/*.wasm, returned HTML, or had a stale cached binary
        if (
          /null function|signature mismatch|magic word|instantiate|wasm|fetch|backend|network|mime|404/i.test(
            firstMsg
          )
        ) {
          const { localWasmUrl, cdnWasmUrl, unpkgWasmUrl } = getOrtAssetUrls();
          const candidates = [localWasmUrl, cdnWasmUrl, unpkgWasmUrl];
          for (const wasmCandidate of candidates) {
            try {
              const isSameOrigin = wasmCandidate === localWasmUrl;
              const res = await fetch(wasmCandidate, {
                credentials: isSameOrigin ? 'same-origin' : 'omit',
                cache: isSameOrigin ? 'reload' : 'default',
                signal: options.signal,
              });
              if (!res.ok) continue;
              const binary = await res.arrayBuffer();
              if (!isValidWasmBinary(binary)) continue;
              ort.env.wasm.wasmBinary = binary;
              if (ort.env.wasm.wasmPaths && typeof ort.env.wasm.wasmPaths === 'object') {
                ort.env.wasm.wasmPaths = {
                  ...ort.env.wasm.wasmPaths,
                  wasm: wasmCandidate,
                };
              }
              return await createWasmSession(await getRetryBytes());
            } catch (retryErr) {
              if (retryErr instanceof DOMException && retryErr.name === 'AbortError') throw retryErr;
              // Try next candidate URL
            }
          }
        }

        throw new Error(`Failed to initialize ${spec.label} on WebGPU/WASM: ${firstMsg}`);
      }
    });
  })();

  if (!options.forceWasm && !options.signal) {
    inFlightSessions.set(spec.id, work);
    void work.finally(() => {
      if (inFlightSessions.get(spec.id) === work) {
        inFlightSessions.delete(spec.id);
      }
    });
  }

  return work;
}

/**
 * Quietly caches raw model bytes (YuNet, Real-ESRGAN, and selected face model)
 * sequentially in the browser Cache API without calling initWasm() concurrently
 * or compiling heavy ONNX graphs on upload.
 */
export async function preloadEnhancerModels(faceModel: FaceModelId): Promise<void> {
  try {
    await configureOrtRuntime();
    const keys: Array<'yunet' | 'esrgan' | FaceModelId> = ['yunet', 'esrgan', faceModel];
    const isMobile = detectDeviceProfile().isMobile;
    for (const key of keys) {
      const spec = ENHANCER_MODELS[key];
      if (!spec || sessionCache.has(spec.id)) continue;
      // Avoid stalling mobile devices with surprise large remote model downloads while idle;
      // large remote models download on demand when the user taps Enhance.
      const hasLocalAsset = Boolean(spec.localUrl || (spec.localParts && spec.localParts.length > 0));
      if (isMobile && spec.approxBytes > 20 * 1024 * 1024 && !hasLocalAsset) continue;
      if (isMobile && (key === 'restoreformer-int8' || key === 'gfpgan-fp16')) continue;
      const cached = await readFromCache(spec.remoteUrl);
      if (!cached) {
        await loadModelBytesDeduplicated(spec).catch(() => {});
      }
    }
  } catch {
    // Non-fatal background warm-up
  }
}

export async function isModelCached(key: 'esrgan' | 'yunet' | FaceModelId): Promise<boolean> {
  const spec = ENHANCER_MODELS[key];
  if (sessionCache.has(spec.id)) return true;
  if (spec.localUrl || (spec.localParts && spec.localParts.length > 0)) return true;
  try {
    if (typeof caches === 'undefined') return false;
    const cache = await caches.open(CACHE_NAME);
    const match = await cache.match(spec.remoteUrl);
    return Boolean(match && match.ok);
  } catch {
    return false;
  }
}

export async function releaseFaceModelSessions(keepId?: string): Promise<void> {
  for (const id of ['restoreformer-pp-int8', 'gfpgan-v1.4-fp16']) {
    if (id === keepId) continue;
    const entry = sessionCache.get(id);
    if (entry) {
      sessionCache.delete(id);
      try {
        await entry.session.release();
      } catch {
        // Ignore release errors
      }
    }
  }
}

export async function clearEnhancerModelCache(): Promise<void> {
  for (const [, entry] of sessionCache) {
    try {
      await entry.session.release();
    } catch {
      // Ignore
    }
  }
  sessionCache.clear();
  try {
    if (typeof caches !== 'undefined') {
      await caches.delete(CACHE_NAME);
    }
  } catch {
    // Ignore
  }
}
