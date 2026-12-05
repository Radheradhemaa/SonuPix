type LoadedWorkerModel = {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  model: any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  Tensor: any;
};

export type SegWorkerRequest =
  | { type: "warmup"; model: "modnet" | "rmbg" }
  | {
      type: "infer";
      id: number;
      model: "modnet" | "rmbg";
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

async function loadModel(
  modelId: "Xenova/modnet" | "briaai/RMBG-1.4"
): Promise<LoadedWorkerModel> {
  const { AutoModel, Tensor, env } = await import("@huggingface/transformers");
  env.allowLocalModels = false;
  env.allowRemoteModels = true;
  env.useBrowserCache = true;

  if (env.backends?.onnx?.wasm) {
    if (!globalThis.crossOriginIsolated) {
      env.backends.onnx.wasm.numThreads = 1;
    }
    const ver = env.backends.onnx.versions?.web;
    if (ver) {
      const prefix = `https://cdn.jsdelivr.net/npm/onnxruntime-web@${ver}/dist/`;
      env.backends.onnx.wasm.wasmPaths = {
        mjs: `${prefix}ort-wasm-simd-threaded.mjs`,
        wasm: `${prefix}ort-wasm-simd-threaded.wasm`,
      };
    }
  }

  const model = await withTimeout(
    AutoModel.from_pretrained(modelId, {
      dtype: "q8",
      device: "wasm",
    }),
    25000,
    `Load ${modelId}`
  );

  return { model, Tensor };
}

function getModnet(): Promise<LoadedWorkerModel> {
  if (!modnetPromise) {
    modnetPromise = loadModel("Xenova/modnet").catch((err) => {
      modnetPromise = null;
      throw err;
    });
  }
  return modnetPromise;
}

function getRmbg(): Promise<LoadedWorkerModel> {
  if (!rmbgPromise) {
    rmbgPromise = loadModel("briaai/RMBG-1.4").catch((err) => {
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
        await getModnet();
      } else {
        await getRmbg();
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
        msg.model === "modnet" ? await getModnet() : await getRmbg();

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
          return res.output;
        }),
        msg.model === "modnet" ? 12000 : 30000,
        `Infer ${msg.model}`
      );

      const [, , outH, outW] = output.dims as number[];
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
