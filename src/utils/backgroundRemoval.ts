import type { AttireOption } from "../types/passport";

export interface MatteResult {
  maskCanvas: HTMLCanvasElement;
  decontaminatedCanvas: HTMLCanvasElement;
  width: number;
  height: number;
}

export interface TriModelMaskBuffers {
  width: number;
  height: number;
  mpAlpha: Uint8ClampedArray | null;
  modnetAlpha: Uint8ClampedArray | null;
  rmbgAlpha: Uint8ClampedArray | null;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Removes detached background islands near the subject by keeping only the
 * main foreground subject connected component and components >= 14% of its size.
 */
function pruneDetachedBackgroundIslands(
  alpha: Float32Array,
  w: number,
  h: number
): void {
  const total = w * h;
  const labels = new Int32Array(total);
  const compSizes: number[] = [0];
  const queue = new Int32Array(total);
  let nextLabel = 1;

  for (let i = 0; i < total; i++) {
    if (alpha[i] < 0.28 || labels[i] !== 0) continue;

    const label = nextLabel++;
    let head = 0;
    let tail = 0;
    queue[tail++] = i;
    labels[i] = label;

    while (head < tail) {
      const idx = queue[head++];
      const x = idx % w;
      const y = (idx - x) / w;

      if (x > 0) {
        const n = idx - 1;
        if (labels[n] === 0 && alpha[n] >= 0.22) {
          labels[n] = label;
          queue[tail++] = n;
        }
      }
      if (x + 1 < w) {
        const n = idx + 1;
        if (labels[n] === 0 && alpha[n] >= 0.22) {
          labels[n] = label;
          queue[tail++] = n;
        }
      }
      if (y > 0) {
        const n = idx - w;
        if (labels[n] === 0 && alpha[n] >= 0.22) {
          labels[n] = label;
          queue[tail++] = n;
        }
      }
      if (y + 1 < h) {
        const n = idx + w;
        if (labels[n] === 0 && alpha[n] >= 0.22) {
          labels[n] = label;
          queue[tail++] = n;
        }
      }
    }

    compSizes.push(tail);
  }

  if (nextLabel <= 2) return;

  let maxSize = 0;
  for (let l = 1; l < compSizes.length; l++) {
    if (compSizes[l] > maxSize) maxSize = compSizes[l];
  }
  if (maxSize <= 0) return;

  const minKeepSize = Math.max(64, maxSize * 0.14);
  for (let i = 0; i < total; i++) {
    const l = labels[i];
    if (l > 0 && compSizes[l] < minKeepSize) {
      alpha[i] = 0;
    }
  }
}

function estimateShoulderBandTopRow(
  mpAlpha: Uint8ClampedArray | null,
  modnetAlpha: Uint8ClampedArray | null,
  rmbgAlpha: Uint8ClampedArray | null,
  w: number,
  h: number
): number {
  const defaultTop = Math.floor(h * 0.44);
  const yMin = Math.floor(h * 0.24);
  const yMax = Math.floor(h * 0.66);
  const stepX = Math.max(1, Math.floor(w / 128));

  const getRowSpan = (y: number): number => {
    const row = y * w;
    let firstX = -1;
    let lastX = -1;
    for (let x = 0; x < w; x += stepX) {
      const i = row + x;
      const mp = mpAlpha ? mpAlpha[i] / 255 : 0;
      const mn = modnetAlpha ? modnetAlpha[i] / 255 : 0;
      const rm = rmbgAlpha ? rmbgAlpha[i] / 255 : 0;
      const prob = Math.max(rm, mn, mp * 0.85);
      if (prob >= 0.52) {
        if (firstX < 0) firstX = x;
        lastX = x;
      }
    }
    return firstX >= 0 ? lastX - firstX : 0;
  };

  // Locate narrowest neck row between 24% and 46% height
  let neckRow = Math.floor(h * 0.36);
  let minNeckSpan = Infinity;
  const neckEnd = Math.floor(h * 0.48);
  for (let y = yMin; y <= neckEnd; y += 2) {
    const span = getRowSpan(y);
    if (span > w * 0.08 && span < minNeckSpan) {
      minNeckSpan = span;
      neckRow = y;
    }
  }

  if (!Number.isFinite(minNeckSpan)) {
    return defaultTop;
  }

  // First row below neck where silhouette widens into left/right shoulders
  for (let y = neckRow + 2; y <= yMax; y += 2) {
    const span = getRowSpan(y);
    if (span > minNeckSpan * 1.36 && span > w * 0.26) {
      return clamp(y - 2, Math.floor(h * 0.34), Math.floor(h * 0.56));
    }
  }

  return defaultTop;
}

interface SideWallBands {
  leftValid: boolean;
  rightValid: boolean;
  leftR: Float32Array;
  leftG: Float32Array;
  leftB: Float32Array;
  leftBandOk: Uint8Array;
  rightR: Float32Array;
  rightG: Float32Array;
  rightB: Float32Array;
  rightBandOk: Uint8Array;
  fallbackLeft: [number, number, number];
  fallbackRight: [number, number, number];
}

function estimateSideWallBands(
  srcData: Uint8ClampedArray,
  mpAlpha: Uint8ClampedArray | null,
  modnetAlpha: Uint8ClampedArray | null,
  rmbgAlpha: Uint8ClampedArray | null,
  w: number,
  h: number
): SideWallBands {
  const numBands = 16;
  const leftR = new Float32Array(numBands);
  const leftG = new Float32Array(numBands);
  const leftB = new Float32Array(numBands);
  const leftCnt = new Int32Array(numBands);
  const leftBandOk = new Uint8Array(numBands);

  const rightR = new Float32Array(numBands);
  const rightG = new Float32Array(numBands);
  const rightB = new Float32Array(numBands);
  const rightCnt = new Int32Array(numBands);
  const rightBandOk = new Uint8Array(numBands);

  const leftEdgeEnd = Math.floor(w * 0.28);
  const rightEdgeStart = Math.floor(w * 0.72);

  const isLikelyBg = (i: number): boolean => {
    const mp = mpAlpha ? mpAlpha[i] / 255 : 0;
    const mn = modnetAlpha ? modnetAlpha[i] / 255 : 0;
    const rm = rmbgAlpha ? rmbgAlpha[i] / 255 : 0;
    return Math.max(mp, mn, rm) < 0.11;
  };

  for (let y = 0; y < h; y += 2) {
    const band = Math.min(numBands - 1, Math.floor((y * numBands) / Math.max(1, h)));
    const row = y * w;
    for (let x = 0; x < leftEdgeEnd; x += 2) {
      const i = row + x;
      if (!isLikelyBg(i)) continue;
      const idx = i * 4;
      leftR[band] += srcData[idx];
      leftG[band] += srcData[idx + 1];
      leftB[band] += srcData[idx + 2];
      leftCnt[band]++;
    }
    for (let x = rightEdgeStart; x < w; x += 2) {
      const i = row + x;
      if (!isLikelyBg(i)) continue;
      const idx = i * 4;
      rightR[band] += srcData[idx];
      rightG[band] += srcData[idx + 1];
      rightB[band] += srcData[idx + 2];
      rightCnt[band]++;
    }
  }

  let totalLR = 0;
  let totalLG = 0;
  let totalLB = 0;
  let totalLCnt = 0;
  let totalRR = 0;
  let totalRG = 0;
  let totalRB = 0;
  let totalRCnt = 0;

  for (let b = 0; b < numBands; b++) {
    if (leftCnt[b] >= 6) {
      totalLR += leftR[b];
      totalLG += leftG[b];
      totalLB += leftB[b];
      totalLCnt += leftCnt[b];
      leftR[b] /= leftCnt[b];
      leftG[b] /= leftCnt[b];
      leftB[b] /= leftCnt[b];
      leftBandOk[b] = 1;
    }
    if (rightCnt[b] >= 6) {
      totalRR += rightR[b];
      totalRG += rightG[b];
      totalRB += rightB[b];
      totalRCnt += rightCnt[b];
      rightR[b] /= rightCnt[b];
      rightG[b] /= rightCnt[b];
      rightB[b] /= rightCnt[b];
      rightBandOk[b] = 1;
    }
  }

  // Fallback to extreme top corners if margins were mostly blocked
  if (totalLCnt < 10) {
    for (let y = 0; y < Math.min(h, Math.max(12, Math.floor(h * 0.16))); y += 2) {
      for (let x = 0; x < Math.min(w, Math.max(10, Math.floor(w * 0.08))); x += 2) {
        const i = y * w + x;
        const mp = mpAlpha ? mpAlpha[i] / 255 : 0;
        if (mp > 0.30) continue;
        const idx = i * 4;
        totalLR += srcData[idx];
        totalLG += srcData[idx + 1];
        totalLB += srcData[idx + 2];
        totalLCnt++;
      }
    }
  }
  if (totalRCnt < 10) {
    for (let y = 0; y < Math.min(h, Math.max(12, Math.floor(h * 0.16))); y += 2) {
      for (let x = Math.max(0, Math.floor(w * 0.92)); x < w; x += 2) {
        const i = y * w + x;
        const mp = mpAlpha ? mpAlpha[i] / 255 : 0;
        if (mp > 0.30) continue;
        const idx = i * 4;
        totalRR += srcData[idx];
        totalRG += srcData[idx + 1];
        totalRB += srcData[idx + 2];
        totalRCnt++;
      }
    }
  }

  const fbL: [number, number, number] =
    totalLCnt > 0 ? [totalLR / totalLCnt, totalLG / totalLCnt, totalLB / totalLCnt] : [240, 240, 240];
  const fbR: [number, number, number] =
    totalRCnt > 0 ? [totalRR / totalRCnt, totalRG / totalRCnt, totalRB / totalRCnt] : [240, 240, 240];

  // Fill empty bands from nearest valid band vertically so local wall gradient stays accurate
  const fillBands = (
    rArr: Float32Array,
    gArr: Float32Array,
    bArr: Float32Array,
    okArr: Uint8Array,
    fb: [number, number, number]
  ) => {
    for (let b = 0; b < numBands; b++) {
      if (okArr[b]) continue;
      let found = -1;
      for (let d = 1; d < numBands; d++) {
        if (b - d >= 0 && okArr[b - d]) {
          found = b - d;
          break;
        }
        if (b + d < numBands && okArr[b + d]) {
          found = b + d;
          break;
        }
      }
      if (found >= 0) {
        rArr[b] = rArr[found];
        gArr[b] = gArr[found];
        bArr[b] = bArr[found];
      } else {
        rArr[b] = fb[0];
        gArr[b] = fb[1];
        bArr[b] = fb[2];
      }
    }
  };

  fillBands(leftR, leftG, leftB, leftBandOk, fbL);
  fillBands(rightR, rightG, rightB, rightBandOk, fbR);

  return {
    leftValid: totalLCnt >= 6,
    rightValid: totalRCnt >= 6,
    leftR,
    leftG,
    leftB,
    leftBandOk,
    rightR,
    rightG,
    rightB,
    rightBandOk,
    fallbackLeft: fbL,
    fallbackRight: fbR,
  };
}

/**
 * Fills interior pinholes & shirt highlights across the torso and shoulders
 * without inflating the true outer silhouette.
 */
function solidifyTorsoAndShoulders(
  alpha: Float32Array,
  w: number,
  h: number,
  shoulderTopRow: number
): void {
  const maxHoleWidth = Math.max(24, Math.round(w * 0.30));

  for (let y = shoulderTopRow; y < h; y++) {
    const row = y * w;

    // Find solid foreground bounds on this torso row
    let x = 0;
    while (x < w) {
      if (alpha[row + x] >= 0.72) {
        const leftAnchor = x;
        while (x < w && alpha[row + x] >= 0.68) {
          x++;
        }
        const gapStart = x;
        while (x < w && alpha[row + x] < 0.68) {
          x++;
        }
        if (x < w && alpha[row + x] >= 0.72) {
          const gapLen = x - gapStart;
          const leftRun = gapStart - leftAnchor;
          let rightRun = 0;
          let rx = x;
          while (rx < w && rightRun < 8 && alpha[row + rx] >= 0.68) {
            rightRun++;
            rx++;
          }
          if (gapLen > 0 && gapLen <= maxHoleWidth && leftRun >= 4 && rightRun >= 4) {
            for (let gx = gapStart; gx < x; gx++) {
              alpha[row + gx] = Math.max(alpha[row + gx], 0.96);
            }
          }
        }
      } else {
        x++;
      }
    }
  }

  // Fill shallow vertical collar/shoulder dips cleanly
  const copy = new Float32Array(alpha);
  for (let y = Math.max(2, shoulderTopRow); y < h - 2; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      if (copy[i] >= 0.80) continue;
      const aboveSolid = copy[i - w] >= 0.76 || copy[i - w * 2] >= 0.80;
      const belowSolid = copy[i + w] >= 0.76 || copy[i + w * 2] >= 0.80;
      if (aboveSolid && belowSolid) {
        alpha[i] = Math.max(alpha[i], 0.92);
      }
    }
  }
}

/**
 * Radius-2 morphological closing restricted to the shoulder zone so tiny edge
 * bites/notches along both shoulders heal into a smooth natural contour without adding outer halos.
 */
function smoothShoulderContourClosing(
  alpha: Float32Array,
  w: number,
  h: number,
  shoulderTopRow: number
): void {
  const yStart = Math.max(2, shoulderTopRow);
  if (yStart >= h - 2) return;

  const dilated = new Float32Array(alpha);
  for (let y = yStart; y < h - 2; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const i = row + x;
      let maxV = alpha[i];
      for (let ky = -2; ky <= 2; ky++) {
        const nRow = (y + ky) * w;
        for (let kx = -2; kx <= 2; kx++) {
          if (kx * kx + ky * ky > 5) continue;
          const v = alpha[nRow + x + kx];
          if (v > maxV) maxV = v;
        }
      }
      dilated[i] = maxV;
    }
  }

  for (let y = yStart; y < h - 2; y++) {
    const row = y * w;
    for (let x = 2; x < w - 2; x++) {
      const i = row + x;
      let minV = dilated[i];
      for (let ky = -2; ky <= 2; ky++) {
        const nRow = (y + ky) * w;
        for (let kx = -2; kx <= 2; kx++) {
          if (kx * kx + ky * ky > 5) continue;
          const v = dilated[nRow + x + kx];
          if (v < minV) minV = v;
        }
      }
      if (minV > alpha[i]) {
        alpha[i] = 0.75 * minV + 0.25 * alpha[i];
      }
    }
  }
}

const EXP_LUT = (() => {
  const lut = new Float32Array(512);
  const denom = 2 * 14 * 14;
  for (let i = 0; i < 512; i++) {
    lut[i] = Math.exp(-(i * 12) / denom);
  }
  return lut;
})();

const sourceRgbaCache = new WeakMap<
  HTMLImageElement,
  { width: number; height: number; data: Uint8ClampedArray }
>();

function getCachedSourceRgba(
  sourceImg: HTMLImageElement,
  w: number,
  h: number
): Uint8ClampedArray {
  const existing = sourceRgbaCache.get(sourceImg);
  if (existing && existing.width === w && existing.height === h) {
    return existing.data;
  }
  const srcCanvas = document.createElement("canvas");
  srcCanvas.width = w;
  srcCanvas.height = h;
  const srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true })!;
  srcCtx.imageSmoothingEnabled = true;
  srcCtx.imageSmoothingQuality = "high";
  srcCtx.drawImage(sourceImg, 0, 0, w, h);
  const data = srcCtx.getImageData(0, 0, w, h).data;
  sourceRgbaCache.set(sourceImg, { width: w, height: h, data });
  return data;
}

export function computeTriModelAlphaCore(
  srcData: Uint8ClampedArray,
  buffers: TriModelMaskBuffers,
  sensitivity: number,
  feather: number
): Float32Array {
  const { width: w, height: h, mpAlpha, modnetAlpha, rmbgAlpha } = buffers;
  const total = w * h;

  const shoulderTopRow = estimateShoulderBandTopRow(
    mpAlpha,
    modnetAlpha,
    rmbgAlpha,
    w,
    h
  );
  const wallBands = estimateSideWallBands(
    srcData,
    mpAlpha,
    modnetAlpha,
    rmbgAlpha,
    w,
    h
  );
  const midX = w * 0.5;
  const numBands = 16;

  // Sensitivity (12..85, default 50): controls edge tightness cleanly without halo creep
  const tighten = (sensitivity - 48) * 0.0046;
  const rawFused = new Float32Array(total);

  // 1. Tri-model fusion (RMBG-1.4 + MODNet + MediaPipe Selfie)
  // Strict halo-free precision around hair, ears, and neck + wall-checked shoulder rescue below neck
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const isShoulderBand = y >= shoulderTopRow;
    const band = Math.min(numBands - 1, Math.floor((y * numBands) / Math.max(1, h)));

    for (let x = 0; x < w; x++) {
      const i = row + x;
      const mp = mpAlpha ? mpAlpha[i] / 255 : null;
      const mn = modnetAlpha ? modnetAlpha[i] / 255 : null;
      const rm = rmbgAlpha ? rmbgAlpha[i] / 255 : null;

      const useLeft = x < midX;
      const wallValid = useLeft ? wallBands.leftValid : wallBands.rightValid;
      let bgDiff = 999;
      if (wallValid) {
        const idx = i * 4;
        const bR = useLeft ? wallBands.leftR[band] : wallBands.rightR[band];
        const bG = useLeft ? wallBands.leftG[band] : wallBands.rightG[band];
        const bB = useLeft ? wallBands.leftB[band] : wallBands.rightB[band];
        bgDiff = Math.hypot(
          srcData[idx] - bR,
          srcData[idx + 1] - bG,
          srcData[idx + 2] - bB
        );
      }

      let a = 1;

      if (mn !== null && rm !== null && mp !== null) {
        const hi = Math.max(rm, mn);
        if (rm >= 0.84 && mn >= 0.72) {
          a = hi;
        } else if (!isShoulderBand) {
          // Above shoulders (hair, ears, jawline, neck): prevent blurry MediaPipe/MODNet halos
          if (rm < 0.18 && mn < 0.28) {
            a = 0;
          } else if (rm < 0.24 && mn < 0.56) {
            a = Math.min(rm, mn * 0.24);
          } else if (Math.abs(mn - rm) > 0.20) {
            if (rm >= 0.76) {
              a = 0.80 * rm + 0.16 * mn + 0.04 * mp;
            } else if (mn >= 0.80 && mp >= 0.82 && rm >= 0.30) {
              a = 0.48 * mn + 0.38 * rm + 0.14 * mp;
            } else {
              a = 0.72 * rm + 0.26 * mn + 0.02 * mp;
            }
          } else {
            a = 0.58 * rm + 0.40 * mn + 0.02 * mp;
          }
        } else {
          // Shoulder zone: preserve full garment edges without rescuing outer wall pixels
          if (rm < 0.14 && mn < 0.20 && mp < 0.70) {
            a = 0;
          } else if (
            mp >= 0.72 &&
            ((hi >= 0.14 && bgDiff >= 10) || (mp >= 0.82 && bgDiff >= 12))
          ) {
            a = Math.max(hi, smoothstep(0.68, 0.88, mp));
          } else if (rm < 0.20 && mn < 0.45 && bgDiff < 15) {
            a = Math.min(rm, mn * 0.28);
          } else if (Math.abs(mn - rm) > 0.22) {
            if (rm >= 0.76 && mp >= 0.68) {
              a = 0.80 * rm + 0.20 * mp;
            } else if (mp >= 0.70 && mn >= 0.58 && bgDiff >= 11) {
              a = 0.46 * mn + 0.38 * mp + 0.16 * rm;
            } else {
              a = 0.64 * rm + 0.32 * mn + 0.04 * mp;
            }
          } else {
            a = 0.54 * rm + 0.40 * mn + 0.06 * mp;
          }
        }
      } else if (mn !== null && rm !== null) {
        if (rm >= 0.84 && mn >= 0.72) {
          a = Math.max(rm, mn);
        } else if (rm < 0.18 && mn < 0.26) {
          a = 0;
        } else if (rm < 0.24 && mn < 0.52) {
          a = Math.min(rm, mn * 0.26);
        } else if (
          isShoulderBand &&
          (mn >= 0.62 || rm >= 0.62) &&
          Math.min(mn, rm) >= 0.22 &&
          bgDiff >= 10
        ) {
          a = 0.62 * Math.max(mn, rm) + 0.38 * Math.min(mn, rm);
        } else {
          a = 0.62 * rm + 0.38 * mn;
        }
      } else if (mn !== null && mp !== null) {
        if (mn >= 0.80 && mp >= 0.70) {
          a = Math.max(mn, mp);
        } else if (
          isShoulderBand &&
          mp >= 0.72 &&
          ((mn >= 0.14 && bgDiff >= 10) || (mp >= 0.82 && bgDiff >= 12))
        ) {
          a = Math.max(mn, smoothstep(0.68, 0.88, mp));
        } else if (mn < 0.24 && (!isShoulderBand || bgDiff < 12 || mp < 0.72)) {
          a = mn < 0.18 ? 0 : mn * 0.24;
        } else {
          a = 0.86 * mn + 0.14 * mp;
        }
      } else if (rm !== null && mp !== null) {
        if (
          isShoulderBand &&
          mp >= 0.72 &&
          ((rm >= 0.14 && bgDiff >= 10) || (mp >= 0.82 && bgDiff >= 12))
        ) {
          a = Math.max(rm, smoothstep(0.68, 0.88, mp));
        } else {
          a = rm < 0.22 ? (rm < 0.16 ? 0 : rm * 0.35) : 0.88 * rm + 0.12 * mp;
        }
      } else if (mn !== null) {
        a = mn;
      } else if (rm !== null) {
        a = rm;
      } else if (mp !== null) {
        a = isShoulderBand
          ? smoothstep(0.42, 0.82, mp)
          : smoothstep(0.44, 0.84, mp);
      }

      a = clamp(a - tighten, 0, 1);
      if (a <= 0.22) {
        a = 0;
      } else if (a >= 0.84) {
        a = 1;
      } else {
        a = smoothstep(0.22, 0.84, a);
      }

      rawFused[i] = a;
    }
  }

  // 1b. Remove detached background blobs/islands near hair, ears, and shoulders
  pruneDetachedBackgroundIslands(rawFused, w, h);

  // 1c. Solidify torso interior holes & heal micro shoulder seam notches
  solidifyTorsoAndShoulders(rawFused, w, h, shoulderTopRow);
  smoothShoulderContourClosing(rawFused, w, h, shoulderTopRow);

  // 2. Despeckle isolated boundary noise while bridging 1px garment breaks
  const despeckled = new Float32Array(rawFused);
  const shoulderStartY = shoulderTopRow;
  for (let y = 1; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      const c = rawFused[i];
      if (c > 0.32 && c < 0.85) continue;

      let bgNeighbors = 0;
      let fgNeighbors = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          if (kx === 0 && ky === 0) continue;
          const nb = rawFused[(y + ky) * w + (x + kx)];
          if (nb < 0.08) bgNeighbors++;
          else if (nb > 0.86) fgNeighbors++;
        }
      }

      if (c > 0.14 && bgNeighbors >= 5 && y < shoulderStartY) {
        despeckled[i] = 0;
      } else if (c > 0.14 && bgNeighbors >= 6) {
        despeckled[i] = 0;
      } else if (c < 0.35 && fgNeighbors >= 6) {
        despeckled[i] = 1;
      } else if (y >= shoulderStartY && c < 0.48) {
        const horizBridge = rawFused[i - 1] >= 0.76 && rawFused[i + 1] >= 0.76;
        const vertBridge = rawFused[i - w] >= 0.76 && rawFused[i + w] >= 0.76;
        if (horizBridge || vertBridge) {
          despeckled[i] = 0.88;
        }
      }
    }
  }

  // 2b. Local Color-Competition Halo & Trapped-Patch Cleaner across ear, hair, neck, and shoulder borders
  const baseForColorCheck = new Float32Array(despeckled);
  for (let y = 2; y < h - 2; y++) {
    const row = y * w;
    const inShoulderZone = y >= shoulderStartY;
    const band = Math.min(numBands - 1, Math.floor((y * numBands) / Math.max(1, h)));

    for (let x = 2; x < w - 2; x++) {
      const i = row + x;
      const c = baseForColorCheck[i];
      if (c <= 0.008 || c >= 0.88) continue;

      const rmVal = rmbgAlpha ? rmbgAlpha[i] / 255 : 0;
      const mnVal = modnetAlpha ? modnetAlpha[i] / 255 : 0;

      // Never erode solid high-agreement shoulder garments
      if (inShoulderZone && rmVal >= 0.76 && mnVal >= 0.68) continue;

      let bgR = 0;
      let bgG = 0;
      let bgB = 0;
      let bgCnt = 0;
      let fgR = 0;
      let fgG = 0;
      let fgB = 0;
      let fgCnt = 0;

      // Dual-ring neighborhood: dense ±3 (step 1) for crisp ear/hair contours + ±7 (step 2) to jump trapped patches
      for (let ky = -7; ky <= 7; ky += 2) {
        const ny = y + ky;
        if (ny < 0 || ny >= h) continue;
        const nRow = ny * w;
        for (let kx = -7; kx <= 7; kx += 2) {
          const nx = x + kx;
          if (nx < 0 || nx >= w) continue;
          const ni = nRow + nx;
          const na = baseForColorCheck[ni];
          const nIdx = ni * 4;
          if (na < 0.06) {
            bgR += srcData[nIdx];
            bgG += srcData[nIdx + 1];
            bgB += srcData[nIdx + 2];
            bgCnt++;
          } else if (na > 0.90) {
            fgR += srcData[nIdx];
            fgG += srcData[nIdx + 1];
            fgB += srcData[nIdx + 2];
            fgCnt++;
          }
        }
      }

      if (fgCnt < 2) continue;

      const useLeft = x < midX;
      const hasRowWall = useLeft ? wallBands.leftValid : wallBands.rightValid;
      if (bgCnt < 3 && !hasRowWall) continue;

      const mbR =
        bgCnt >= 3
          ? bgR / bgCnt
          : useLeft
            ? wallBands.leftR[band]
            : wallBands.rightR[band];
      const mbG =
        bgCnt >= 3
          ? bgG / bgCnt
          : useLeft
            ? wallBands.leftG[band]
            : wallBands.rightG[band];
      const mbB =
        bgCnt >= 3
          ? bgB / bgCnt
          : useLeft
            ? wallBands.leftB[band]
            : wallBands.rightB[band];

      const mfR = fgR / fgCnt;
      const mfG = fgG / fgCnt;
      const mfB = fgB / fgCnt;

      const cIdx = i * 4;
      const pr = srcData[cIdx];
      const pg = srcData[cIdx + 1];
      const pb = srcData[cIdx + 2];

      const dBgSq = (pr - mbR) ** 2 + (pg - mbG) ** 2 + (pb - mbB) ** 2;
      const dFgSq = (pr - mfR) ** 2 + (pg - mfG) ** 2 + (pb - mfB) ** 2;

      const vR = mfR - mbR;
      const vG = mfG - mbG;
      const vB = mfB - mbB;
      const vLenSq = vR * vR + vG * vG + vB * vB;
      const t =
        vLenSq > 36
          ? clamp(((pr - mbR) * vR + (pg - mbG) * vG + (pb - mbB) * vB) / vLenSq, 0, 1)
          : 0.5;

      if (inShoulderZone) {
        // Protect light shirts on bright walls unless pixel clearly matches wall much closer than garment
        if (dFgSq > dBgSq * 2.15 && dBgSq < 24 * 24 && c < 0.84) {
          despeckled[i] = 0;
        } else if (dFgSq > dBgSq * 1.45 && t < 0.42 && c < 0.72) {
          despeckled[i] = t < 0.20 ? 0 : Math.min(c, smoothstep(0.20, 0.54, t) * 0.42);
        }
      } else {
        // Ear, hair & neck contour: aggressively strip translucent wall halos and ear-concavity patches
        if (dFgSq > dBgSq * 1.95 && dBgSq < 28 * 28 && c < 0.86) {
          despeckled[i] = 0;
        } else if (dFgSq > dBgSq * 1.32 && t < 0.48) {
          despeckled[i] = t < 0.22 ? 0 : Math.min(c, smoothstep(0.22, 0.56, t) * 0.36);
        } else if (c < 0.68 && t < 0.40 && dBgSq < 34 * 34) {
          despeckled[i] = t < 0.18 ? 0 : Math.min(c, smoothstep(0.18, 0.58, t) * 0.62);
        }
      }
    }
  }

  // 3. Tight Cross-Bilateral Edge-Guided Refinement (snaps alpha cleanly to ear, hair & shoulder RGB contours)
  const guided = new Float32Array(despeckled);
  const spatialR = 2;

  for (let y = spatialR; y < h - spatialR; y++) {
    const row = y * w;
    for (let x = spatialR; x < w - spatialR; x++) {
      const i = row + x;
      const c = despeckled[i];
      const left = despeckled[i - 1];
      const right = despeckled[i + 1];
      const up = despeckled[i - w];
      const down = despeckled[i + w];
      if (
        c === left &&
        c === right &&
        c === up &&
        c === down &&
        (c <= 0.005 || c >= 0.995)
      ) {
        continue;
      }

      const cIdx = i * 4;
      const cr = srcData[cIdx];
      const cg = srcData[cIdx + 1];
      const cb = srcData[cIdx + 2];

      let wSum = 0;
      let aSum = 0;
      for (let ky = -spatialR; ky <= spatialR; ky++) {
        const ny = y + ky;
        const nRow = ny * w;
        const kySq = ky * ky;
        for (let kx = -spatialR; kx <= spatialR; kx++) {
          const ni = nRow + (x + kx);
          const nIdx = ni * 4;
          const dr = srcData[nIdx] - cr;
          const dg = srcData[nIdx + 1] - cg;
          const db = srcData[nIdx + 2] - cb;
          const colorDistSq = dr * dr + dg * dg + db * db;
          const lutIdx = Math.min(511, Math.floor(colorDistSq / 12));
          const weight = (1 / (1 + kx * kx + kySq)) * EXP_LUT[lutIdx];
          wSum += weight;
          aSum += weight * despeckled[ni];
        }
      }

      const refined = wSum > 0 ? aSum / wSum : c;
      const snapped = smoothstep(0.10, 0.90, refined);
      guided[i] = snapped <= 0.08 ? 0 : snapped >= 0.95 ? 1 : snapped;
    }
  }

  // 4. Controlled sub-pixel edge anti-aliasing / feathering (keeps borders crisp without halo bloom)
  let finalAlpha = guided;
  if (feather > 0) {
    const passes = feather === 1 ? 1 : Math.min(2, Math.max(1, Math.ceil(feather / 3)));
    const cur = new Float32Array(guided);
    const tmp = new Float32Array(total);

    for (let p = 0; p < passes; p++) {
      for (let y = 0; y < h; y++) {
        const row = y * w;
        tmp[row] = cur[row];
        tmp[row + w - 1] = cur[row + w - 1];
        for (let x = 1; x < w - 1; x++) {
          const i = row + x;
          const c = cur[i];
          if (c <= 0.005 && cur[i - 1] <= 0.005 && cur[i + 1] <= 0.005) {
            tmp[i] = 0;
          } else if (c >= 0.995 && cur[i - 1] >= 0.995 && cur[i + 1] >= 0.995) {
            tmp[i] = 1;
          } else {
            tmp[i] = (cur[i - 1] + 2 * c + cur[i + 1]) * 0.25;
          }
        }
      }

      for (let y = 1; y < h - 1; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          const i = row + x;
          const c = tmp[i];
          if (c <= 0.005 && tmp[i - w] <= 0.005 && tmp[i + w] <= 0.005) {
            cur[i] = 0;
          } else if (c >= 0.995 && tmp[i - w] >= 0.995 && tmp[i + w] >= 0.995) {
            cur[i] = 1;
          } else {
            const blurred = (tmp[i - w] + 2 * c + tmp[i + w]) * 0.25;
            cur[i] = feather === 1 ? 0.42 * blurred + 0.58 * guided[i] : blurred;
          }
        }
      }
    }
    finalAlpha = cur;
  }

  return finalAlpha;
}

/**
 * Combines MediaPipe Selfie Segmentation + MODNet + RMBG-1.4 alpha mattes,
 * then applies shoulder-preserving fusion, torso solidification, despeckling,
 * cross-bilateral edge smoothing, Gaussian feathering, and 5px edge color decontamination.
 */
export function fuseTriModelMattes(
  sourceImg: HTMLImageElement,
  buffers: TriModelMaskBuffers,
  sensitivity: number,
  feather: number
): MatteResult {
  const { width: w, height: h } = buffers;
  const total = w * h;
  const srcData = getCachedSourceRgba(sourceImg, w, h);
  const finalAlpha = computeTriModelAlphaCore(srcData, buffers, sensitivity, feather);

  // 5. Global fallback background average + Local-neighborhood 5px edge color decontamination
  let gBgR = 0;
  let gBgG = 0;
  let gBgB = 0;
  let gBgCount = 0;
  for (let i = 0; i < total; i += 8) {
    if (finalAlpha[i] < 0.06) {
      const idx = i * 4;
      gBgR += srcData[idx];
      gBgG += srcData[idx + 1];
      gBgB += srcData[idx + 2];
      gBgCount++;
    }
  }
  const fallbackBgR = gBgCount > 0 ? gBgR / gBgCount : 230;
  const fallbackBgG = gBgCount > 0 ? gBgG / gBgCount : 230;
  const fallbackBgB = gBgCount > 0 ? gBgB / gBgCount : 230;

  const maskCanvas = document.createElement("canvas");
  maskCanvas.width = w;
  maskCanvas.height = h;
  const maskCtx = maskCanvas.getContext("2d")!;
  const maskImg = maskCtx.createImageData(w, h);

  const deconCanvas = document.createElement("canvas");
  deconCanvas.width = w;
  deconCanvas.height = h;
  const deconCtx = deconCanvas.getContext("2d")!;
  const deconImg = deconCtx.createImageData(w, h);

  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const idx = i * 4;
      const af = finalAlpha[i];
      const a = clamp(Math.round(af * 255), 0, 255);

      maskImg.data[idx] = 255;
      maskImg.data[idx + 1] = 255;
      maskImg.data[idx + 2] = 255;
      maskImg.data[idx + 3] = a;

      let r = srcData[idx];
      let g = srcData[idx + 1];
      let b = srcData[idx + 2];

      if (a > 2 && a < 254) {
        let fgR = 0;
        let fgG = 0;
        let fgB = 0;
        let fgW = 0;

        let lr = 0;
        let lg = 0;
        let lb = 0;
        let lCnt = 0;

        const y0 = Math.max(0, y - 5);
        const y1 = Math.min(h - 1, y + 5);
        const x0 = Math.max(0, x - 5);
        const x1 = Math.min(w - 1, x + 5);

        for (let ky = y0; ky <= y1; ky++) {
          const dy = Math.abs(ky - y);
          if (dy > 2 && (dy & 1) === 1) continue;
          const kRow = ky * w;
          for (let kx = x0; kx <= x1; kx++) {
            const dx = Math.abs(kx - x);
            if (dx > 2 && (dx & 1) === 1) continue;
            const ki = kRow + kx;
            const ka = finalAlpha[ki];
            const kIdx = ki * 4;
            if (ka >= 0.94) {
              const distW = 1 / (0.6 + dx * dx + dy * dy);
              fgR += srcData[kIdx] * distW;
              fgG += srcData[kIdx + 1] * distW;
              fgB += srcData[kIdx + 2] * distW;
              fgW += distW;
            } else if (ka < 0.05) {
              lr += srcData[kIdx];
              lg += srcData[kIdx + 1];
              lb += srcData[kIdx + 2];
              lCnt++;
            }
          }
        }

        const localBgR = lCnt > 0 ? lr / lCnt : fallbackBgR;
        const localBgG = lCnt > 0 ? lg / lCnt : fallbackBgG;
        const localBgB = lCnt > 0 ? lb / lCnt : fallbackBgB;

        const inv = 1 - af;
        const denom = Math.max(0.28, af);
        const unmixedR = clamp((r - localBgR * inv) / denom, 0, 255);
        const unmixedG = clamp((g - localBgG * inv) / denom, 0, 255);
        const unmixedB = clamp((b - localBgB * inv) / denom, 0, 255);

        if (fgW > 0) {
          const pureFgR = fgR / fgW;
          const pureFgG = fgG / fgW;
          const pureFgB = fgB / fgW;
          const fgMix = af < 0.66 ? 0.92 : clamp(1.10 - af * 0.72, 0.35, 0.86);
          r = clamp(Math.round(pureFgR * fgMix + unmixedR * (1 - fgMix)), 0, 255);
          g = clamp(Math.round(pureFgG * fgMix + unmixedG * (1 - fgMix)), 0, 255);
          b = clamp(Math.round(pureFgB * fgMix + unmixedB * (1 - fgMix)), 0, 255);
        } else {
          r = Math.round(unmixedR);
          g = Math.round(unmixedG);
          b = Math.round(unmixedB);
        }

        // Only emit edge-halo overlay pixels so interior portrait stays 100% native full resolution
        const edgeBlend = a >= 234 ? Math.round(((254 - a) / 20) * 255) : 255;
        deconImg.data[idx] = r;
        deconImg.data[idx + 1] = g;
        deconImg.data[idx + 2] = b;
        deconImg.data[idx + 3] = clamp(edgeBlend, 0, 255);
      } else {
        deconImg.data[idx] = 0;
        deconImg.data[idx + 1] = 0;
        deconImg.data[idx + 2] = 0;
        deconImg.data[idx + 3] = 0;
      }
    }
  }

  maskCtx.putImageData(maskImg, 0, 0);
  deconCtx.putImageData(deconImg, 0, 0);

  return {
    maskCanvas,
    decontaminatedCanvas: deconCanvas,
    width: w,
    height: h,
  };
}

/**
 * Extracts a formal attire studio asset on a white background into a transparent PNG canvas,
 * strictly preserving all white shirt & collar fabric while smoothly opening ONLY the inner neck U.
 */
export function extractAttireSprite(
  img: HTMLImageElement,
  option?: AttireOption
): HTMLCanvasElement {
  const w = img.naturalWidth;
  const h = img.naturalHeight;
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(img, 0, 0, w, h);

  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const total = w * h;
  const transparent = new Uint8Array(total);
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let qHead = 0;
  let qTail = 0;

  // Strict pure studio white prevents flood-fill from leaking across white collar edges into white dress shirts
  const isPureStudioWhite = (i: number) => {
    const idx = i * 4;
    const r = d[idx];
    const g = d[idx + 1];
    const b = d[idx + 2];
    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    return r >= 247 && g >= 247 && b >= 247 && maxC - minC <= 6;
  };

  const push = (x: number, y: number) => {
    const i = y * w + x;
    if (visited[i]) return;
    const idx = i * 4;
    const r = d[idx];
    const g = d[idx + 1];
    const b = d[idx + 2];
    const isOuterEdgeWhite =
      y < h - 1 && r >= 232 && g >= 232 && b >= 232 && Math.max(r, g, b) - Math.min(r, g, b) <= 14;
    if (isPureStudioWhite(i) || isOuterEdgeWhite) {
      visited[i] = 1;
      transparent[i] = 1;
      queue[qTail++] = i;
    }
  };

  for (let x = 0; x < w; x++) {
    push(x, 0);
    push(x, h - 1);
  }
  for (let y = 0; y < h; y++) {
    push(0, y);
    push(w - 1, y);
  }

  const dx = [-1, 1, 0, 0];
  const dy = [0, 0, -1, 1];
  while (qHead < qTail) {
    const cur = queue[qHead++];
    const cx = cur % w;
    const cy = (cur - cx) / w;
    for (let k = 0; k < 4; k++) {
      const nx = cx + dx[k];
      const ny = cy + dy[k];
      if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
      const ni = ny * w + nx;
      if (!visited[ni] && isPureStudioWhite(ni)) {
        visited[ni] = 1;
        transparent[ni] = 1;
        queue[qTail++] = ni;
      }
    }
  }

  // Smooth half-collar U/V opening: removes towering back-collar wall/mannequin neck while keeping crisp front collar wings, lapels & tie knot
  const neckCx = w * 0.5;
  const halfW = w * (option?.neckCutHalfWRatio ?? 0.085);
  const sideTopY = h * (option?.collarSideRatio ?? option?.collarTopRatio ?? 0.13);
  const botY = h * (option?.neckCutBottomRatio ?? 0.215);
  const clearAnyInner = Boolean(option?.neckCutAnyColor);
  const id = option?.id ?? "";
  const isLightShirtTie = id === "mens-shirt-tie";
  const isTealBlouse = id === "womens-formal-shirt";
  const isWomensBlazerBlouse = id === "womens-navy-blazer" || id === "womens-maroon-blazer";

  const xMin = Math.max(0, Math.floor(neckCx - halfW));
  const xMax = Math.min(w - 1, Math.ceil(neckCx + halfW));
  const yMax = Math.min(h - 1, Math.floor(botY));
  const featherDist = new Float32Array(total);
  featherDist.fill(-1);

  for (let x = xMin; x <= xMax; x++) {
    const u = Math.min(1, Math.abs(x - neckCx) / Math.max(1, halfW));
    const curveBot = botY - (botY - sideTopY) * Math.pow(u, 1.42);
    const edgeFloor = Math.min(yMax, Math.ceil(curveBot + 2));

    for (let y = 0; y <= edgeFloor; y++) {
      const i = y * w + x;
      if (transparent[i]) continue;

      const idx = i * 4;
      const r = d[idx];
      const g = d[idx + 1];
      const b = d[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      let shouldCut = false;

      if (clearAnyInner) {
        if (isTealBlouse) {
          // Cut the floating top teal collar hoop above curveBot cleanly, keep front collar wings intact below curveBot
          shouldCut = true;
        } else if (isLightShirtTie) {
          // Keep dark navy tie knot & lower front shirt collar corners intact; trim sky-blue back collar dome cleanly
          const isTie = lum < 105;
          const isOuterShirtWing = u > 0.72 && y > sideTopY + h * 0.014;
          shouldCut = !isTie && !isOuterShirtWing;
        } else if (isWomensBlazerBlouse) {
          // Cut high back white collar dome & dark inner lining while protecting crisp front white blouse V-flaps
          const isWhiteFrontBlouse = u > 0.38 && y > sideTopY + h * 0.01 && lum > 195;
          shouldCut = !isWhiteFrontBlouse;
        } else {
          shouldCut = true;
        }
      } else {
        // Gents suit+tie or crisp white shirt / black blazer V-blouse:
        // Protect dark suit lapels & dark tie knot while trimming entire bright/gray back-collar dome cleanly
        const isDarkSuitOrTie =
          lum < 112 && ((u > 0.68 && y > sideTopY - h * 0.015) || (u < 0.36 && y > botY - h * 0.032));
        const isBlackBlazerFrontFlap =
          id === "womens-black-blazer" && u > 0.54 && y > sideTopY + h * 0.015;
        if (!isDarkSuitOrTie && !isBlackBlazerFrontFlap) {
          shouldCut = true;
        }
      }

      if (shouldCut) {
        const distBelow = y - curveBot;
        if (distBelow <= 0) {
          transparent[i] = 1;
        } else if (distBelow <= 2.5) {
          featherDist[i] = distBelow / 2.5;
        }
      }
    }
  }

  // Anti-pinhole pass strictly below the half-collar cut line so fabric never develops torn specks/holes
  const yHealStart = Math.max(2, Math.floor(sideTopY + h * 0.02));
  const healed = new Uint8Array(transparent);
  for (let y = yHealStart; y < h - 1; y++) {
    const row = y * w;
    for (let x = 1; x < w - 1; x++) {
      const i = row + x;
      if (!transparent[i]) continue;
      if (x >= xMin && x <= xMax) {
        const u = Math.min(1, Math.abs(x - neckCx) / Math.max(1, halfW));
        const curveBot = botY - (botY - sideTopY) * Math.pow(u, 1.42);
        if (y <= curveBot + 1) continue;
      }
      let solidNb = 0;
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          if (kx === 0 && ky === 0) continue;
          if (!transparent[(y + ky) * w + (x + kx)]) solidNb++;
        }
      }
      if (solidNb >= 6) {
        healed[i] = 0;
      }
    }
  }

  // Track which pixels were cleared by the outer flood fill vs inner collar opening
  // and trim 1-2px JPEG bright white/gray compression fringes bordering darker outer jacket/shoulder edges
  const outerHaloTrim = new Uint8Array(healed);
  for (let pass = 0; pass < 2; pass++) {
    const prev = new Uint8Array(outerHaloTrim);
    for (let y = 1; y < h - 1; y++) {
      const row = y * w;
      for (let x = 1; x < w - 1; x++) {
        const i = row + x;
        if (prev[i]) continue;
        // Skip interior collar zone where crisp white shirt borders might intentionally meet curveBot
        if (x >= xMin - 4 && x <= xMax + 4 && y <= botY + h * 0.04) continue;

        const hasBgNb =
          prev[i - 1] || prev[i + 1] || prev[i - w] || prev[i + w];
        if (!hasBgNb) continue;

        const idx = i * 4;
        const r = d[idx];
        const g = d[idx + 1];
        const b = d[idx + 2];
        const maxC = Math.max(r, g, b);
        const minC = Math.min(r, g, b);
        const lum = 0.299 * r + 0.587 * g + 0.114 * b;

        if (lum >= 186 && maxC - minC <= 26) {
          // Verify whether deeper interior pixels nearby are darker fabric (dark suit/blazer edge)
          let darkerInterior = false;
          const y0 = Math.max(0, y - 3);
          const y1 = Math.min(h - 1, y + 3);
          const x0 = Math.max(0, x - 3);
          const x1 = Math.min(w - 1, x + 3);
          for (let ky = y0; ky <= y1 && !darkerInterior; ky++) {
            const kRow = ky * w;
            for (let kx = x0; kx <= x1; kx++) {
              const ki = kRow + kx;
              if (prev[ki]) continue;
              const kIdx = ki * 4;
              const kLum =
                0.299 * d[kIdx] + 0.587 * d[kIdx + 1] + 0.114 * d[kIdx + 2];
              if (kLum < lum - 28) {
                darkerInterior = true;
                break;
              }
            }
          }
          if (darkerInterior) {
            outerHaloTrim[i] = 1;
          }
        }
      }
    }
  }

  // Smooth boundary alpha AA + inward RGB color decontamination so no white fringe/lighting line appears on any suit edge
  for (let y = 0; y < h; y++) {
    const row = y * w;
    for (let x = 0; x < w; x++) {
      const i = row + x;
      const idx = i * 4;
      if (outerHaloTrim[i]) {
        d[idx] = 0;
        d[idx + 1] = 0;
        d[idx + 2] = 0;
        d[idx + 3] = 0;
        continue;
      }

      // Compute exact minimum distance (<= 2.3px) to nearest transparent pixel
      let minDistSq = 99;
      for (let ky = -2; ky <= 2; ky++) {
        const ny = y + ky;
        if (ny < 0 || ny >= h) continue;
        const nRow = ny * w;
        for (let kx = -2; kx <= 2; kx++) {
          const nx = x + kx;
          if (nx < 0 || nx >= w) continue;
          if (outerHaloTrim[nRow + nx]) {
            const dSq = kx * kx + ky * ky;
            if (dSq < minDistSq) minDistSq = dSq;
          }
        }
      }

      let alpha = 255;
      if (featherDist[i] >= 0) {
        alpha = Math.min(alpha, Math.round(255 * featherDist[i]));
      }

      if (minDistSq <= 5) {
        const dist = Math.sqrt(minDistSq);
        const edgeAlpha = clamp(Math.round(255 * (dist / 2.35)), 0, 255);
        alpha = Math.min(alpha, edgeAlpha);

        // Decontaminate white JPEG edge halo by sampling deeper solid cloth RGB inside 5px radius
        let pureR = 0;
        let pureG = 0;
        let pureB = 0;
        let pureW = 0;
        const y0 = Math.max(0, y - 4);
        const y1 = Math.min(h - 1, y + 4);
        const x0 = Math.max(0, x - 4);
        const x1 = Math.min(w - 1, x + 4);

        for (let ky = y0; ky <= y1; ky++) {
          const kRow = ky * w;
          for (let kx = x0; kx <= x1; kx++) {
            const ki = kRow + kx;
            if (outerHaloTrim[ki]) continue;
            // Require interior pixel not directly touching bg
            const isInner =
              kx > 0 &&
              kx < w - 1 &&
              ky > 0 &&
              ky < h - 1 &&
              !outerHaloTrim[ki - 1] &&
              !outerHaloTrim[ki + 1] &&
              !outerHaloTrim[ki - w] &&
              !outerHaloTrim[ki + w];
            if (!isInner) continue;
            const kIdx = ki * 4;
            const kr = d[kIdx];
            const kg = d[kIdx + 1];
            const kb = d[kIdx + 2];
            const dw = 1 / (1 + (kx - x) * (kx - x) + (ky - y) * (ky - y));
            pureR += kr * dw;
            pureG += kg * dw;
            pureB += kb * dw;
            pureW += dw;
          }
        }

        if (pureW > 0) {
          const avgR = pureR / pureW;
          const avgG = pureG / pureW;
          const avgB = pureB / pureW;
          const curLum = 0.299 * d[idx] + 0.587 * d[idx + 1] + 0.114 * d[idx + 2];
          const avgLum = 0.299 * avgR + 0.587 * avgG + 0.114 * avgB;
          if (curLum > avgLum + 10) {
            const replaceMix = dist <= 1.1 ? 0.92 : 0.68;
            d[idx] = clamp(Math.round(d[idx] * (1 - replaceMix) + avgR * replaceMix), 0, 255);
            d[idx + 1] = clamp(Math.round(d[idx + 1] * (1 - replaceMix) + avgG * replaceMix), 0, 255);
            d[idx + 2] = clamp(Math.round(d[idx + 2] * (1 - replaceMix) + avgB * replaceMix), 0, 255);
          }
        }
      }

      d[idx + 3] = alpha;
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return canvas;
}
