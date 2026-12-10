import ortWasmUrl from "@/node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.asyncify.wasm?url";

type LoadedWorkerModel = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Tensor: any;
};

export type SegWorkerRequest =
  | { type: "warmup"; model: "modnet" | "rmbg"; origin?: string }
  | {
      type: "infer";
      id: number;
      model: "modnet" | "rmbg";
      origin?: string;
      rgbaBuffer: ArrayBuffer;
      iw: number;
      ih: number;
    };

export type SegWorkerResponse =
  | { type: "warmed"; model: "modnet" | "rmbg"; ok: boolean }
  | {
      type: "result";
      id: number;
      maskW: number;
      maskH: number;
      dataBuffer: ArrayBuffer;
      minMaxNormalize: boolean;
    }
  | {
      type: "error";
      id: number;
      message: string;
    };

let modnetPromise: Promise<LoadedWorkerModel> | null = null;
let rmbgPromise: Promise<LoadedWorkerModel> | null = null;
let inferChain: Promise<unknown> = Promise.resolve();
let envConfigured = false;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error(`${label} timed out after ${ms}ms`)),
      ms
    );
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const run = inferChain.then(task, task);
  inferChain = run.catch(() => undefined);
  return run;
}

function resolveOrigin(explicitOrigin?: string): string {
  if (explicitOrigin && explicitOrigin !== "null") {
    return explicitOrigin.replace(/\/+$/, "");
  }
  if (typeof self !== "undefined" && self.location?.origin && self.location.origin !== "null") {
    return self.location.origin.replace(/\/+$/, "");
  }
  return "";
}

function resolveWasmUrl(origin: string): string {
  if (/^(https?:|blob:|data:)/i.test(ortWasmUrl)) return ortWasmUrl;
  if (origin && ortWasmUrl.startsWith("/")) return `${origin}${ortWasmUrl}`;
  return ortWasmUrl;
}

async function loadModel(
  modelId: "Xenova/modnet" | "briaai/RMBG-1.4",
  originHint?: string
): Promise<LoadedWorkerModel> {
  const { AutoModel, Tensor, env } = await import("@huggingface/transformers");
  const origin = resolveOrigin(originHint);

  if (!envConfigured) {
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
        wasm: resolveWasmUrl(origin),
      };
    }
    envConfigured = true;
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

function getModnet(origin?: string): Promise<LoadedWorkerModel> {
  if (!modnetPromise) {
    modnetPromise = loadModel("Xenova/modnet", origin).catch((err) => {
      modnetPromise = null;
      throw err;
    });
  }
  return modnetPromise;
}

function getRmbg(origin?: string): Promise<LoadedWorkerModel> {
  if (!rmbgPromise) {
    rmbgPromise = loadModel("briaai/RMBG-1.4", origin).catch((err) => {
      rmbgPromise = null;
      throw err;
    });
  }
  return rmbgPromise;
}

function buildChwTensor(
  rgbaBuffer: ArrayBuffer,
  iw: number,
  ih: number,
  mode: "modnet" | "rmbg",
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  TensorCtor: any
) {
  const rgba = new Uint8ClampedArray(rgbaBuffer);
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

self.onmessage = async (event: MessageEvent<SegWorkerRequest>) => {
  const msg = event.data;

  if (msg.type === "warmup") {
    try {
      if (msg.model === "modnet") {
        await getModnet(msg.origin);
      } else {
        await getRmbg(msg.origin);
      }
      const reply: SegWorkerResponse = {
        type: "warmed",
        model: msg.model,
        ok: true,
      };
      (self as unknown as Worker).postMessage(reply);
    } catch {
      const reply: SegWorkerResponse = {
        type: "warmed",
        model: msg.model,
        ok: false,
      };
      (self as unknown as Worker).postMessage(reply);
    }
    return;
  }

  if (msg.type === "infer") {
    try {
      const { model, Tensor } =
        msg.model === "modnet"
          ? await getModnet(msg.origin)
          : await getRmbg(msg.origin);

      const pixelValues = buildChwTensor(
        msg.rgbaBuffer,
        msg.iw,
        msg.ih,
        msg.model,
        Tensor
      );

      const output = await withTimeout(
        enqueue(async () => {
          const res = await model({ input: pixelValues });
          const firstKey = Object.keys(res)[0];
          const out = res.output ?? (firstKey ? res[firstKey] : null);
          if (!out) {
            throw new Error(`Model ${msg.model} returned empty output tensor.`);
          }
          return out;
        }),
        msg.model === "modnet" ? 25000 : 60000,
        `Infer ${msg.model}`
      );

      const dims = output.dims as number[];
      const outH = dims[dims.length - 2] ?? msg.ih;
      const outW = dims[dims.length - 1] ?? msg.iw;
      const srcFloat = output.data as Float32Array;
      const copy = new Float32Array(srcFloat.length);
      copy.set(srcFloat);

      const reply: SegWorkerResponse = {
        type: "result",
        id: msg.id,
        maskW: outW,
        maskH: outH,
        dataBuffer: copy.buffer,
        minMaxNormalize: msg.model === "rmbg",
      };
      (self as unknown as Worker).postMessage(reply, [copy.buffer]);
    } catch (err) {
      const reply: SegWorkerResponse = {
        type: "error",
        id: msg.id,
        message: err instanceof Error ? err.message : "Worker segmentation error.",
      };
      (self as unknown as Worker).postMessage(reply);
    }
  }
};
