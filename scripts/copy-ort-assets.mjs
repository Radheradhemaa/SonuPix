import fs from 'node:fs';
import path from 'node:path';

const ortDistDir = path.resolve(process.cwd(), 'node_modules/onnxruntime-web/dist');
const outDir = path.resolve(process.cwd(), 'dist/ort');

const REQUIRED_ORT_FILES = [
  'ort-wasm-simd-threaded.asyncify.wasm',
  'ort-wasm-simd-threaded.asyncify.mjs',
];

fs.mkdirSync(outDir, { recursive: true });

for (const fileName of REQUIRED_ORT_FILES) {
  const src = path.join(ortDistDir, fileName);
  const dest = path.join(outDir, fileName);
  if (!fs.existsSync(src)) {
    throw new Error(`Missing required ONNX Runtime asset: ${src}`);
  }
  fs.copyFileSync(src, dest);
  const sizeMb = (fs.statSync(dest).size / (1024 * 1024)).toFixed(2);
  console.log(`Copied ${fileName} (${sizeMb} MB) -> dist/ort/`);
}
