/**
 * High-DPI, stepped-downscaling & studio-grade portrait retouch engine
 * for Passport Photo Maker Manual Touchup canvases.
 * All operations work on the native full-resolution offscreen workCanvas.
 */
export function drawSteppedHighQuality(
  src: HTMLCanvasElement | HTMLImageElement,
  dst: HTMLCanvasElement,
  dstW: number,
  dstH: number
): void {
  const srcW = src instanceof HTMLImageElement ? (src.naturalWidth || src.width) : src.width;
  const srcH = src instanceof HTMLImageElement ? (src.naturalHeight || src.height) : src.height;
  if (srcW <= 0 || srcH <= 0 || dstW <= 0 || dstH <= 0) return;

  if (dst.width !== dstW) dst.width = dstW;
  if (dst.height !== dstH) dst.height = dstH;

  const dstCtx = dst.getContext('2d');
  if (!dstCtx) return;

  dstCtx.save();
  dstCtx.globalCompositeOperation = 'source-over';
  dstCtx.clearRect(0, 0, dstW, dstH);
  dstCtx.imageSmoothingEnabled = true;
  dstCtx.imageSmoothingQuality = 'high';

  // Progressive 0.5x downscaling when source is > 2x larger than destination
  // prevents Chromium/Android single-pass bilinear aliasing & muddiness.
  if (srcW > dstW * 2 && srcH > dstH * 2) {
    let curSrc: HTMLCanvasElement | HTMLImageElement = src;
    let curW = srcW;
    let curH = srcH;

    const stepCanvasA = document.createElement('canvas');
    const stepCanvasB = document.createElement('canvas');
    let useA = true;

    while (curW * 0.5 > dstW && curH * 0.5 > dstH) {
      const nextW = Math.max(dstW, Math.round(curW * 0.5));
      const nextH = Math.max(dstH, Math.round(curH * 0.5));
      const target = useA ? stepCanvasA : stepCanvasB;
      target.width = nextW;
      target.height = nextH;
      const tCtx = target.getContext('2d');
      if (!tCtx) break;
      tCtx.globalCompositeOperation = 'source-over';
      tCtx.clearRect(0, 0, nextW, nextH);
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      tCtx.drawImage(curSrc, 0, 0, nextW, nextH);
      curSrc = target;
      curW = nextW;
      curH = nextH;
      useA = !useA;
    }

    dstCtx.drawImage(curSrc, 0, 0, dstW, dstH);
  } else {
    dstCtx.drawImage(src, 0, 0, dstW, dstH);
  }

  dstCtx.restore();
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : Math.round(v);
}

/**
 * Perceptual color flood-fill magic eraser with anti-aliased feathered boundary.
 * Uses weighted RGB sensitivity so uneven studio walls/backdrops erase cleanly
 * without biting into hair, skin, or dark clothes.
 */
export function applyMagicEraseAt(
  workCanvas: HTMLCanvasElement,
  px: number,
  py: number,
  tolerance: number
): boolean {
  const w = workCanvas.width;
  const h = workCanvas.height;
  if (w <= 0 || h <= 0) return false;

  const sx = Math.max(0, Math.min(w - 1, Math.round(px)));
  const sy = Math.max(0, Math.min(h - 1, Math.round(py)));
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return false;

  const imgData = ctx.getImageData(0, 0, w, h);
  const data = imgData.data;
  const seedIdx = (sy * w + sx) * 4;
  if (data[seedIdx + 3] < 10) return false;

  // Average a tiny 3x3 patch around seed to avoid single-pixel noise sensitivity
  let sr = 0, sg = 0, sb = 0, sCnt = 0;
  for (let oy = -1; oy <= 1; oy++) {
    const ny = sy + oy;
    if (ny < 0 || ny >= h) continue;
    for (let ox = -1; ox <= 1; ox++) {
      const nx = sx + ox;
      if (nx < 0 || nx >= w) continue;
      const nIdx = (ny * w + nx) * 4;
      if (data[nIdx + 3] >= 12) {
        sr += data[nIdx];
        sg += data[nIdx + 1];
        sb += data[nIdx + 2];
        sCnt++;
      }
    }
  }
  if (sCnt > 0) {
    sr /= sCnt;
    sg /= sCnt;
    sb /= sCnt;
  } else {
    sr = data[seedIdx];
    sg = data[seedIdx + 1];
    sb = data[seedIdx + 2];
  }

  // Perceptual weighted Euclidean distance: sqrt((2*dR^2 + 4*dG^2 + 3*dB^2) / 3)
  const maxDist = Math.max(12, tolerance * 3.1);
  const softDist = maxDist * 0.68;
  const maxDistSq = maxDist * maxDist;

  const total = w * h;
  const visited = new Uint8Array(total);
  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  const startCell = sy * w + sx;
  queue[tail++] = startCell;
  visited[startCell] = 1;

  let modified = 0;
  while (head < tail) {
    const cell = queue[head++];
    const idx = cell * 4;
    const a = data[idx + 3];
    if (a < 6) continue;

    const dr = data[idx] - sr;
    const dg = data[idx + 1] - sg;
    const db = data[idx + 2] - sb;
    const distSq = (2 * dr * dr + 4 * dg * dg + 3 * db * db) / 3;
    if (distSq > maxDistSq) continue;

    const dist = Math.sqrt(distSq);
    if (dist <= softDist) {
      data[idx + 3] = 0;
    } else {
      const keepFactor = (dist - softDist) / Math.max(1e-3, maxDist - softDist);
      data[idx + 3] = Math.min(a, Math.round(a * keepFactor * keepFactor * 0.72));
    }
    modified++;

    const cx = cell % w;
    const cy = (cell - cx) / w;
    if (cx > 0 && !visited[cell - 1]) { visited[cell - 1] = 1; queue[tail++] = cell - 1; }
    if (cx < w - 1 && !visited[cell + 1]) { visited[cell + 1] = 1; queue[tail++] = cell + 1; }
    if (cy > 0 && !visited[cell - w]) { visited[cell - w] = 1; queue[tail++] = cell - w; }
    if (cy < h - 1 && !visited[cell + w]) { visited[cell + w] = 1; queue[tail++] = cell + w; }
  }

  if (modified > 0) {
    ctx.putImageData(imgData, 0, 0);
    return true;
  }
  return false;
}

/**
 * Studio-grade Acne, Pimple & Spot Healing.
 * Fits a weighted 2D linear illumination plane from clean surrounding skin,
 * transfers real high-frequency pore micro-texture from the cleanest donor sector,
 * and neutralizes stubborn redness / dark blemish cores on the very first tap.
 */
export function applyAcneHealAt(
  workCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  radius: number,
  strengthPct: number
): boolean {
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return false;
  const w = workCanvas.width;
  const h = workCanvas.height;
  const r = Math.max(4, radius);
  const ringIn = Math.max(r + 1.5, r * 1.1);
  const ringOut = Math.min(Math.max(r * 2.5, r + 12), r + 48);

  const x0 = Math.max(0, Math.floor(cx - ringOut - 2));
  const y0 = Math.max(0, Math.floor(cy - ringOut - 2));
  const x1 = Math.min(w, Math.ceil(cx + ringOut + 2));
  const y1 = Math.min(h, Math.ceil(cy + ringOut + 2));
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (pw < 5 || ph < 5) return false;

  const imgData = ctx.getImageData(x0, y0, pw, ph);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const strength = Math.max(0.25, Math.min(1, strengthPct / 100));

  const ringInSq = ringIn * ringIn;
  const ringOutSq = ringOut * ringOut;
  const rSq = r * r;

  // 1. Collect ring pixels around the blemish
  const rawR: number[] = [];
  const rawG: number[] = [];
  const rawB: number[] = [];
  const rawRed: number[] = [];
  const rawY: number[] = [];
  const rawDx: number[] = [];
  const rawDy: number[] = [];
  const rawDist: number[] = [];

  const step = ringOut > 28 ? 2 : 1;
  for (let py = 0; py < ph; py += step) {
    const dy = y0 + py - cy;
    const dySq = dy * dy;
    if (dySq > ringOutSq) continue;
    for (let px = 0; px < pw; px += step) {
      const dx = x0 + px - cx;
      const dSq = dx * dx + dySq;
      if (dSq < ringInSq || dSq > ringOutSq) continue;
      const idx = (py * pw + px) * 4;
      if (src[idx + 3] < 190) continue;
      const pr = src[idx];
      const pg = src[idx + 1];
      const pb = src[idx + 2];
      rawR.push(pr);
      rawG.push(pg);
      rawB.push(pb);
      rawRed.push(pr - 0.5 * (pg + pb));
      rawY.push(0.299 * pr + 0.587 * pg + 0.114 * pb);
      rawDx.push(dx);
      rawDy.push(dy);
      rawDist.push(Math.sqrt(dSq));
    }
  }

  // Fallback: if ring is near image border or cutout edge, sample any clean pixels outside core
  if (rawR.length < 8) {
    for (let py = 0; py < ph; py += step) {
      const dy = y0 + py - cy;
      const dySq = dy * dy;
      for (let px = 0; px < pw; px += step) {
        const dx = x0 + px - cx;
        const dSq = dx * dx + dySq;
        if (dSq < rSq * 0.8 || dSq > ringOutSq) continue;
        const idx = (py * pw + px) * 4;
        if (src[idx + 3] < 180) continue;
        const pr = src[idx];
        const pg = src[idx + 1];
        const pb = src[idx + 2];
        rawR.push(pr);
        rawG.push(pg);
        rawB.push(pb);
        rawRed.push(pr - 0.5 * (pg + pb));
        rawY.push(0.299 * pr + 0.587 * pg + 0.114 * pb);
        rawDx.push(dx);
        rawDy.push(dy);
        rawDist.push(Math.sqrt(dSq));
      }
    }
  }

  if (rawR.length < 4) return false;

  const medianOf = (arr: number[]): number => {
    const copy = arr.slice().sort((a, b) => a - b);
    return copy[copy.length >> 1];
  };

  const medR = medianOf(rawR);
  const medG = medianOf(rawG);
  const medB = medianOf(rawB);
  const medRed = medianOf(rawRed);
  const medY = medianOf(rawY);

  // 2. Reject hair, eyes, nostrils, edges, and adjacent blemishes from ring reference
  const cleanIdx: number[] = [];
  for (let i = 0; i < rawR.length; i++) {
    const colorDiff =
      Math.abs(rawR[i] - medR) + Math.abs(rawG[i] - medG) + Math.abs(rawB[i] - medB);
    const redDiff = Math.abs(rawRed[i] - medRed);
    const yDiff = Math.abs(rawY[i] - medY);
    if (colorDiff <= 88 && redDiff <= 26 && yDiff <= 38) {
      cleanIdx.push(i);
    }
  }
  if (cleanIdx.length < 8) {
    cleanIdx.length = 0;
    for (let i = 0; i < rawR.length; i++) {
      const colorDiff =
        Math.abs(rawR[i] - medR) + Math.abs(rawG[i] - medG) + Math.abs(rawB[i] - medB);
      if (colorDiff <= 155) cleanIdx.push(i);
    }
  }
  if (cleanIdx.length < 4) {
    cleanIdx.length = 0;
    for (let i = 0; i < rawR.length; i++) cleanIdx.push(i);
  }

  // 3. Fit weighted 2D linear illumination plane (c + a*dx + b*dy) per channel
  const ringSpan = Math.max(3, ringOut - ringIn);
  let sW = 0, sX = 0, sY = 0, sXX = 0, sXY = 0, sYY = 0;
  let sWR = 0, sXR = 0, sYR = 0;
  let sWG = 0, sXG = 0, sYG = 0;
  let sWB = 0, sXB = 0, sYB = 0;

  for (let k = 0; k < cleanIdx.length; k++) {
    const i = cleanIdx[k];
    const distOff = Math.max(0, rawDist[i] - ringIn);
    const wgt = 1 / (1 + (distOff * distOff) / (ringSpan * ringSpan * 0.5));
    const dx = rawDx[i];
    const dy = rawDy[i];
    const pr = rawR[i];
    const pg = rawG[i];
    const pb = rawB[i];

    sW += wgt;
    sX += wgt * dx;
    sY += wgt * dy;
    sXX += wgt * dx * dx;
    sXY += wgt * dx * dy;
    sYY += wgt * dy * dy;

    sWR += wgt * pr;
    sXR += wgt * dx * pr;
    sYR += wgt * dy * pr;

    sWG += wgt * pg;
    sXG += wgt * dx * pg;
    sYG += wgt * dy * pg;

    sWB += wgt * pb;
    sXB += wgt * dx * pb;
    sYB += wgt * dy * pb;
  }

  const meanR = sWR / sW;
  const meanG = sWG / sW;
  const meanB = sWB / sW;
  const meanX = sX / sW;
  const meanY = sY / sW;

  const reg = sW * Math.max(12, rSq * 0.32);
  const cxx = sXX - sW * meanX * meanX + reg;
  const cxy = sXY - sW * meanX * meanY;
  const cyy = sYY - sW * meanY * meanY + reg;
  const det = cxx * cyy - cxy * cxy;

  let axR = 0, ayR = 0, c0R = meanR;
  let axG = 0, ayG = 0, c0G = meanG;
  let axB = 0, ayB = 0, c0B = meanB;

  if (Math.abs(det) > 1e-3 && cleanIdx.length >= 10) {
    const invDet = 1 / det;
    const solvePlane = (sXCh: number, sYCh: number, meanCh: number): [number, number, number] => {
      const vx = sXCh - sW * meanX * meanCh;
      const vy = sYCh - sW * meanY * meanCh;
      const gx = (cyy * vx - cxy * vy) * invDet;
      const gy = (cxx * vy - cxy * vx) * invDet;
      const maxSlope = 2.8;
      const clampedGx = Math.max(-maxSlope, Math.min(maxSlope, gx));
      const clampedGy = Math.max(-maxSlope, Math.min(maxSlope, gy));
      return [clampedGx, clampedGy, meanCh - clampedGx * meanX - clampedGy * meanY];
    };
    [axR, ayR, c0R] = solvePlane(sXR, sYR, meanR);
    [axG, ayG, c0G] = solvePlane(sXG, sYG, meanG);
    [axB, ayB, c0B] = solvePlane(sXB, sYB, meanB);
  }

  // 4. Pick cleanest skin donor sector in the ring to transfer real pore micro-texture
  const dDonor = Math.min(ringOut - 2, Math.max(ringIn + 1.5, r * 1.48));
  let bestDonorPx = -1;
  let bestDonorPy = -1;
  let bestDonorScore = Infinity;

  for (let aIdx = 0; aIdx < 12; aIdx++) {
    const ang = (aIdx * Math.PI) / 6;
    const tx = Math.round(cx + Math.cos(ang) * dDonor) - x0;
    const ty = Math.round(cy + Math.sin(ang) * dDonor) - y0;
    if (tx < 2 || tx >= pw - 2 || ty < 2 || ty >= ph - 2) continue;

    let sumDiff = 0;
    let valid = true;
    let cnt = 0;
    for (let oy = -2; oy <= 2 && valid; oy++) {
      for (let ox = -2; ox <= 2; ox++) {
        const nIdx = ((ty + oy) * pw + (tx + ox)) * 4;
        if (src[nIdx + 3] < 200) {
          valid = false;
          break;
        }
        const dx = x0 + tx + ox - cx;
        const dy = y0 + ty + oy - cy;
        const pR = c0R + axR * dx + ayR * dy;
        const pG = c0G + axG * dx + ayG * dy;
        const pB = c0B + axB * dx + ayB * dy;
        sumDiff +=
          Math.abs(src[nIdx] - pR) +
          Math.abs(src[nIdx + 1] - pG) +
          Math.abs(src[nIdx + 2] - pB);
        cnt++;
      }
    }
    if (valid && cnt > 0) {
      const score = sumDiff / cnt;
      if (score < bestDonorScore) {
        bestDonorScore = score;
        bestDonorPx = tx;
        bestDonorPy = ty;
      }
    }
  }

  const donorHalf = Math.max(2, Math.min(14, Math.round(r * 0.65)));
  const hasDonor = bestDonorPx >= 2 && bestDonorPy >= 2;

  const sampleDonorTexture = (dx: number, dy: number): [number, number, number] => {
    if (!hasDonor) return [0, 0, 0];
    const wrap = (v: number, lim: number): number => {
      const span = lim * 2;
      if (span <= 0) return 0;
      let m = ((v + lim) % span + span) % span;
      if (m > lim) m = span - m;
      return Math.round(m - lim * 0.5);
    };
    const sx = Math.max(1, Math.min(pw - 2, bestDonorPx + wrap(dx, donorHalf)));
    const sy = Math.max(1, Math.min(ph - 2, bestDonorPy + wrap(dy, donorHalf)));
    const sIdx = (sy * pw + sx) * 4;
    if (src[sIdx + 3] < 200) return [0, 0, 0];

    let avgR = 0, avgG = 0, avgB = 0, kCnt = 0;
    for (let oy = -1; oy <= 1; oy++) {
      for (let ox = -1; ox <= 1; ox++) {
        const nIdx = ((sy + oy) * pw + (sx + ox)) * 4;
        if (src[nIdx + 3] >= 190) {
          avgR += src[nIdx];
          avgG += src[nIdx + 1];
          avgB += src[nIdx + 2];
          kCnt++;
        }
      }
    }
    if (kCnt === 0) return [0, 0, 0];
    const clampTex = (t: number) => (t < -15 ? -15 : t > 15 ? 15 : t);
    return [
      clampTex((src[sIdx] - avgR / kCnt) * 0.88),
      clampTex((src[sIdx + 1] - avgG / kCnt) * 0.88),
      clampTex((src[sIdx + 2] - avgB / kCnt) * 0.88),
    ];
  };

  // 5. Reconstruct blemish area with matched 3D lighting plane + real pore micro-texture
  let changed = false;
  for (let py = 0; py < ph; py++) {
    const gy = y0 + py;
    const dy = gy - cy;
    const dySq = dy * dy;
    if (dySq > rSq) continue;
    for (let px = 0; px < pw; px++) {
      const gx = x0 + px;
      const dx = gx - cx;
      const dSq = dx * dx + dySq;
      if (dSq > rSq) continue;

      const idx = (py * pw + px) * 4;
      if (src[idx + 3] < 160) continue;

      const normD = Math.sqrt(dSq) / r;
      let falloff = 1;
      if (normD > 0.52) {
        const t = Math.min(1, Math.max(0, (1 - normD) / 0.48));
        falloff = t * t * (3 - 2 * t);
      }
      const blend = Math.min(1, falloff * Math.max(0.35, strength));
      if (blend <= 0.01) continue;

      const [texR, texG, texB] = sampleDonorTexture(dx, dy);
      const targetR = Math.max(0, Math.min(255, c0R + axR * dx + ayR * dy + texR));
      const targetG = Math.max(0, Math.min(255, c0G + axG * dx + ayG * dy + texG));
      const targetB = Math.max(0, Math.min(255, c0B + axB * dx + ayB * dy + texB));

      out[idx] = clampByte(src[idx] + (targetR - src[idx]) * blend);
      out[idx + 1] = clampByte(src[idx + 1] + (targetG - src[idx + 1]) * blend);
      out[idx + 2] = clampByte(src[idx + 2] + (targetB - src[idx + 2]) * blend);
      changed = true;
    }
  }

  if (changed) {
    imgData.data.set(out);
    ctx.putImageData(imgData, x0, y0);
  }
  return changed;
}

/**
 * Studio Portrait Skin Glow & Under-Eye Lifter.
 * Uses adaptive resolution-aware sampling to visibly lift dark under-eye shadows,
 * reduce oily glare, even patchy redness, and add natural warm studio radiance
 * while keeping crisp real skin pore texture intact.
 */
export function applySkinGlowAt(
  workCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  radius: number,
  strengthPct: number
): boolean {
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return false;
  const w = workCanvas.width;
  const h = workCanvas.height;
  const r = Math.max(4, radius);
  const sampleRad = Math.max(4, Math.min(14, Math.round(r * 0.48)));
  const stride = sampleRad >= 10 ? 3 : 2;
  const pad = sampleRad + 2;

  const x0 = Math.max(0, Math.floor(cx - r - pad));
  const y0 = Math.max(0, Math.floor(cy - r - pad));
  const x1 = Math.min(w, Math.ceil(cx + r + pad));
  const y1 = Math.min(h, Math.ceil(cy + r + pad));
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (pw < 5 || ph < 5) return false;

  const imgData = ctx.getImageData(x0, y0, pw, ph);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const strength = Math.max(0.2, Math.min(1, strengthPct / 100));
  const rSq = r * r;

  // Estimate bright-healthy mid-tone reference inside the brushed skin area
  let refR = 0, refG = 0, refB = 0, refW = 0;
  for (let py = 0; py < ph; py += 2) {
    const dy = y0 + py - cy;
    const dySq = dy * dy;
    if (dySq > rSq) continue;
    for (let px = 0; px < pw; px += 2) {
      const dx = x0 + px - cx;
      if (dx * dx + dySq > rSq) continue;
      const idx = (py * pw + px) * 4;
      if (src[idx + 3] < 180) continue;
      const yVal = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
      // Slight preference toward healthier mid-high tones rather than dark hollows
      const wgt = 0.6 + (yVal / 255) * 0.9;
      refR += src[idx] * wgt;
      refG += src[idx + 1] * wgt;
      refB += src[idx + 2] * wgt;
      refW += wgt;
    }
  }
  if (refW === 0) return false;
  refR /= refW;
  refG /= refW;
  refB /= refW;
  const refY = 0.299 * refR + 0.587 * refG + 0.114 * refB;

  let changed = false;

  for (let py = 1; py < ph - 1; py++) {
    const dy = y0 + py - cy;
    const dySq = dy * dy;
    if (dySq > rSq) continue;
    for (let px = 1; px < pw - 1; px++) {
      const dx = x0 + px - cx;
      const dSq = dx * dx + dySq;
      if (dSq > rSq) continue;

      const idx = (py * pw + px) * 4;
      if (src[idx + 3] < 160) continue;

      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];

      // Adaptive edge-preserving surrounding skin color
      let sumR = 0, sumG = 0, sumB = 0, wSum = 0;
      for (let oy = -sampleRad; oy <= sampleRad; oy += stride) {
        const ny = py + oy;
        if (ny < 0 || ny >= ph) continue;
        for (let ox = -sampleRad; ox <= sampleRad; ox += stride) {
          const nx = px + ox;
          if (nx < 0 || nx >= pw) continue;
          const nIdx = (ny * pw + nx) * 4;
          if (src[nIdx + 3] < 170) continue;
          const diff =
            Math.abs(src[nIdx] - cr) + Math.abs(src[nIdx + 1] - cg) + Math.abs(src[nIdx + 2] - cb);
          if (diff > 96) continue;
          const wt = (1 - diff / 108) / (1 + (ox * ox + oy * oy) * 0.04);
          sumR += src[nIdx] * wt;
          sumG += src[nIdx + 1] * wt;
          sumB += src[nIdx + 2] * wt;
          wSum += wt;
        }
      }

      const lowR = wSum > 0 ? sumR / wSum : cr;
      const lowG = wSum > 0 ? sumG / wSum : cg;
      const lowB = wSum > 0 ? sumB / wSum : cb;

      // Preserve fine natural pore detail
      let fR = 0, fG = 0, fB = 0, fCnt = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nIdx = ((py + oy) * pw + (px + ox)) * 4;
          if (src[nIdx + 3] >= 170) {
            fR += src[nIdx];
            fG += src[nIdx + 1];
            fB += src[nIdx + 2];
            fCnt++;
          }
        }
      }
      const detR = fCnt > 0 ? cr - fR / fCnt : 0;
      const detG = fCnt > 0 ? cg - fG / fCnt : 0;
      const detB = fCnt > 0 ? cb - fB / fCnt : 0;

      // Natural studio radiance lift (protects highlights from blowing out, works for all skin tones)
      const cY = 0.299 * cr + 0.587 * cg + 0.114 * cb;
      const shadowDeficit = cY < refY ? Math.min(1, (refY - cY) / 72) : 0;
      const highlightProtect = 1 - Math.pow(cY / 255, 2.2) * 0.65;
      const baseGlow = (14 + shadowDeficit * 22) * highlightProtect;

      // Warm balanced tone pull + gentle dodge radiance
      const tonePull = shadowDeficit * 0.42;
      const liftR = lowR + (refR - lowR) * tonePull + baseGlow * 1.05;
      const liftG = lowG + (refG - lowG) * tonePull + baseGlow * 0.94;
      const liftB = lowB + (refB - lowB) * tonePull + baseGlow * 0.80;

      const targetR = Math.max(0, Math.min(255, liftR + detR * 0.82));
      const targetG = Math.max(0, Math.min(255, liftG + detG * 0.82));
      const targetB = Math.max(0, Math.min(255, liftB + detB * 0.82));

      const normD = Math.sqrt(dSq) / r;
      const falloff = normD < 0.35 ? 1 : Math.pow(Math.max(0, (1 - normD) / 0.65), 1.3);
      const blend = Math.min(1, falloff) * strength * 0.55;

      out[idx] = clampByte(cr + (targetR - cr) * blend);
      out[idx + 1] = clampByte(cg + (targetG - cg) * blend);
      out[idx + 2] = clampByte(cb + (targetB - cb) * blend);
      changed = true;
    }
  }

  if (changed) {
    imgData.data.set(out);
    ctx.putImageData(imgData, x0, y0);
  }
  return changed;
}

/**
 * Frequency-Separation Studio Skin Smoother.
 * Adaptive radius scales cleanly with photo/brush size so high-res portraits
 * get visibly silky, natural skin while keeping eyes, eyebrows, lips, and beard crisp.
 */
export function applySkinSmoothAt(
  workCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  radius: number,
  strengthPct: number
): boolean {
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return false;
  const w = workCanvas.width;
  const h = workCanvas.height;
  const r = Math.max(4, radius);
  const sampleRad = Math.max(4, Math.min(14, Math.round(r * 0.46)));
  const stride = sampleRad >= 10 ? 3 : sampleRad >= 7 ? 2 : 1;
  const pad = sampleRad + 2;

  const x0 = Math.max(0, Math.floor(cx - r - pad));
  const y0 = Math.max(0, Math.floor(cy - r - pad));
  const x1 = Math.min(w, Math.ceil(cx + r + pad));
  const y1 = Math.min(h, Math.ceil(cy + r + pad));
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (pw < 5 || ph < 5) return false;

  const imgData = ctx.getImageData(x0, y0, pw, ph);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const strength = Math.max(0.2, Math.min(1, strengthPct / 100));
  const rSq = r * r;
  let changed = false;

  for (let py = 1; py < ph - 1; py++) {
    const dy = y0 + py - cy;
    const dySq = dy * dy;
    if (dySq > rSq) continue;
    for (let px = 1; px < pw - 1; px++) {
      const dx = x0 + px - cx;
      const dSq = dx * dx + dySq;
      if (dSq > rSq) continue;

      const idx = (py * pw + px) * 4;
      if (src[idx + 3] < 160) continue;

      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];

      let sumR = 0, sumG = 0, sumB = 0, wSum = 0;
      for (let oy = -sampleRad; oy <= sampleRad; oy += stride) {
        const ny = py + oy;
        if (ny < 0 || ny >= ph) continue;
        for (let ox = -sampleRad; ox <= sampleRad; ox += stride) {
          const nx = px + ox;
          if (nx < 0 || nx >= pw) continue;
          const nIdx = (ny * pw + nx) * 4;
          if (src[nIdx + 3] < 170) continue;
          const colorDiff =
            Math.abs(src[nIdx] - cr) +
            Math.abs(src[nIdx + 1] - cg) +
            Math.abs(src[nIdx + 2] - cb);
          // Edge-preserving gate keeps eyes, brows, lips, glasses, and beard crisp
          if (colorDiff > 86) continue;
          const spatialW = ox === 0 && oy === 0 ? 1.4 : 1 / (1 + (ox * ox + oy * oy) * 0.05);
          const rangeW = 1 - colorDiff / 98;
          const weight = spatialW * rangeW;
          sumR += src[nIdx] * weight;
          sumG += src[nIdx + 1] * weight;
          sumB += src[nIdx + 2] * weight;
          wSum += weight;
        }
      }

      if (wSum <= 0) continue;
      const lowR = sumR / wSum;
      const lowG = sumG / wSum;
      const lowB = sumB / wSum;

      // Retain subtle micro-pore detail so skin looks real, never waxy
      let fR = 0, fG = 0, fB = 0, fCnt = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          const nIdx = ((py + oy) * pw + (px + ox)) * 4;
          if (src[nIdx + 3] >= 170) {
            fR += src[nIdx];
            fG += src[nIdx + 1];
            fB += src[nIdx + 2];
            fCnt++;
          }
        }
      }
      const texKeep = 0.42 - strength * 0.16;
      const texR = fCnt > 0 ? (cr - fR / fCnt) * texKeep : 0;
      const texG = fCnt > 0 ? (cg - fG / fCnt) * texKeep : 0;
      const texB = fCnt > 0 ? (cb - fB / fCnt) * texKeep : 0;

      const normD = Math.sqrt(dSq) / r;
      const falloff = normD < 0.3 ? 1 : Math.pow(Math.max(0, (1 - normD) / 0.7), 1.25);
      const blend = Math.min(1, falloff) * strength * 0.85;

      const targetR = Math.max(0, Math.min(255, lowR + texR));
      const targetG = Math.max(0, Math.min(255, lowG + texG));
      const targetB = Math.max(0, Math.min(255, lowB + texB));

      out[idx] = clampByte(cr + (targetR - cr) * blend);
      out[idx + 1] = clampByte(cg + (targetG - cg) * blend);
      out[idx + 2] = clampByte(cb + (targetB - cb) * blend);
      changed = true;
    }
  }

  if (changed) {
    imgData.data.set(out);
    ctx.putImageData(imgData, x0, y0);
  }
  return changed;
}

/**
 * Dual-mode Smart Edge & Surface Smooth tool.
 * - On cutout transparency borders: silky Gaussian alpha feathering + premultiplied RGB smoothing.
 * - On opaque interior pixels: soft bilateral blending so every brush stroke always shows live results.
 */
export function applyEdgeSmoothAt(
  workCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  radius: number,
  strengthPct: number
): boolean {
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return false;
  const w = workCanvas.width;
  const h = workCanvas.height;
  const r = Math.max(3, radius);
  const pad = 6;
  const x0 = Math.max(0, Math.floor(cx - r - pad));
  const y0 = Math.max(0, Math.floor(cy - r - pad));
  const x1 = Math.min(w, Math.ceil(cx + r + pad));
  const y1 = Math.min(h, Math.ceil(cy + r + pad));
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (pw < 5 || ph < 5) return false;

  const imgData = ctx.getImageData(x0, y0, pw, ph);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const strength = Math.max(0.2, Math.min(1, strengthPct / 100));
  const rSq = r * r;
  let changed = false;

  for (let py = 2; py < ph - 2; py++) {
    const dy = y0 + py - cy;
    const dySq = dy * dy;
    if (dySq > rSq) continue;
    for (let px = 2; px < pw - 2; px++) {
      const dx = x0 + px - cx;
      const dSq = dx * dx + dySq;
      if (dSq > rSq) continue;

      const falloff = 1 - Math.sqrt(dSq) / r;
      const brushW = Math.min(1, falloff * 1.45) * strength;
      const idx = (py * pw + px) * 4;
      const a = src[idx + 3];

      let minA = a;
      let maxA = a;
      let sumA = 0;
      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let fgW = 0;
      let kW = 0;

      for (let ky = -2; ky <= 2; ky++) {
        for (let kx = -2; kx <= 2; kx++) {
          const dist2 = kx * kx + ky * ky;
          const weight = 1 / (1 + dist2 * 0.45);
          const nIdx = ((py + ky) * pw + (px + kx)) * 4;
          const na = src[nIdx + 3];
          if (na < minA) minA = na;
          if (na > maxA) maxA = na;
          sumA += na * weight;
          kW += weight;
          if (na > 16) {
            const cw = weight * (na / 255);
            sumR += src[nIdx] * cw;
            sumG += src[nIdx + 1] * cw;
            sumB += src[nIdx + 2] * cw;
            fgW += cw;
          }
        }
      }

      if (maxA - minA >= 12 || (a > 0 && a < 252)) {
        // Cutout edge pixel: smooth alpha transition + color bleed
        const avgA = sumA / kW;
        out[idx + 3] = clampByte(a + (avgA - a) * brushW * 0.78);
        if (fgW > 0 && a > 0) {
          out[idx] = clampByte(src[idx] + (sumR / fgW - src[idx]) * brushW * 0.65);
          out[idx + 1] = clampByte(src[idx + 1] + (sumG / fgW - src[idx + 1]) * brushW * 0.65);
          out[idx + 2] = clampByte(src[idx + 2] + (sumB / fgW - src[idx + 2]) * brushW * 0.65);
        }
        changed = true;
      } else if (a >= 252 && fgW > 0) {
        // Solid opaque interior pixel: gentle soft blur so painting Smooth always works live
        const blend = brushW * 0.58;
        out[idx] = clampByte(src[idx] + (sumR / fgW - src[idx]) * blend);
        out[idx + 1] = clampByte(src[idx + 1] + (sumG / fgW - src[idx + 1]) * blend);
        out[idx + 2] = clampByte(src[idx + 2] + (sumB / fgW - src[idx + 2]) * blend);
        changed = true;
      }
    }
  }

  if (changed) {
    imgData.data.set(out);
    ctx.putImageData(imgData, x0, y0);
  }
  return changed;
}

/**
 * Pro Dehalo & Color-Fringe Clean tool.
 * Strips white/colored background halo leak along hair, ears, and shirt borders
 * by replacing fringe color with weighted clean interior foreground color,
 * and cleans faint stray dust pixels.
 */
export function applyEdgeCleanAt(
  workCanvas: HTMLCanvasElement,
  cx: number,
  cy: number,
  radius: number,
  strengthPct: number
): boolean {
  const ctx = workCanvas.getContext('2d');
  if (!ctx) return false;
  const w = workCanvas.width;
  const h = workCanvas.height;
  const r = Math.max(4, radius);
  const pad = 12;
  const x0 = Math.max(0, Math.floor(cx - r - pad));
  const y0 = Math.max(0, Math.floor(cy - r - pad));
  const x1 = Math.min(w, Math.ceil(cx + r + pad));
  const y1 = Math.min(h, Math.ceil(cy + r + pad));
  const pw = x1 - x0;
  const ph = y1 - y0;
  if (pw < 5 || ph < 5) return false;

  const imgData = ctx.getImageData(x0, y0, pw, ph);
  const src = imgData.data;
  const out = new Uint8ClampedArray(src);
  const strength = Math.max(0.2, Math.min(1, strengthPct / 100));
  const rSq = r * r;
  let changed = false;

  // Estimate dominant clean interior color inside patch as reliable fallback for thin hair
  let patchR = 0, patchG = 0, patchB = 0, patchW = 0;
  let patchLumaSum = 0, patchLumaCnt = 0;
  for (let py = 0; py < ph; py += 2) {
    for (let px = 0; px < pw; px += 2) {
      const idx = (py * pw + px) * 4;
      if (src[idx + 3] >= 242) {
        const y = 0.299 * src[idx] + 0.587 * src[idx + 1] + 0.114 * src[idx + 2];
        patchLumaSum += y;
        patchLumaCnt++;
      }
    }
  }
  const avgPatchLuma = patchLumaCnt > 0 ? patchLumaSum / patchLumaCnt : 128;

  for (let py = 1; py < ph - 1; py++) {
    const dy = y0 + py - cy;
    const dySq = dy * dy;
    if (dySq > rSq) continue;
    for (let px = 1; px < pw - 1; px++) {
      const dx = x0 + px - cx;
      const dSq = dx * dx + dySq;
      if (dSq > rSq) continue;

      const idx = (py * pw + px) * 4;
      const a = src[idx + 3];
      if (a === 0) continue;

      const falloff = 1 - Math.sqrt(dSq) / r;
      const brushW = Math.min(1, falloff * 1.5) * strength;

      // Detect cutout edges within 6px of transparency OR bright desaturated halo pixels
      let nearBg = a < 252;
      if (!nearBg) {
        for (let oy = -6; oy <= 6 && !nearBg; oy += 3) {
          const ny = Math.max(0, Math.min(ph - 1, py + oy));
          for (let ox = -6; ox <= 6; ox += 3) {
            const nx = Math.max(0, Math.min(pw - 1, px + ox));
            if (src[(ny * pw + nx) * 4 + 3] < 60) {
              nearBg = true;
              break;
            }
          }
        }
      }

      const cr = src[idx];
      const cg = src[idx + 1];
      const cb = src[idx + 2];
      const cY = 0.299 * cr + 0.587 * cg + 0.114 * cb;

      if (!nearBg) {
        // On solid regions, still gently suppress isolated bright white/color halo speckles
        const isBrightFringe = cY > avgPatchLuma + 28 && patchLumaCnt > 8;
        if (!isBrightFringe) continue;
      }

      // Sample deepest clean interior pixels weighted toward non-fringe darker/richer foreground
      let bestR = 0, bestG = 0, bestB = 0, bestW = 0;
      for (let oy = -10; oy <= 10; oy += 2) {
        const ny = py + oy;
        if (ny < 0 || ny >= ph) continue;
        for (let ox = -10; ox <= 10; ox += 2) {
          const nx = px + ox;
          if (nx < 0 || nx >= pw) continue;
          const nIdx = (ny * pw + nx) * 4;
          const na = src[nIdx + 3];
          if (na < 245) continue;

          // Verify pixel is inside foreground (not touching transparent bg)
          const iy0 = Math.max(0, ny - 2);
          const iy1 = Math.min(ph - 1, ny + 2);
          const ix0 = Math.max(0, nx - 2);
          const ix1 = Math.min(pw - 1, nx + 2);
          if (
            src[(iy0 * pw + nx) * 4 + 3] < 220 ||
            src[(iy1 * pw + nx) * 4 + 3] < 220 ||
            src[(ny * pw + ix0) * 4 + 3] < 220 ||
            src[(ny * pw + ix1) * 4 + 3] < 220
          ) {
            continue;
          }

          const nyLuma = 0.299 * src[nIdx] + 0.587 * src[nIdx + 1] + 0.114 * src[nIdx + 2];
          // Prefer pixels at least as rich/clean as the average interior to avoid picking the white halo itself
          const lumaBias = nyLuma <= cY + 8 ? 1.6 : 0.45;
          const spatialW = 1 / (1 + (ox * ox + oy * oy) * 0.04);
          const wgt = spatialW * lumaBias * (na / 255);
          bestR += src[nIdx] * wgt;
          bestG += src[nIdx + 1] * wgt;
          bestB += src[nIdx + 2] * wgt;
          bestW += wgt;
        }
      }

      if (bestW <= 0) {
        if (patchW <= 0) {
          for (let py2 = 0; py2 < ph; py2 += 2) {
            for (let px2 = 0; px2 < pw; px2 += 2) {
              const i2 = (py2 * pw + px2) * 4;
              if (src[i2 + 3] >= 245) {
                patchR += src[i2];
                patchG += src[i2 + 1];
                patchB += src[i2 + 2];
                patchW++;
              }
            }
          }
        }
        if (patchW <= 0) continue;
        bestR = patchR;
        bestG = patchG;
        bestB = patchB;
        bestW = patchW;
      }

      const targetR = bestR / bestW;
      const targetG = bestG / bestW;
      const targetB = bestB / bestW;
      const blend = Math.min(1, brushW * (a < 235 ? 0.92 : nearBg ? 0.72 : 0.45));

      out[idx] = clampByte(cr + (targetR - cr) * blend);
      out[idx + 1] = clampByte(cg + (targetG - cg) * blend);
      out[idx + 2] = clampByte(cb + (targetB - cb) * blend);

      // Remove faint semi-transparent background dust specks cleanly
      if (a < 28 && strength > 0.45) {
        out[idx + 3] = Math.round(a * (1 - 0.75 * brushW));
      }
      changed = true;
    }
  }

  if (changed) {
    imgData.data.set(out);
    ctx.putImageData(imgData, x0, y0);
  }
  return changed;
}
