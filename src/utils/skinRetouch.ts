import { PhotoLandmarks, TouchUpTool } from "../types/passport";

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function hashNoise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

/**
 * Applies fast local skin retouching (acne/pimple harmonic heal, dark/black spot lift,
 * or edge-preserving bilateral skin smoothing) onto `retouchCanvas` at `(cx, cy)`.
 */
export function applySkinRetouchStamp(opts: {
  tool: Exclude<TouchUpTool, "none" | "erase" | "restore">;
  baseSource: HTMLImageElement | HTMLCanvasElement;
  retouchCanvas: HTMLCanvasElement;
  cx: number;
  cy: number;
  radius: number;
}): void {
  const { tool, baseSource, retouchCanvas, cx, cy, radius } = opts;
  const rw = retouchCanvas.width;
  const rh = retouchCanvas.height;
  const r = Math.max(3.5, radius);

  const outerPad = tool === "smooth" ? Math.ceil(r * 1.45) : Math.ceil(r * 1.85);
  const x0 = Math.max(0, Math.floor(cx - outerPad));
  const y0 = Math.max(0, Math.floor(cy - outerPad));
  const x1 = Math.min(rw - 1, Math.ceil(cx + outerPad));
  const y1 = Math.min(rh - 1, Math.ceil(cy + outerPad));
  const patchW = x1 - x0 + 1;
  const patchH = y1 - y0 + 1;
  if (patchW <= 2 || patchH <= 2) return;

  const srcW =
    baseSource instanceof HTMLImageElement
      ? baseSource.naturalWidth
      : baseSource.width;
  const srcH =
    baseSource instanceof HTMLImageElement
      ? baseSource.naturalHeight
      : baseSource.height;

  // Render composite patch (portrait + prior retouch strokes) into tiny scratch canvas
  const patchCanvas = document.createElement("canvas");
  patchCanvas.width = patchW;
  patchCanvas.height = patchH;
  const pCtx = patchCanvas.getContext("2d", { willReadFrequently: true })!;

  const scaleX = srcW / rw;
  const scaleY = srcH / rh;
  pCtx.drawImage(
    baseSource,
    x0 * scaleX,
    y0 * scaleY,
    patchW * scaleX,
    patchH * scaleY,
    0,
    0,
    patchW,
    patchH
  );
  pCtx.drawImage(retouchCanvas, x0, y0, patchW, patchH, 0, 0, patchW, patchH);

  const srcData = pCtx.getImageData(0, 0, patchW, patchH).data;
  const rCtx = retouchCanvas.getContext("2d", { willReadFrequently: true })!;
  const outImg = rCtx.getImageData(x0, y0, patchW, patchH);
  const out = outImg.data;

  const localCx = cx - x0;
  const localCy = cy - y0;

  if (tool === "acne" || tool === "blackspot") {
    const innerRing = Math.max(r * 1.03, r + 1.2);
    const outerRing = Math.max(r * 1.65, innerRing + 3);

    const rawSamples: Array<{
      px: number;
      py: number;
      r: number;
      g: number;
      b: number;
      lum: number;
      redness: number;
    }> = [];

    const step = patchW > 54 ? 2 : 1;
    for (let py = 0; py < patchH; py += step) {
      const dy = py - localCy;
      for (let px = 0; px < patchW; px += step) {
        const dx = px - localCx;
        const dist = Math.hypot(dx, dy);
        if (dist < innerRing || dist > outerRing) continue;
        const idx = (py * patchW + px) * 4;
        const pr = srcData[idx];
        const pg = srcData[idx + 1];
        const pb = srcData[idx + 2];
        const lum = 0.299 * pr + 0.587 * pg + 0.114 * pb;
        const redness = pr - (pg + pb) * 0.5;
        rawSamples.push({ px, py, r: pr, g: pg, b: pb, lum, redness });
      }
    }

    if (rawSamples.length < 4) return;

    // Filter out dark blemishes/hair and bright specular highlights to isolate healthy perimeter skin
    rawSamples.sort((a, b) => a.lum - b.lum);
    const loCut =
      tool === "blackspot"
        ? Math.floor(rawSamples.length * 0.40)
        : Math.floor(rawSamples.length * 0.24);
    const hiCut = Math.ceil(rawSamples.length * 0.88);
    let healthy = rawSamples.slice(loCut, Math.max(loCut + 3, hiCut));

    // Reject inflamed red halo outliers when healing acne/pimples
    if (tool === "acne" && healthy.length >= 8) {
      const byRed = [...healthy].sort((a, b) => a.redness - b.redness);
      healthy = byRed.slice(0, Math.max(4, Math.ceil(byRed.length * 0.72)));
    }

    // Downsample perimeter points evenly up to 42 anchors so harmonic IDW runs in <1ms
    const stride = Math.max(1, Math.floor(healthy.length / 42));
    const anchors = healthy.filter((_, idx) => idx % stride === 0);
    const softenDistSq = Math.max(4, r * 0.36 * (r * 0.36));

    const rMinX = Math.max(0, Math.floor(localCx - r));
    const rMaxX = Math.min(patchW - 1, Math.ceil(localCx + r));
    const rMinY = Math.max(0, Math.floor(localCy - r));
    const rMaxY = Math.min(patchH - 1, Math.ceil(localCy + r));

    for (let py = rMinY; py <= rMaxY; py++) {
      const dy = py - localCy;
      for (let px = rMinX; px <= rMaxX; px++) {
        const dx = px - localCx;
        const dist = Math.hypot(dx, dy);
        if (dist >= r) continue;

        const norm = dist / r;
        // Full 100% strength inside core [0..0.64r], smooth cubic Hermite feather in outer rim
        let strength = 1;
        if (norm > 0.64) {
          const t = (1 - norm) / 0.36;
          strength = t * t * (3 - 2 * t);
        }
        if (tool === "blackspot") {
          strength *= 0.92;
        }

        // Inverse-distance-squared interpolation from clean surrounding skin anchors preserves cheek curvature & lighting
        let wSum = 0;
        let tR = 0;
        let tG = 0;
        let tB = 0;
        for (let k = 0; k < anchors.length; k++) {
          const a = anchors[k];
          const adx = px - a.px;
          const ady = py - a.py;
          const w = 1 / (adx * adx + ady * ady + softenDistSq);
          wSum += w;
          tR += a.r * w;
          tG += a.g * w;
          tB += a.b * w;
        }
        if (wSum <= 0) continue;

        const interpR = tR / wSum;
        const interpG = tG / wSum;
        const interpB = tB / wSum;

        // Subtle organic skin micro-texture keeps healed spot looking natural instead of flat
        const microGrain = (hashNoise(x0 + px, y0 + py) - 0.5) * 3.0;
        let targetR = interpR + microGrain;
        let targetG = interpG + microGrain;
        let targetB = interpB + microGrain;

        const idx = (py * patchW + px) * 4;
        if (tool === "blackspot") {
          // For black spot tool, selectively lift darker pigment cleanly while preserving natural lighter pores
          const sr = srcData[idx];
          const sg = srcData[idx + 1];
          const sb = srcData[idx + 2];
          const sLum = 0.299 * sr + 0.587 * sg + 0.114 * sb;
          const cLum = 0.299 * interpR + 0.587 * interpG + 0.114 * interpB;
          const liftBias = clamp((cLum - sLum) / 18, 0.35, 1.0);
          const effective = strength * liftBias;
          targetR = sr * (1 - effective) + targetR * effective;
          targetG = sg * (1 - effective) + targetG * effective;
          targetB = sb * (1 - effective) + targetB * effective;
          strength = Math.max(strength * 0.78, effective);
        }

        const prevA = out[idx + 3] / 255;
        if (prevA > 0.02) {
          out[idx] = clampByte(out[idx] * (1 - strength) + targetR * strength);
          out[idx + 1] = clampByte(out[idx + 1] * (1 - strength) + targetG * strength);
          out[idx + 2] = clampByte(out[idx + 2] * (1 - strength) + targetB * strength);
          out[idx + 3] = Math.max(out[idx + 3], clampByte(strength * 255));
        } else {
          out[idx] = clampByte(targetR);
          out[idx + 1] = clampByte(targetG);
          out[idx + 2] = clampByte(targetB);
          out[idx + 3] = clampByte(strength * 255);
        }
      }
    }
  } else {
    // Edge-preserving bilateral skin smoothing brush inside circle
    const kR = Math.max(2, Math.min(6, Math.round(r * 0.38)));
    const colorSigmaSq = 2 * 26 * 26;
    const rMinX = Math.max(0, Math.floor(localCx - r));
    const rMaxX = Math.min(patchW - 1, Math.ceil(localCx + r));
    const rMinY = Math.max(0, Math.floor(localCy - r));
    const rMaxY = Math.min(patchH - 1, Math.ceil(localCy + r));

    for (let py = rMinY; py <= rMaxY; py++) {
      const dy = py - localCy;
      for (let px = rMinX; px <= rMaxX; px++) {
        const dx = px - localCx;
        const dist = Math.hypot(dx, dy);
        if (dist >= r) continue;

        const norm = dist / r;
        let strength = 0.88;
        if (norm > 0.56) {
          const t = (1 - norm) / 0.44;
          strength = 0.88 * (t * t * (3 - 2 * t));
        }

        const cIdx = (py * patchW + px) * 4;
        const cr = srcData[cIdx];
        const cg = srcData[cIdx + 1];
        const cb = srcData[cIdx + 2];

        let wSum = 0;
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;

        const ky0 = Math.max(0, py - kR);
        const ky1 = Math.min(patchH - 1, py + kR);
        const kx0 = Math.max(0, px - kR);
        const kx1 = Math.min(patchW - 1, px + kR);

        for (let ny = ky0; ny <= ky1; ny++) {
          const sdy = ny - py;
          for (let nx = kx0; nx <= kx1; nx++) {
            const sdx = nx - px;
            const nIdx = (ny * patchW + nx) * 4;
            const nr = srcData[nIdx];
            const ng = srcData[nIdx + 1];
            const nb = srcData[nIdx + 2];
            const diffSq =
              (nr - cr) * (nr - cr) +
              (ng - cg) * (ng - cg) +
              (nb - cb) * (nb - cb);
            const w =
              Math.exp(-(sdx * sdx + sdy * sdy) / (2 * kR * kR)) *
              Math.exp(-diffSq / colorSigmaSq);
            wSum += w;
            rSum += nr * w;
            gSum += ng * w;
            bSum += nb * w;
          }
        }

        if (wSum > 0) {
          const sR = rSum / wSum;
          const sG = gSum / wSum;
          const sB = bSum / wSum;
          const prevA = out[cIdx + 3] / 255;
          if (prevA > 0.02) {
            out[cIdx] = clampByte(out[cIdx] * (1 - strength) + sR * strength);
            out[cIdx + 1] = clampByte(out[cIdx + 1] * (1 - strength) + sG * strength);
            out[cIdx + 2] = clampByte(out[cIdx + 2] * (1 - strength) + sB * strength);
            out[cIdx + 3] = Math.max(out[cIdx + 3], clampByte(strength * 255));
          } else {
            out[cIdx] = clampByte(sR);
            out[cIdx + 1] = clampByte(sG);
            out[cIdx + 2] = clampByte(sB);
            out[cIdx + 3] = clampByte(strength * 255);
          }
        }
      }
    }
  }

  rCtx.putImageData(outImg, x0, y0);
}

/**
 * Generates a full-face + neck edge-preserving studio skin-smoothed & brightened portrait canvas
 * strictly masked inside facial skin areas so eyes, eyebrows, lips, hair, and clothes stay razor-sharp.
 */
export function generateFaceSmoothCanvas(
  sourceImg: HTMLImageElement,
  landmarks: PhotoLandmarks | null,
  strengthPct: number,
  glowPct = 0
): HTMLCanvasElement | null {
  if (strengthPct <= 0 && glowPct <= 0) return null;

  const smoothStrength = clamp(strengthPct / 100, 0, 1);
  const glowStrength = clamp(glowPct / 100, 0, 1);
  // Glow gently evens minor skin texture even when Face Smooth slider is 0
  const filterStrength = Math.max(smoothStrength, glowStrength * 0.48);

  const nw = sourceImg.naturalWidth;
  const nh = sourceImg.naturalHeight;
  const maxDim = 1200;
  const scale = Math.min(1, maxDim / Math.max(nw, nh));
  const w = Math.max(64, Math.round(nw * scale));
  const h = Math.max(64, Math.round(nh * scale));

  // Sample scaled portrait pixels
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = w;
  srcCanvas.height = h;
  const sCtx = srcCanvas.getContext("2d", { willReadFrequently: true })!;
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = "high";
  sCtx.drawImage(sourceImg, 0, 0, w, h);

  // Transparent output overlay that only holds beautified facial skin pixels
  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const oCtx = outCanvas.getContext("2d", { willReadFrequently: true })!;

  // Determine face + neck ROI
  let faceCx = w * 0.5;
  let faceCy = h * 0.44;
  let faceHalfW = w * 0.24;
  let faceHalfH = h * 0.28;

  if (landmarks?.faceDetected) {
    faceCx = (landmarks.faceCenterX / 1000) * w;
    const topY = (landmarks.headTopY / 1000) * h;
    const chinY = (landmarks.chinBottomY / 1000) * h;
    const neckY = Math.min(h * 0.92, (landmarks.neckBaseY / 1000) * h);
    const eyeSpan = Math.hypot(
      ((landmarks.rightEyeX - landmarks.leftEyeX) / 1000) * w,
      ((landmarks.rightEyeY - landmarks.leftEyeY) / 1000) * h
    );
    const skinTopY = topY + (chinY - topY) * 0.16;
    faceCy = (skinTopY + neckY) * 0.5;
    faceHalfW = clamp(eyeSpan * 1.52, w * 0.15, w * 0.37);
    faceHalfH = clamp((neckY - skinTopY) * 0.58, h * 0.17, h * 0.43);
  }

  const x0 = Math.max(2, Math.floor(faceCx - faceHalfW));
  const y0 = Math.max(2, Math.floor(faceCy - faceHalfH));
  const x1 = Math.min(w - 3, Math.ceil(faceCx + faceHalfW));
  const y1 = Math.min(h - 3, Math.ceil(faceCy + faceHalfH));
  const roiW = x1 - x0 + 1;
  const roiH = y1 - y0 + 1;
  if (roiW <= 8 || roiH <= 8) return outCanvas;

  const src = sCtx.getImageData(x0, y0, roiW, roiH).data;
  const outImg = oCtx.createImageData(roiW, roiH);
  const dst = outImg.data;

  const kR = Math.max(
    2,
    Math.min(5, Math.round(Math.min(roiW, roiH) * 0.02 * (0.7 + filterStrength * 0.7)))
  );
  const colorSigmaSq = 2 * (18 + filterStrength * 18) * (18 + filterStrength * 18);
  const spatialSigmaSq = 2 * kR * kR;
  const localCx = faceCx - x0;
  const localCy = faceCy - y0;

  for (let py = 0; py < roiH; py++) {
    const nyNorm = (py - localCy) / Math.max(1, faceHalfH);
    for (let px = 0; px < roiW; px++) {
      const nxNorm = (px - localCx) / Math.max(1, faceHalfW);
      const ovalDist = Math.hypot(nxNorm, nyNorm);
      if (ovalDist >= 1.0) continue;

      const idx = (py * roiW + px) * 4;
      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];

      // Skin-chroma gate: keeps dark hair, eyebrows, irises, nostrils, lip lines crisp
      const maxC = Math.max(cr, cg, cb);
      const minC = Math.min(cr, cg, cb);
      const lum = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      if (lum < 34 || cr < cb - 10) continue;
      const isSkinTone =
        cr >= cg - 10 && cg >= cb - 14 && (maxC - minC >= 7 || lum > 135);
      if (!isSkinTone) continue;

      let wSum = 0;
      let rSum = 0;
      let gSum = 0;
      let bSum = 0;

      const ky0 = Math.max(0, py - kR);
      const ky1 = Math.min(roiH - 1, py + kR);
      const kx0 = Math.max(0, px - kR);
      const kx1 = Math.min(roiW - 1, px + kR);

      for (let ny = ky0; ny <= ky1; ny++) {
        const dy = ny - py;
        for (let nx = kx0; nx <= kx1; nx++) {
          const dx = nx - px;
          const nIdx = (ny * roiW + nx) * 4;
          const nr = src[nIdx];
          const ng = src[nIdx + 1];
          const nb = src[nIdx + 2];
          const diffSq =
            (nr - cr) * (nr - cr) +
            (ng - cg) * (ng - cg) +
            (nb - cb) * (nb - cb);
          const weight =
            Math.exp(-(dx * dx + dy * dy) / spatialSigmaSq) *
            Math.exp(-diffSq / colorSigmaSq);
          wSum += weight;
          rSum += nr * weight;
          gSum += ng * weight;
          bSum += nb * weight;
        }
      }

      if (wSum > 0) {
        const ovalFalloff = ovalDist <= 0.70 ? 1 : (1 - ovalDist) / 0.30;
        const lumRamp = lum >= 68 ? 1 : clamp((lum - 34) / 34, 0, 1);

        const sR = rSum / wSum;
        const sG = gSum / wSum;
        const sB = bSum / wSum;

        // Blend smoothed skin with original texture
        const smoothMix = clamp(
          Math.max(smoothStrength * 0.85, glowStrength * 0.38),
          0,
          0.88
        );
        let outR = cr * (1 - smoothMix) + sR * smoothMix;
        let outG = cg * (1 - smoothMix) + sG * smoothMix;
        let outB = cb * (1 - smoothMix) + sB * smoothMix;

        // Fair & Radiant Studio Beauty Glow (midtone-preserving photographic lift + clean tone clarity)
        if (glowStrength > 0) {
          // Guard rich red/pink lip tones from washing out
          const lipRedExcess = Math.max(0, cr - cg - 34);
          const lipGuard = clamp(1 - lipRedExcess / 28, 0.15, 1);
          const gAmt = glowStrength * 0.44 * lipGuard;

          const nr = outR / 255;
          const ng = outG / 255;
          const nb = outB / 255;

          const liftR = nr + gAmt * (1 - nr) * Math.pow(Math.max(0.01, nr), 0.65) * 1.12;
          const liftG = ng + gAmt * (1 - ng) * Math.pow(Math.max(0.01, ng), 0.62) * 1.18;
          const liftB = nb + gAmt * (1 - nb) * Math.pow(Math.max(0.01, nb), 0.60) * 1.24;

          // Subtle fresh warm-ivory radiance without yellow/orange cast
          outR = clampByte(liftR * 255 + glowStrength * 3 * lipGuard);
          outG = clampByte(liftG * 255 + glowStrength * 3 * lipGuard);
          outB = clampByte(liftB * 255 + glowStrength * 5 * lipGuard);
        }

        const outAlpha = Math.max(
          smoothStrength * 0.85,
          glowStrength * 0.94
        );

        dst[idx] = clampByte(outR);
        dst[idx + 1] = clampByte(outG);
        dst[idx + 2] = clampByte(outB);
        dst[idx + 3] = clampByte(outAlpha * ovalFalloff * lumRamp * 255);
      }
    }
  }

  oCtx.putImageData(outImg, x0, y0);
  return outCanvas;
}

/**
 * Enhances portrait detail into Ultra HD clarity: cleanly upscales low-res photos,
 * sharpens eyes/hair/edges via noise-gated luminance unsharp masking, and removes smartphone haze.
 */
export function generateUltraHdCanvas(
  source: HTMLImageElement | HTMLCanvasElement,
  strengthPct: number,
  maxDim = 2600
): HTMLCanvasElement | null {
  if (strengthPct <= 0) return null;

  const strength = clamp(strengthPct / 100, 0, 1);
  const nw =
    source instanceof HTMLImageElement ? source.naturalWidth : source.width;
  const nh =
    source instanceof HTMLImageElement ? source.naturalHeight : source.height;
  if (nw <= 4 || nh <= 4) return null;

  const maxEdge = Math.max(nw, nh);
  const targetMax =
    maxEdge < 1000 ? Math.min(maxDim, Math.round(maxEdge * 1.6)) : Math.min(maxDim, maxEdge);
  const scale = targetMax / maxEdge;
  const w = Math.max(64, Math.round(nw * scale));
  const h = Math.max(64, Math.round(nh * scale));

  const outCanvas = document.createElement("canvas");
  outCanvas.width = w;
  outCanvas.height = h;
  const ctx = outCanvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(source, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const px = imgData.data;
  const n = w * h;

  const lum = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const p = i * 4;
    lum[i] = 0.299 * px[p] + 0.587 * px[p + 1] + 0.114 * px[p + 2];
  }

  // Pass 1: 5-tap separable Gaussian blur [1, 4, 6, 4, 1]/16 for fine edge detail
  const tmp1 = new Float32Array(n);
  const blurFine = new Float32Array(n);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const xm2 = x >= 2 ? x - 2 : 0;
      const xm1 = x >= 1 ? x - 1 : 0;
      const xp1 = x + 1 < w ? x + 1 : w - 1;
      const xp2 = x + 2 < w ? x + 2 : w - 1;
      tmp1[row + x] =
        (lum[row + xm2] +
          4 * lum[row + xm1] +
          6 * lum[row + x] +
          4 * lum[row + xp1] +
          lum[row + xp2]) *
        0.0625;
    }
  }
  for (let y = 0; y < h; y++) {
    const ym2 = (y >= 2 ? y - 2 : 0) * w;
    const ym1 = (y >= 1 ? y - 1 : 0) * w;
    const y0 = y * w;
    const yp1 = (y + 1 < h ? y + 1 : h - 1) * w;
    const yp2 = (y + 2 < h ? y + 2 : h - 1) * w;
    for (let x = 0; x < w; x++) {
      blurFine[y0 + x] =
        (tmp1[ym2 + x] +
          4 * tmp1[ym1 + x] +
          6 * tmp1[y0 + x] +
          4 * tmp1[yp1 + x] +
          tmp1[yp2 + x]) *
        0.0625;
    }
  }

  // Pass 2: Fast O(1) sliding window box blur (radius 4) for local clarity & haze removal
  const r2 = 4;
  const win = r2 * 2 + 1;
  const invWin = 1 / win;
  const tmp2 = new Float32Array(n);
  const blurClarity = new Float32Array(n);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let k = -r2; k <= r2; k++) {
      sum += lum[row + clamp(k, 0, w - 1)];
    }
    tmp2[row] = sum * invWin;
    for (let x = 1; x < w; x++) {
      sum +=
        lum[row + (x + r2 < w ? x + r2 : w - 1)] -
        lum[row + (x - r2 - 1 >= 0 ? x - r2 - 1 : 0)];
      tmp2[row + x] = sum * invWin;
    }
  }

  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let k = -r2; k <= r2; k++) {
      sum += tmp2[clamp(k, 0, h - 1) * w + x];
    }
    blurClarity[x] = sum * invWin;
    for (let y = 1; y < h; y++) {
      const addY = y + r2 < h ? y + r2 : h - 1;
      const subY = y - r2 - 1 >= 0 ? y - r2 - 1 : 0;
      sum += tmp2[addY * w + x] - tmp2[subY * w + x];
      blurClarity[y * w + x] = sum * invWin;
    }
  }

  const sharpGain = strength * 1.25;
  const clarityGain = strength * 0.24;
  const vibGain = strength * 0.08;

  for (let i = 0; i < n; i++) {
    const p = i * 4;
    if (px[p + 3] === 0) continue;

    const L = lum[i];
    const fineDiff = L - blurFine[i];
    const absFine = Math.abs(fineDiff);
    // Smoothly suppress micro sensor noise below threshold 2.5 while sharpening real edges cleanly
    const noiseGate = absFine <= 2.2 ? 0 : Math.min(1, (absFine - 2.2) / 4.5);
    const sharpDelta = clamp(fineDiff * noiseGate * sharpGain, -40, 40);
    const clarityDelta = clamp((L - blurClarity[i]) * clarityGain, -18, 18);
    const contrastDelta = strength * (L / 255 - 0.46) * 7.5;
    const dY = sharpDelta + clarityDelta + contrastDelta;

    const r = px[p];
    const g = px[p + 1];
    const b = px[p + 2];

    px[p] = clampByte(r + dY + (r - L) * vibGain);
    px[p + 1] = clampByte(g + dY + (g - L) * vibGain);
    px[p + 2] = clampByte(b + dY + (b - L) * vibGain);
  }

  ctx.putImageData(imgData, 0, 0);
  return outCanvas;
}
