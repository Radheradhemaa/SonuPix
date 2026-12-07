import {
  AttireOption,
  BgColorState,
  BgRemoveState,
  ClothesState,
  CropTransform,
  ManualCropRect,
  PaperPreset,
  PassportStandard,
  PhotoLandmarks,
  PrintSettings,
} from "../types/passport";

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function mmToPixels(mm: number, dpi: number): number {
  return Math.round((mm / 25.4) * dpi);
}

/**
 * Computes official biometric auto-alignment transform from detected face landmarks
 * so head height and eye line match the selected government standard.
 */
export function computeAutoAlignTransform(
  imgW: number,
  imgH: number,
  standard: PassportStandard,
  landmarks: PhotoLandmarks | null
): CropTransform {
  if (!landmarks || !landmarks.faceDetected) {
    return {
      zoom: 1.05,
      offsetX: 0,
      offsetY: 0.02,
      rotationDeg: 0,
      showBiometricGuides: false,
    };
  }

  const outAspect = standard.widthMm / standard.heightMm;
  const outH = 1000;
  const outW = 1000 * outAspect;
  const coverScale = Math.max(outW / imgW, outH / imgH);

  const headTopPx = (landmarks.headTopY / 1000) * imgH;
  const chinBotPx = (landmarks.chinBottomY / 1000) * imgH;
  const headHeightPx = Math.max(imgH * 0.15, chinBotPx - headTopPx);

  let targetHeadPx = outH * standard.headHeightPct;

  // Balance head compliance with full-shoulder framing so shoulders touch both left & right frame borders
  const rawShoulderSpanPx =
    ((landmarks.shoulderRightX - landmarks.shoulderLeftX) / 1000) * imgW;
  const minComplianceRatio = clamp(
    standard.headMinMm / Math.max(1, standard.heightMm),
    0.46,
    standard.headHeightPct
  );
  const maxComplianceRatio = clamp(
    standard.headMaxMm / Math.max(1, standard.heightMm),
    standard.headHeightPct,
    0.78
  );

  if (rawShoulderSpanPx > imgW * 0.25) {
    const tentativeScale = targetHeadPx / headHeightPx;
    const minShoulderTargetPx = outW * 1.06;
    if (rawShoulderSpanPx * tentativeScale < minShoulderTargetPx) {
      // Zoom up slightly within max official head height so both shoulders reach the left & right frame edges
      const neededScale = minShoulderTargetPx / rawShoulderSpanPx;
      const maxScaleForHead = (outH * maxComplianceRatio) / headHeightPx;
      const grownScale = Math.min(maxScaleForHead, neededScale);
      targetHeadPx = Math.max(targetHeadPx, grownScale * headHeightPx);
    } else if (rawShoulderSpanPx * tentativeScale > outW * 1.24) {
      const shoulderFitScale = (outW * 1.12) / rawShoulderSpanPx;
      const minScaleForHead = (outH * minComplianceRatio) / headHeightPx;
      const balancedScale = Math.max(minScaleForHead, shoulderFitScale);
      targetHeadPx = Math.min(targetHeadPx, balancedScale * headHeightPx);
    }
  }

  // Eye angle correction
  const lx = (landmarks.leftEyeX / 1000) * imgW;
  const ly = (landmarks.leftEyeY / 1000) * imgH;
  const rx = (landmarks.rightEyeX / 1000) * imgW;
  const ry = (landmarks.rightEyeY / 1000) * imgH;
  const eyeSlopeDeg = (Math.atan2(ry - ly, rx - lx) * 180) / Math.PI;
  const rotationDeg = clamp(
    Math.abs(eyeSlopeDeg) < 20 ? -eyeSlopeDeg : -landmarks.headTiltDeg,
    -15,
    15
  );
  const rad = (rotationDeg * Math.PI) / 180;

  // Never zoom below full rotated frame coverage so left & right shoulder borders stay completely intact
  const cosR = Math.cos(Math.abs(rad));
  const sinR = Math.sin(Math.abs(rad));
  const minCoverScaleForRot = Math.max(
    (outW * cosR + outH * sinR) / imgW,
    (outW * sinR + outH * cosR) / imgH
  );
  const minZoomForRot = Math.max(1.04, (minCoverScaleForRot / coverScale) * 1.02);
  const desiredTotalScale = targetHeadPx / headHeightPx;
  const zoom = clamp(desiredTotalScale / coverScale, minZoomForRot, 2.6);

  const eyeMidX = (lx + rx) * 0.5;
  const eyeMidY = (ly + ry) * 0.5;

  // Center symmetrically between face axis and shoulder midpoint so both shoulders frame evenly
  const hasShoulders =
    landmarks.shoulderRightX > landmarks.shoulderLeftX + 150 &&
    landmarks.shoulderLeftX >= 0 &&
    landmarks.shoulderRightX <= 1000;
  const rawShoulderMidPx = hasShoulders
    ? ((landmarks.shoulderLeftX + landmarks.shoulderRightX) * 0.5 * imgW) / 1000
    : eyeMidX;
  const faceAxisPx =
    (landmarks.faceCenterX / 1000) * imgW * 0.5 + eyeMidX * 0.5;
  const clampedShoulderMidPx = clamp(
    rawShoulderMidPx,
    faceAxisPx - headHeightPx * 0.32,
    faceAxisPx + headHeightPx * 0.32
  );
  const anchorCenterX = hasShoulders
    ? faceAxisPx * 0.55 + clampedShoulderMidPx * 0.45
    : faceAxisPx;

  const dxSrc = anchorCenterX - imgW * 0.5;
  const dySrc = eyeMidY - imgH * 0.5;

  const actualScale = coverScale * zoom;
  const rotDx = dxSrc * Math.cos(rad) - dySrc * Math.sin(rad);
  const rotDy = dxSrc * Math.sin(rad) + dySrc * Math.cos(rad);

  // Target eye position on output canvas: X = 0.5 * outW, Y = (1 - eyeLineFromBottomPct) * outH
  const targetEyeY = (1 - standard.eyeLineFromBottomPct) * outH;
  const centerDeltaY = targetEyeY - outH * 0.5;

  // Strictly clamp offsets within rotated full-bleed photo bounds so shoulders never detach from borders
  const maxSafeOffX = Math.max(
    0,
    (imgW * actualScale * cosR - outH * sinR - outW) / (2 * outW)
  );
  const maxSafeOffY = Math.max(
    0,
    (imgH * actualScale * cosR - outW * sinR - outH) / (2 * outH)
  );

  const offsetX = clamp((-rotDx * actualScale) / outW, -maxSafeOffX, maxSafeOffX);
  const offsetY = clamp((centerDeltaY - rotDy * actualScale) / outH, -maxSafeOffY, maxSafeOffY);

  return {
    zoom: Number(zoom.toFixed(2)),
    offsetX: Number(offsetX.toFixed(4)),
    offsetY: Number(offsetY.toFixed(4)),
    rotationDeg: Number(rotationDeg.toFixed(1)),
    showBiometricGuides: false,
  };
}

/**
 * Converts a normalized manual crop rectangle (0..1 in source image coordinates)
 * into a CropTransform for the given output passport standard.
 */
export function cropRectToTransform(
  imgW: number,
  imgH: number,
  standard: PassportStandard,
  rect: ManualCropRect,
  rotationDeg = 0,
  showBiometricGuides = true
): CropTransform {
  const outAspect = standard.widthMm / standard.heightMm;
  const outH = 1000;
  const outW = 1000 * outAspect;
  const coverScale = Math.max(outW / imgW, outH / imgH);

  const boxWpx = Math.max(12, rect.w * imgW);
  const boxHpx = Math.max(12, rect.h * imgH);
  const desiredScale = Math.max(outW / boxWpx, outH / boxHpx);
  const zoom = clamp(desiredScale / coverScale, 0.35, 6.0);
  const actualScale = coverScale * zoom;

  const dxSrc = (rect.x + rect.w * 0.5) * imgW - imgW * 0.5;
  const dySrc = (rect.y + rect.h * 0.5) * imgH - imgH * 0.5;
  const rad = (rotationDeg * Math.PI) / 180;
  const rotDx = dxSrc * Math.cos(rad) - dySrc * Math.sin(rad);
  const rotDy = dxSrc * Math.sin(rad) + dySrc * Math.cos(rad);

  const offsetX = clamp((-rotDx * actualScale) / outW, -6.0, 6.0);
  const offsetY = clamp((-rotDy * actualScale) / outH, -6.0, 6.0);

  return {
    zoom: Number(zoom.toFixed(3)),
    offsetX: Number(offsetX.toFixed(4)),
    offsetY: Number(offsetY.toFixed(4)),
    rotationDeg: Number(rotationDeg.toFixed(1)),
    showBiometricGuides,
  };
}

/**
 * Projects the current CropTransform back into a normalized crop rectangle (0..1)
 * over the uncropped source image to initialize the manual crop box.
 */
export function transformToCropRect(
  imgW: number,
  imgH: number,
  standard: PassportStandard,
  transform: CropTransform
): ManualCropRect {
  const outAspect = standard.widthMm / standard.heightMm;
  const outH = 1000;
  const outW = 1000 * outAspect;
  const coverScale = Math.max(outW / imgW, outH / imgH);
  const actualScale = coverScale * clamp(transform.zoom, 0.35, 6.0);

  let boxWpx = outW / actualScale;
  let boxHpx = outH / actualScale;
  const fitShrink = Math.min(1, imgW / boxWpx, imgH / boxHpx);
  boxWpx *= fitShrink;
  boxHpx *= fitShrink;

  const w = clamp(boxWpx / imgW, 0.15, 1);
  const h = clamp(boxHpx / imgH, 0.15, 1);

  const rotDx = (-transform.offsetX * outW) / actualScale;
  const rotDy = (-transform.offsetY * outH) / actualScale;
  const negRad = (-transform.rotationDeg * Math.PI) / 180;
  const dxSrc = rotDx * Math.cos(negRad) - rotDy * Math.sin(negRad);
  const dySrc = rotDx * Math.sin(negRad) + rotDy * Math.cos(negRad);

  const cxNorm = 0.5 + dxSrc / imgW;
  const cyNorm = 0.5 + dySrc / imgH;

  return {
    x: clamp(cxNorm - w * 0.5, 0, 1 - w),
    y: clamp(cyNorm - h * 0.5, 0, 1 - h),
    w,
    h,
  };
}

export interface CompositeOptions {
  targetCanvas: HTMLCanvasElement;
  sourceImg: HTMLImageElement;
  matteCanvas: HTMLCanvasElement | null;
  decontaminatedCanvas: HTMLCanvasElement | null;
  brushMaskCanvas: HTMLCanvasElement | null;
  ultraHdSourceCanvas?: HTMLCanvasElement | null;
  smoothedSubjectCanvas?: HTMLCanvasElement | null;
  retouchCanvas?: HTMLCanvasElement | null;
  suitMaskCanvas?: HTMLCanvasElement | null;
  attireSprite: HTMLCanvasElement | null;
  attireOption: AttireOption;
  standard: PassportStandard;
  landmarks: PhotoLandmarks | null;
  transform: CropTransform;
  bgRemove: BgRemoveState;
  bgColor: BgColorState;
  clothes: ClothesState;
  outputWidth: number;
  outputHeight: number;
  transparentBg?: boolean;
}

export interface AttireLayoutGeometry {
  anchorX: number;
  anchorY: number;
  pivotX: number;
  pivotY: number;
  targetWidth: number;
  targetHeight: number;
  finalX: number;
  finalY: number;
}

export function computeAttireLayout(params: {
  attireSprite: HTMLCanvasElement;
  attireOption: AttireOption;
  landmarks: PhotoLandmarks | null;
  transform: CropTransform;
  clothes: ClothesState;
  imgW: number;
  imgH: number;
  outputWidth: number;
  outputHeight: number;
}): AttireLayoutGeometry {
  const {
    attireSprite,
    attireOption,
    landmarks,
    transform,
    clothes,
    imgW,
    imgH,
    outputWidth,
    outputHeight,
  } = params;

  const coverScale = Math.max(outputWidth / imgW, outputHeight / imgH);
  const scale = coverScale * transform.zoom;
  const rad = (transform.rotationDeg * Math.PI) / 180;
  const drawCx = outputWidth * 0.5 + transform.offsetX * outputWidth;
  const drawCy = outputHeight * 0.5 + transform.offsetY * outputHeight;

  let anchorX = drawCx;
  let anchorY = outputHeight * 0.68;
  let baseShoulderPx = outputWidth * 1.06;

  if (landmarks?.faceDetected) {
    // Center collar strictly on the true throat/neck axis directly below the chin
    const chinXSrc = (landmarks.faceCenterX / 1000) * imgW - imgW * 0.5;
    const chinYSrc = (landmarks.chinBottomY / 1000) * imgH - imgH * 0.5;
    const rawNeckYSrc = (landmarks.neckBaseY / 1000) * imgH - imgH * 0.5;
    const headHSrc = Math.max(
      imgH * 0.12,
      ((landmarks.chinBottomY - landmarks.headTopY) / 1000) * imgH
    );
    const boundedNeckYSrc = clamp(
      rawNeckYSrc,
      chinYSrc + headHSrc * 0.22,
      chinYSrc + headHSrc * 0.36
    );

    const rotNeckX = chinXSrc * Math.cos(rad) - boundedNeckYSrc * Math.sin(rad);
    const rotNeckY = chinXSrc * Math.sin(rad) + boundedNeckYSrc * Math.cos(rad);
    anchorX = clamp(drawCx + rotNeckX * scale, outputWidth * 0.40, outputWidth * 0.60);
    anchorY = drawCy + rotNeckY * scale;

    const sSpanSrc =
      ((landmarks.shoulderRightX - landmarks.shoulderLeftX) / 1000) * imgW;
    if (sSpanSrc > imgW * 0.2) {
      baseShoulderPx = clamp(sSpanSrc * scale, outputWidth * 1.04, outputWidth * 1.12);
    }
  }

  const centeredAnchorX = anchorX;

  const targetWidth =
    (baseShoulderPx / attireOption.shoulderSpanRatio) *
    clothes.scale *
    clothes.widthScale;
  let targetHeight =
    ((targetWidth * attireSprite.height) / attireSprite.width) *
    (clothes.heightScale ?? 1) /
    Math.max(0.4, clothes.widthScale);

  const finalX =
    centeredAnchorX + clothes.offsetX * outputWidth - targetWidth * 0.5;
  let finalY =
    anchorY +
    clothes.offsetY * outputHeight -
    targetHeight * attireOption.collarTopRatio;

  if (finalY + targetHeight < outputHeight + 4) {
    const neededHeight = outputHeight + 4 - finalY;
    const scaleUp = neededHeight / Math.max(1, targetHeight);
    if (scaleUp > 1 && scaleUp < 1.35) {
      targetHeight = neededHeight;
    } else {
      finalY = outputHeight + 4 - targetHeight;
    }
  }

  const pivotX = finalX + targetWidth * 0.5;
  const pivotY = finalY + targetHeight * attireOption.collarTopRatio;

  return {
    anchorX: centeredAnchorX,
    anchorY,
    pivotX,
    pivotY,
    targetWidth,
    targetHeight,
    finalX,
    finalY,
  };
}

export function renderPassportComposite(opts: CompositeOptions): void {
  const {
    targetCanvas,
    sourceImg,
    matteCanvas,
    decontaminatedCanvas,
    brushMaskCanvas,
    ultraHdSourceCanvas,
    smoothedSubjectCanvas,
    retouchCanvas,
    suitMaskCanvas,
    attireSprite,
    attireOption,
    landmarks,
    transform,
    bgRemove,
    bgColor,
    clothes,
    outputWidth,
    outputHeight,
    transparentBg = false,
  } = opts;

  if (targetCanvas.width !== outputWidth) targetCanvas.width = outputWidth;
  if (targetCanvas.height !== outputHeight) targetCanvas.height = outputHeight;

  const ctx = targetCanvas.getContext("2d")!;
  ctx.clearRect(0, 0, outputWidth, outputHeight);

  // 1. Background Layer
  if (!transparentBg) {
    ctx.fillStyle = bgColor.color || "#FFFFFF";
    ctx.fillRect(0, 0, outputWidth, outputHeight);
  }

  const imgW = sourceImg.naturalWidth;
  const imgH = sourceImg.naturalHeight;
  const coverScale = Math.max(outputWidth / imgW, outputHeight / imgH);
  const scale = coverScale * transform.zoom;
  const rad = (transform.rotationDeg * Math.PI) / 180;

  const drawCx = outputWidth * 0.5 + transform.offsetX * outputWidth;
  const drawCy = outputHeight * 0.5 + transform.offsetY * outputHeight;

  // 2. Subject Layer (offscreen so mask + lighting adjustments apply cleanly without affecting BG)
  const subjCanvas = document.createElement("canvas");
  subjCanvas.width = outputWidth;
  subjCanvas.height = outputHeight;
  const sCtx = subjCanvas.getContext("2d")!;
  sCtx.imageSmoothingEnabled = true;
  sCtx.imageSmoothingQuality = "high";

  sCtx.save();
  sCtx.translate(drawCx, drawCy);
  sCtx.rotate(rad);

  const brightPct = 100 + bgColor.brightness;
  const contrastPct = 100 + bgColor.contrast;
  const sepiaPct = bgColor.warmth > 0 ? bgColor.warmth * 0.8 : 0;
  const hueShift = bgColor.warmth < 0 ? bgColor.warmth * 0.45 : 0;
  sCtx.filter = `brightness(${brightPct}%) contrast(${contrastPct}%) sepia(${sepiaPct}%) hue-rotate(${hueShift}deg)`;

  const baseSubjectImg = ultraHdSourceCanvas ?? sourceImg;

  sCtx.drawImage(
    baseSubjectImg,
    (-imgW * scale) / 2,
    (-imgH * scale) / 2,
    imgW * scale,
    imgH * scale
  );
  if (bgRemove.enabled && decontaminatedCanvas) {
    sCtx.drawImage(
      decontaminatedCanvas,
      (-imgW * scale) / 2,
      (-imgH * scale) / 2,
      imgW * scale,
      imgH * scale
    );
  }
  if (smoothedSubjectCanvas) {
    sCtx.drawImage(
      smoothedSubjectCanvas,
      (-imgW * scale) / 2,
      (-imgH * scale) / 2,
      imgW * scale,
      imgH * scale
    );
  }
  if (retouchCanvas) {
    sCtx.drawImage(
      retouchCanvas,
      (-imgW * scale) / 2,
      (-imgH * scale) / 2,
      imgW * scale,
      imgH * scale
    );
  }
  sCtx.restore();

  // Apply background matte + user manual touch-up brush mask
  if ((bgRemove.enabled && matteCanvas) || brushMaskCanvas) {
    const combinedMask = document.createElement("canvas");
    combinedMask.width = outputWidth;
    combinedMask.height = outputHeight;
    const mCtx = combinedMask.getContext("2d")!;
    mCtx.imageSmoothingEnabled = true;
    mCtx.imageSmoothingQuality = "high";

    if (bgRemove.enabled && matteCanvas) {
      mCtx.save();
      mCtx.translate(drawCx, drawCy);
      mCtx.rotate(rad);
      mCtx.drawImage(
        matteCanvas,
        (-imgW * scale) / 2,
        (-imgH * scale) / 2,
        imgW * scale,
        imgH * scale
      );
      mCtx.restore();
    } else {
      mCtx.fillStyle = "rgba(255,255,255,1)";
      mCtx.fillRect(0, 0, outputWidth, outputHeight);
    }

    if (brushMaskCanvas) {
      const mData = mCtx.getImageData(0, 0, outputWidth, outputHeight);
      const bTmp = document.createElement("canvas");
      bTmp.width = outputWidth;
      bTmp.height = outputHeight;
      const bTmpCtx = bTmp.getContext("2d")!;
      bTmpCtx.imageSmoothingEnabled = true;
      bTmpCtx.imageSmoothingQuality = "high";
      bTmpCtx.save();
      bTmpCtx.translate(drawCx, drawCy);
      bTmpCtx.rotate(rad);
      bTmpCtx.drawImage(
        brushMaskCanvas,
        (-imgW * scale) / 2,
        (-imgH * scale) / 2,
        imgW * scale,
        imgH * scale
      );
      bTmpCtx.restore();

      const bData = bTmpCtx.getImageData(0, 0, outputWidth, outputHeight).data;
      const md = mData.data;

      for (let i = 0; i < md.length; i += 4) {
        const ba = bData[i + 3];
        if (ba > 10) {
          const factor = ba / 255;
          if (bData[i] > 180 && bData[i + 2] < 80) {
            md[i + 3] = Math.max(md[i + 3], Math.round(255 * factor));
          } else if (bData[i + 2] > 180) {
            md[i + 3] = Math.min(md[i + 3], Math.round(255 * (1 - factor)));
          }
        }
      }
      mCtx.putImageData(mData, 0, 0);
    }

    sCtx.globalCompositeOperation = "destination-in";
    sCtx.drawImage(combinedMask, 0, 0);
    sCtx.globalCompositeOperation = "source-over";
  }

  // Compute anatomical chin, face center & neck proportions once so torso cleanup + foreground neck stay perfectly synced
  let chinOutY = outputHeight * 0.58;
  let faceCenterOutX = drawCx;
  let eyeSpanOut = outputWidth * 0.22;
  let headHOut = outputHeight * 0.36;

  if (landmarks?.faceDetected) {
    const cxSrc = (landmarks.faceCenterX / 1000) * imgW - imgW * 0.5;
    const cySrc = (landmarks.chinBottomY / 1000) * imgH - imgH * 0.5;
    const topYSrc = (landmarks.headTopY / 1000) * imgH - imgH * 0.5;
    const rotChinX = cxSrc * Math.cos(rad) - cySrc * Math.sin(rad);
    const rotChinY = cxSrc * Math.sin(rad) + cySrc * Math.cos(rad);
    faceCenterOutX = drawCx + rotChinX * scale;
    chinOutY = drawCy + rotChinY * scale;
    headHOut = Math.max(outputHeight * 0.22, (cySrc - topYSrc) * scale);

    const eLx = (landmarks.leftEyeX / 1000) * imgW;
    const eRx = (landmarks.rightEyeX / 1000) * imgW;
    const eLy = (landmarks.leftEyeY / 1000) * imgH;
    const eRy = (landmarks.rightEyeY / 1000) * imgH;
    eyeSpanOut = Math.max(
      outputWidth * 0.14,
      Math.hypot(eRx - eLx, eRy - eLy) * scale
    );
  }

  const anatNeckHalfW = clamp(
    eyeSpanOut * 0.54,
    outputWidth * 0.068,
    outputWidth * 0.132
  );
  // Preserve un-clipped subject (head, chin, hair, ears, neck) BEFORE compositing suit so head+neck layer cleanly in front of back collar without erasing subjCanvas underneath
  let headNeckCanvas: HTMLCanvasElement | null = null;
  let attireLayout: AttireLayoutGeometry | null = null;

  if (clothes.attireId !== "none" && attireSprite) {
    headNeckCanvas = document.createElement("canvas");
    headNeckCanvas.width = outputWidth;
    headNeckCanvas.height = outputHeight;
    headNeckCanvas.getContext("2d")!.drawImage(subjCanvas, 0, 0);

    attireLayout = computeAttireLayout({
      attireSprite,
      attireOption,
      landmarks,
      transform,
      clothes,
      imgW,
      imgH,
      outputWidth,
      outputHeight,
    });
  }

  // Draw 100% untouched subject (only masked by background removal + user manual brush)
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(subjCanvas, 0, 0);

  // 3. Optional Formal Attire Layer + Realistic Under-Chin Occlusion (suit sits over torso/shoulders, behind head & upper throat)
  if (attireLayout && attireSprite) {
    const suitRot = ((clothes.rotationDeg ?? 0) * Math.PI) / 180;
    const pivotX = attireLayout.finalX + attireLayout.targetWidth * 0.5;
    const pivotY =
      attireLayout.finalY + attireLayout.targetHeight * attireOption.collarTopRatio;

    ctx.save();
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.globalAlpha = clamp(clothes.opacity ?? 1, 0.4, 1);

    const suitBright = 100 + (clothes.brightness ?? 0) + bgColor.brightness * 0.25;
    const suitContrast = 100 + bgColor.contrast * 0.35;
    const suitWarmth = bgColor.warmth > 0 ? bgColor.warmth * 0.25 : 0;
    ctx.filter = `brightness(${suitBright}%) contrast(${suitContrast}%) sepia(${suitWarmth}%)`;

    let drawableSuit: HTMLCanvasElement = attireSprite;
    if (
      suitMaskCanvas &&
      suitMaskCanvas.width > 0 &&
      suitMaskCanvas.height > 0
    ) {
      const suitCanvas = document.createElement("canvas");
      suitCanvas.width = attireSprite.width;
      suitCanvas.height = attireSprite.height;
      const scCtx = suitCanvas.getContext("2d")!;
      scCtx.drawImage(attireSprite, 0, 0);
      scCtx.globalCompositeOperation = "destination-out";
      scCtx.drawImage(suitMaskCanvas, 0, 0, suitCanvas.width, suitCanvas.height);
      scCtx.globalCompositeOperation = "source-over";
      drawableSuit = suitCanvas;
    }

    ctx.translate(pivotX, pivotY);
    ctx.rotate(suitRot);
    ctx.drawImage(
      drawableSuit,
      -attireLayout.targetWidth * 0.5,
      -attireLayout.targetHeight * attireOption.collarTopRatio,
      attireLayout.targetWidth,
      attireLayout.targetHeight
    );
    ctx.restore();

    // Composite natural under-chin collar shadow + intact head/chin/neck cleanly in front of back collar rim
    if (headNeckCanvas) {
      const collarTopY =
        attireLayout.finalY +
        attireLayout.targetHeight * (attireOption.collarSideRatio ?? attireOption.collarTopRatio);
      const collarOpeningBottomY =
        attireLayout.finalY +
        attireLayout.targetHeight *
          clamp((attireOption.neckCutBottomRatio ?? 0.215) - 0.008, 0.11, 0.26);

      const collarInnerHalfW =
        attireLayout.targetWidth * ((attireOption.neckCutHalfWRatio ?? 0.085) * 0.85);
      const topNeckHalfW = clamp(
        anatNeckHalfW,
        outputWidth * 0.064,
        Math.max(outputWidth * 0.09, collarInnerHalfW)
      );
      const botNeckHalfW = clamp(
        Math.min(anatNeckHalfW * 0.72, collarInnerHalfW * 0.68),
        outputWidth * 0.042,
        topNeckHalfW
      );
      const neckReachY = clamp(
        Math.max(chinOutY + headHOut * 0.14, collarOpeningBottomY - outputHeight * 0.006),
        chinOutY + outputHeight * 0.015,
        Math.max(chinOutY + outputHeight * 0.025, collarOpeningBottomY)
      );

      if ((clothes.opacity ?? 1) > 0.68) {
        ctx.save();
        const shadowGrad = ctx.createRadialGradient(
          faceCenterOutX,
          chinOutY + eyeSpanOut * 0.16,
          topNeckHalfW * 0.35,
          faceCenterOutX,
          chinOutY + eyeSpanOut * 0.28,
          topNeckHalfW * 1.45
        );
        shadowGrad.addColorStop(0, "rgba(15, 23, 42, 0.22)");
        shadowGrad.addColorStop(0.55, "rgba(15, 23, 42, 0.08)");
        shadowGrad.addColorStop(1, "rgba(15, 23, 42, 0)");
        ctx.fillStyle = shadowGrad;
        ctx.fillRect(
          faceCenterOutX - topNeckHalfW * 1.65,
          chinOutY - eyeSpanOut * 0.1,
          topNeckHalfW * 3.3,
          eyeSpanOut * 1.15
        );
        ctx.restore();
      }

      // Soft feathered foreground mask: 100% of head/hair above jaw + tapered throat inside front collar wings
      const fgMask = document.createElement("canvas");
      fgMask.width = outputWidth;
      fgMask.height = outputHeight;
      const fCtx = fgMask.getContext("2d")!;

      const chinCutY = clamp(chinOutY + outputHeight * 0.004, outputHeight * 0.25, outputHeight * 0.76);
      const chinFeather = Math.max(4, outputHeight * 0.014);

      fCtx.fillStyle = "#ffffff";
      fCtx.fillRect(0, 0, outputWidth, Math.max(0, chinCutY - chinFeather));

      const jawGrad = fCtx.createLinearGradient(0, chinCutY - chinFeather, 0, chinCutY + chinFeather);
      jawGrad.addColorStop(0, "rgba(255,255,255,1)");
      jawGrad.addColorStop(1, "rgba(255,255,255,0)");
      fCtx.fillStyle = jawGrad;
      fCtx.fillRect(0, chinCutY - chinFeather, outputWidth, chinFeather * 2);

      const neckStartY = Math.max(0, chinCutY - chinFeather);
      const throatGrad = fCtx.createLinearGradient(0, neckStartY, 0, neckReachY + 6);
      throatGrad.addColorStop(0, "rgba(255,255,255,1)");
      throatGrad.addColorStop(0.70, "rgba(255,255,255,0.96)");
      throatGrad.addColorStop(1, "rgba(255,255,255,0)");

      const midRimY = clamp(collarTopY + (neckReachY - collarTopY) * 0.3, chinCutY + 2, neckReachY);

      fCtx.save();
      fCtx.filter = `blur(${Math.max(2, Math.round(outputWidth * 0.009))}px)`;
      fCtx.beginPath();
      fCtx.moveTo(faceCenterOutX - topNeckHalfW, neckStartY);
      fCtx.lineTo(faceCenterOutX + topNeckHalfW, neckStartY);
      fCtx.lineTo(faceCenterOutX + topNeckHalfW * 0.96, midRimY);
      fCtx.quadraticCurveTo(
        faceCenterOutX + botNeckHalfW * 0.9,
        neckReachY,
        faceCenterOutX,
        neckReachY + 4
      );
      fCtx.quadraticCurveTo(
        faceCenterOutX - botNeckHalfW * 0.9,
        neckReachY,
        faceCenterOutX - topNeckHalfW * 0.96,
        midRimY
      );
      fCtx.closePath();
      fCtx.fillStyle = throatGrad;
      fCtx.fill();
      fCtx.restore();

      const hCtx = headNeckCanvas.getContext("2d")!;
      hCtx.globalCompositeOperation = "destination-in";
      hCtx.drawImage(fgMask, 0, 0);
      hCtx.globalCompositeOperation = "source-over";

      ctx.drawImage(headNeckCanvas, 0, 0);
    }
  }
}

export interface SheetLayoutResult {
  cols: number;
  rows: number;
  maxCopies: number;
  usedCopies: number;
  sheetW: number;
  sheetH: number;
  photoW: number;
  photoH: number;
  paperWidthMm: number;
  paperHeightMm: number;
  marginMm: number;
  cellWidthMm: number;
  cellHeightMm: number;
}

export function calculateSheetLayout(
  standard: PassportStandard,
  paper: PaperPreset,
  dpi: number,
  gapMm: number,
  requestedCopies: number
): SheetLayoutResult {
  if (paper.fixedCols && paper.fixedCols > 0) {
    const marginMm = 4;
    const pw = paper.lockPortrait
      ? Math.min(paper.widthMm, paper.heightMm)
      : paper.widthMm;
    const ph = paper.lockPortrait
      ? Math.max(paper.widthMm, paper.heightMm)
      : paper.heightMm;
    const availW = pw - marginMm * 2;
    const availH = ph - marginMm * 2;
    const cols = paper.fixedCols;
    const maxCellW = (availW - Math.max(0, cols - 1) * gapMm) / cols;
    const cellW = Math.max(10, Math.min(standard.widthMm, maxCellW));
    const cellH = cellW * (standard.heightMm / standard.widthMm);
    const rows = Math.max(
      1,
      Math.floor((availH + gapMm) / (cellH + gapMm))
    );
    const max = cols * rows;
    const sheetW = mmToPixels(pw, dpi);
    const sheetH = mmToPixels(ph, dpi);
    const photoW = mmToPixels(cellW, dpi);
    const photoH = mmToPixels(cellH, dpi);
    const usedCopies =
      requestedCopies <= 0 ? cols : clamp(requestedCopies, 1, max);

    return {
      cols,
      rows,
      maxCopies: max,
      usedCopies,
      sheetW,
      sheetH,
      photoW,
      photoH,
      paperWidthMm: pw,
      paperHeightMm: ph,
      marginMm,
      cellWidthMm: Number(cellW.toFixed(1)),
      cellHeightMm: Number(cellH.toFixed(1)),
    };
  }

  const marginMm = 5;
  const pW1 = paper.widthMm;
  const pH1 = paper.heightMm;

  const calc = (pw: number, ph: number) => {
    const availW = pw - marginMm * 2;
    const availH = ph - marginMm * 2;
    const cols = Math.max(
      1,
      Math.floor((availW + gapMm) / (standard.widthMm + gapMm))
    );
    const rows = Math.max(
      1,
      Math.floor((availH + gapMm) / (standard.heightMm + gapMm))
    );
    return { pw, ph, cols, rows, max: cols * rows };
  };

  const optA = calc(pW1, pH1);
  const optB = paper.lockPortrait ? optA : calc(pH1, pW1);
  const best = optA.max >= optB.max ? optA : optB;

  const sheetW = mmToPixels(best.pw, dpi);
  const sheetH = mmToPixels(best.ph, dpi);
  const photoW = mmToPixels(standard.widthMm, dpi);
  const photoH = mmToPixels(standard.heightMm, dpi);
  const usedCopies =
    requestedCopies <= 0
      ? best.max
      : clamp(requestedCopies, 1, best.max);

  return {
    cols: best.cols,
    rows: best.rows,
    maxCopies: best.max,
    usedCopies,
    sheetW,
    sheetH,
    photoW,
    photoH,
    paperWidthMm: best.pw,
    paperHeightMm: best.ph,
    marginMm,
    cellWidthMm: standard.widthMm,
    cellHeightMm: standard.heightMm,
  };
}

export function renderPrintSheet(
  targetCanvas: HTMLCanvasElement,
  singlePhotoCanvas: HTMLCanvasElement,
  standard: PassportStandard,
  paper: PaperPreset,
  settings: PrintSettings,
  renderDpi?: number
): SheetLayoutResult {
  const dpi = renderDpi ?? settings.dpi;
  const layout = calculateSheetLayout(
    standard,
    paper,
    dpi,
    settings.gapMm,
    settings.copies
  );

  targetCanvas.width = layout.sheetW;
  targetCanvas.height = layout.sheetH;

  const ctx = targetCanvas.getContext("2d")!;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  ctx.fillStyle = "#FFFFFF";
  ctx.fillRect(0, 0, layout.sheetW, layout.sheetH);

  const gapPx = mmToPixels(settings.gapMm, dpi);
  const actualRows = Math.ceil(layout.usedCopies / layout.cols);
  const actualCols = Math.min(layout.usedCopies, layout.cols);

  const fullRowW =
    layout.cols * layout.photoW + Math.max(0, layout.cols - 1) * gapPx;
  const gridW = actualCols * layout.photoW + Math.max(0, actualCols - 1) * gapPx;
  const gridH = actualRows * layout.photoH + Math.max(0, actualRows - 1) * gapPx;
  const startX = paper.topAligned
    ? Math.round((layout.sheetW - fullRowW) * 0.5)
    : Math.round((layout.sheetW - gridW) * 0.5);
  const startY = paper.topAligned
    ? mmToPixels(layout.marginMm, dpi)
    : Math.round((layout.sheetH - gridH) * 0.5);

  const drawScissorIcon = (
    cx: number,
    cy: number,
    angleRad: number,
    size: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angleRad);
    ctx.strokeStyle = "#0F172A";
    ctx.fillStyle = "#0F172A";
    ctx.lineWidth = Math.max(1.1, size * 0.11);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    // Two finger loops
    const r = size * 0.14;
    ctx.beginPath();
    ctx.arc(-size * 0.28, -size * 0.19, r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(-size * 0.28, size * 0.19, r, 0, Math.PI * 2);
    ctx.stroke();

    // Crossed blades pointing along +X
    ctx.beginPath();
    ctx.moveTo(-size * 0.15, -size * 0.13);
    ctx.lineTo(size * 0.45, size * 0.14);
    ctx.moveTo(-size * 0.15, size * 0.13);
    ctx.lineTo(size * 0.45, -size * 0.14);
    ctx.stroke();

    // Pivot screw dot
    ctx.beginPath();
    ctx.arc(size * 0.06, 0, Math.max(0.8, size * 0.055), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  for (let i = 0; i < layout.usedCopies; i++) {
    const col = i % layout.cols;
    const row = Math.floor(i / layout.cols);
    const x = startX + col * (layout.photoW + gapPx);
    const y = startY + row * (layout.photoH + gapPx);

    ctx.drawImage(singlePhotoCanvas, x, y, layout.photoW, layout.photoH);

    // Crisp black frame border around each passport photo
    ctx.save();
    ctx.strokeStyle = "#000000";
    ctx.lineWidth = Math.max(1.5, Math.round(dpi / 160));
    ctx.strokeRect(x, y, layout.photoW, layout.photoH);
    ctx.restore();
  }

  if (settings.showCutMarks && layout.usedCopies > 0) {
    const lineExt = mmToPixels(2.8, dpi);
    const scissorSize = Math.max(10, mmToPixels(2.4, dpi));
    const dashLen = Math.max(3, mmToPixels(1.2, dpi));
    const dashGap = Math.max(2, mmToPixels(0.9, dpi));
    const lineW = Math.max(1, Math.round(dpi / 240));

    const maxColsInGrid = Math.min(layout.usedCopies, layout.cols);
    const usedGridW =
      maxColsInGrid * layout.photoW + Math.max(0, maxColsInGrid - 1) * gapPx;
    const usedGridH =
      actualRows * layout.photoH + Math.max(0, actualRows - 1) * gapPx;

    const halfGap = gapPx > 0 ? gapPx * 0.5 : mmToPixels(0.7, dpi);

    // Vertical cut x-positions (outer edges + mid-gap lines between columns)
    const vCutXs: number[] = [];
    for (let c = 0; c <= maxColsInGrid; c++) {
      if (c === 0) {
        vCutXs.push(startX - halfGap);
      } else if (c === maxColsInGrid) {
        vCutXs.push(startX + usedGridW + halfGap);
      } else if (gapPx > 0) {
        vCutXs.push(startX + c * (layout.photoW + gapPx) - gapPx * 0.5);
      } else {
        vCutXs.push(startX + c * layout.photoW);
      }
    }

    // Horizontal cut y-positions (outer edges + mid-gap lines between rows)
    const hCutYs: number[] = [];
    for (let r = 0; r <= actualRows; r++) {
      if (r === 0) {
        hCutYs.push(startY - halfGap);
      } else if (r === actualRows) {
        hCutYs.push(startY + usedGridH + halfGap);
      } else if (gapPx > 0) {
        hCutYs.push(startY + r * (layout.photoH + gapPx) - gapPx * 0.5);
      } else {
        hCutYs.push(startY + r * layout.photoH);
      }
    }

    ctx.save();
    ctx.strokeStyle = "#334155";
    ctx.lineWidth = lineW;
    ctx.setLineDash([dashLen, dashGap]);

    const yTop = Math.max(1, startY - halfGap - lineExt);
    const yBot = Math.min(layout.sheetH - 1, startY + usedGridH + halfGap + lineExt);
    const xLeft = Math.max(1, startX - halfGap - lineExt);
    const xRight = Math.min(layout.sheetW - 1, startX + usedGridW + halfGap + lineExt);

    // Draw vertical dashed cut lines
    for (let idx = 0; idx < vCutXs.length; idx++) {
      const vx = vCutXs[idx];
      const isInner = idx > 0 && idx < vCutXs.length - 1;
      ctx.beginPath();
      if (gapPx > 0 || !isInner) {
        ctx.moveTo(vx, yTop);
        ctx.lineTo(vx, yBot);
      } else {
        // When gap = 0, draw dashed extension cut guides in top & bottom margins
        ctx.moveTo(vx, yTop);
        ctx.lineTo(vx, startY);
        ctx.moveTo(vx, startY + usedGridH);
        ctx.lineTo(vx, yBot);
      }
      ctx.stroke();
    }

    // Draw horizontal dashed cut lines
    for (let idx = 0; idx < hCutYs.length; idx++) {
      const hy = hCutYs[idx];
      const isInner = idx > 0 && idx < hCutYs.length - 1;
      ctx.beginPath();
      if (gapPx > 0 || !isInner) {
        ctx.moveTo(xLeft, hy);
        ctx.lineTo(xRight, hy);
      } else {
        // When gap = 0, draw dashed extension cut guides in left & right margins
        ctx.moveTo(xLeft, hy);
        ctx.lineTo(startX, hy);
        ctx.moveTo(startX + usedGridW, hy);
        ctx.lineTo(xRight, hy);
      }
      ctx.stroke();
    }
    ctx.restore();

    // Draw crisp vector scissors at top of vertical cut lines and left of horizontal cut lines
    const topIconY = Math.max(scissorSize * 0.55, startY - halfGap - scissorSize * 0.58);
    const leftIconX = Math.max(scissorSize * 0.55, startX - halfGap - scissorSize * 0.58);

    for (const vx of vCutXs) {
      drawScissorIcon(vx, topIconY, Math.PI * 0.5, scissorSize);
    }
    for (const hy of hCutYs) {
      drawScissorIcon(leftIconX, hy, 0, scissorSize);
    }
  }

  return layout;
}
