import { FilesetResolver, FaceLandmarker } from "@mediapipe/tasks-vision";
import { PhotoLandmarks } from "../types/passport";
import { enqueueMediaPipeInit } from "./mediapipeQueue";
import { runMediaPipeSelfieSegmentation } from "./mediapipeSegmenter";

let faceLandmarkerPromise: Promise<FaceLandmarker> | null = null;

async function getFaceLandmarker(): Promise<FaceLandmarker> {
  if (faceLandmarkerPromise) return faceLandmarkerPromise;

  faceLandmarkerPromise = enqueueMediaPipeInit(async () => {
    const origin =
      typeof window !== "undefined" ? window.location.origin : "";
    const wasmBase = `${origin}/mediapipe/wasm`;
    const modelUrl = `${origin}/models/face_landmarker.task`;
    const vision = await FilesetResolver.forVisionTasks(wasmBase);
    try {
      return await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate: "CPU",
        },
        runningMode: "IMAGE",
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
    } catch {
      return await FaceLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: modelUrl,
          delegate: "GPU",
        },
        runningMode: "IMAGE",
        numFaces: 1,
        outputFaceBlendshapes: false,
        outputFacialTransformationMatrixes: false,
      });
    }
  }).catch((err) => {
    faceLandmarkerPromise = null;
    throw err;
  });

  return faceLandmarkerPromise;
}

export async function warmupFaceLandmarker(): Promise<void> {
  await getFaceLandmarker().catch(() => undefined);
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Fully local, zero-API-key biometric landmark detector combining
 * MediaPipe FaceLandmarker (478 points) and SelfieSegmentation silhouette bounds.
 */
export async function detectPortraitLandmarksLocally(
  sourceImg: HTMLImageElement
): Promise<PhotoLandmarks> {
  const nw = sourceImg.naturalWidth;
  const nh = sourceImg.naturalHeight;
  const maxDim = 512;
  const scale = Math.min(1, maxDim / Math.max(nw, nh));
  const w = Math.max(64, Math.round(nw * scale));
  const h = Math.max(64, Math.round(nh * scale));

  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  ctx.drawImage(sourceImg, 0, 0, w, h);

  const [landmarker, segResult] = await Promise.all([
    getFaceLandmarker(),
    runMediaPipeSelfieSegmentation(sourceImg, w, h).catch(() => null),
  ]);

  const result = landmarker.detect(canvas);
  const face = result.faceLandmarks?.[0];

  if (!face || face.length < 400) {
    return {
      faceDetected: false,
      headTopY: 100,
      chinBottomY: 550,
      faceCenterX: 500,
      leftEyeX: 410,
      leftEyeY: 320,
      rightEyeX: 590,
      rightEyeY: 320,
      neckBaseY: 640,
      shoulderLeftX: 120,
      shoulderRightX: 880,
      headTiltDeg: 0,
      eyesOpen: true,
      neutralExpression: true,
      facingForward: true,
      evenLighting: true,
      backgroundUniform: false,
      complianceNote:
        "No clear face detected automatically. Use drag, zoom, and tilt sliders to align eyes with the blue guide.",
    };
  }

  // Eye centers (use iris 468/473 when available, else eye corner midpoint)
  const rawEyeA =
    face[468] ?? {
      x: ((face[33]?.x ?? 0.4) + (face[133]?.x ?? 0.45)) * 0.5,
      y: ((face[159]?.y ?? 0.35) + (face[145]?.y ?? 0.36)) * 0.5,
    };
  const rawEyeB =
    face[473] ?? {
      x: ((face[362]?.x ?? 0.55) + (face[263]?.x ?? 0.6)) * 0.5,
      y: ((face[386]?.y ?? 0.35) + (face[374]?.y ?? 0.36)) * 0.5,
    };

  // Ensure leftEye is viewer's left (smaller X) and rightEye is viewer's right (larger X)
  const viewerLeftEye = rawEyeA.x <= rawEyeB.x ? rawEyeA : rawEyeB;
  const viewerRightEye = rawEyeA.x <= rawEyeB.x ? rawEyeB : rawEyeA;

  const leftEyeX = clamp(Math.round(viewerLeftEye.x * 1000), 20, 980);
  const leftEyeY = clamp(Math.round(viewerLeftEye.y * 1000), 20, 980);
  const rightEyeX = clamp(Math.round(viewerRightEye.x * 1000), 20, 980);
  const rightEyeY = clamp(Math.round(viewerRightEye.y * 1000), 20, 980);

  const eyeDistX = Math.max(10, rightEyeX - leftEyeX);
  const headTiltDeg = Number(
    clamp(
      (Math.atan2((rightEyeY - leftEyeY) * h, (rightEyeX - leftEyeX) * w) *
        180) /
        Math.PI,
      -25,
      25
    ).toFixed(1)
  );

  const foreheadTopY = (face[10]?.y ?? 0.18) * 1000;
  const chinBottomY = clamp(Math.round((face[152]?.y ?? 0.55) * 1000), 120, 920);
  const faceHeightMesh = Math.max(60, chinBottomY - foreheadTopY);

  const cheekLeftX = Math.min(face[234]?.x ?? 0.35, face[454]?.x ?? 0.65) * 1000;
  const cheekRightX = Math.max(face[234]?.x ?? 0.35, face[454]?.x ?? 0.65) * 1000;
  const faceWidth1000 = Math.max(eyeDistX * 1.6, cheekRightX - cheekLeftX);

  const noseTipX = (face[1]?.x ?? 0.5) * 1000;
  const faceCenterX = clamp(
    Math.round((leftEyeX + rightEyeX) * 0.35 + noseTipX * 0.3),
    100,
    900
  );

  // Estimate hair crown top using SelfieSegmentation silhouette above forehead
  let headTopY = clamp(Math.round(foreheadTopY - faceHeightMesh * 0.24), 10, foreheadTopY);
  let neckBaseY = clamp(
    Math.round(chinBottomY + faceHeightMesh * 0.26),
    chinBottomY + 20,
    940
  );
  let shoulderLeftX = clamp(Math.round(faceCenterX - faceWidth1000 * 1.45), 10, 460);
  let shoulderRightX = clamp(Math.round(faceCenterX + faceWidth1000 * 1.45), 540, 990);
  let backgroundUniform = true;

  if (segResult) {
    const { alpha } = segResult;
    const xStart = Math.max(0, Math.floor((cheekLeftX / 1000) * w));
    const xEnd = Math.min(w - 1, Math.ceil((cheekRightX / 1000) * w));
    const yForehead = Math.max(0, Math.floor((foreheadTopY / 1000) * h));
    const yChin = Math.min(h - 1, Math.ceil((chinBottomY / 1000) * h));

    // Scan upward from forehead to find exact top of hair
    let crownRow = yForehead;
    const minFGNeeded = Math.max(3, Math.floor((xEnd - xStart) * 0.16));
    for (let y = yForehead; y >= 0; y--) {
      let fgCount = 0;
      const rowOff = y * w;
      for (let x = xStart; x <= xEnd; x++) {
        if (alpha[rowOff + x] >= 120) fgCount++;
      }
      if (fgCount >= minFGNeeded) {
        crownRow = y;
      } else {
        break;
      }
    }
    const segHeadTopY = Math.round((crownRow / h) * 1000);
    // Keep crown plausible (never jump far above forehead + 50% faceHeight)
    headTopY = clamp(
      segHeadTopY,
      Math.max(5, Math.round(foreheadTopY - faceHeightMesh * 0.45)),
      Math.round(foreheadTopY - faceHeightMesh * 0.10)
    );

    // Scan downward below chin to detect collar / shoulder wideness transition
    const faceWidthPx = (faceWidth1000 / 1000) * w;
    let foundNeckBaseRow = Math.min(
      h - 1,
      Math.round(yChin + ((faceHeightMesh * 0.26) / 1000) * h)
    );
    const maxScanRow = Math.min(h - 1, Math.round(yChin + ((faceHeightMesh * 0.65) / 1000) * h));

    for (let y = yChin + Math.max(4, Math.round(h * 0.02)); y <= maxScanRow; y++) {
      const rowOff = y * w;
      let left = w;
      let right = -1;
      for (let x = 0; x < w; x++) {
        if (alpha[rowOff + x] >= 130) {
          if (x < left) left = x;
          right = x;
        }
      }
      if (right - left > faceWidthPx * 1.48) {
        foundNeckBaseRow = y;
        break;
      }
    }
    neckBaseY = clamp(Math.round((foundNeckBaseRow / h) * 1000), chinBottomY + 15, 930);

    // Measure connected left & right shoulders outward from torso center axis
    const centerPx = clamp(Math.round((faceCenterX / 1000) * w), 1, w - 2);
    const shStartRow = Math.min(h - 1, foundNeckBaseRow + Math.round(h * 0.04));
    const shEndRow = Math.min(h - 1, foundNeckBaseRow + Math.round(h * 0.16));
    let shLeftSum = 0;
    let shRightSum = 0;
    let shRows = 0;
    for (let y = shStartRow; y <= shEndRow; y++) {
      const rowOff = y * w;
      let left = centerPx;
      let gapL = 0;
      for (let x = centerPx; x >= 0; x--) {
        if (alpha[rowOff + x] >= 115) {
          left = x;
          gapL = 0;
        } else if (++gapL >= 4) {
          break;
        }
      }

      let right = centerPx;
      let gapR = 0;
      for (let x = centerPx; x < w; x++) {
        if (alpha[rowOff + x] >= 115) {
          right = x;
          gapR = 0;
        } else if (++gapR >= 4) {
          break;
        }
      }

      if (right > left + faceWidthPx * 1.2) {
        shLeftSum += left;
        shRightSum += right;
        shRows++;
      }
    }
    if (shRows > 0) {
      shoulderLeftX = clamp(Math.round(((shLeftSum / shRows) / w) * 1000), 5, 480);
      shoulderRightX = clamp(Math.round(((shRightSum / shRows) / w) * 1000), 520, 995);
    }

    // Check background uniformity via luma variance of pure BG pixels
    const imgData = ctx.getImageData(0, 0, w, h).data;
    let bgSum = 0;
    let bgSqSum = 0;
    let bgCnt = 0;
    for (let i = 0; i < w * h; i += 4) {
      if (alpha[i] < 25) {
        const idx = i * 4;
        const lum = 0.299 * imgData[idx] + 0.587 * imgData[idx + 1] + 0.114 * imgData[idx + 2];
        bgSum += lum;
        bgSqSum += lum * lum;
        bgCnt++;
      }
    }
    if (bgCnt > 20) {
      const mean = bgSum / bgCnt;
      const variance = Math.max(0, bgSqSum / bgCnt - mean * mean);
      backgroundUniform = Math.sqrt(variance) < 22 && mean > 235;
    }
  }

  // Biometric compliance heuristics from 478 landmarks
  const leftEyeGap = Math.abs((face[159]?.y ?? 0) - (face[145]?.y ?? 0)) * h;
  const rightEyeGap = Math.abs((face[386]?.y ?? 0) - (face[374]?.y ?? 0)) * h;
  const eyeScaleRef = (eyeDistX / 1000) * w;
  const eyesOpen =
    leftEyeGap > eyeScaleRef * 0.045 && rightEyeGap > eyeScaleRef * 0.045;

  const mouthGap = Math.abs((face[13]?.y ?? 0) - (face[14]?.y ?? 0)) * h;
  const neutralExpression = mouthGap < eyeScaleRef * 0.16;

  const faceMidCheeks = (cheekLeftX + cheekRightX) * 0.5;
  const noseOffsetRatio = Math.abs(noseTipX - faceMidCheeks) / Math.max(10, faceWidth1000);
  const facingForward = noseOffsetRatio < 0.12 && Math.abs(headTiltDeg) < 10;

  // Check face left/right lighting balance
  const faceImg = ctx.getImageData(
    clamp(Math.floor((cheekLeftX / 1000) * w), 0, w - 2),
    clamp(Math.floor((foreheadTopY / 1000) * h), 0, h - 2),
    clamp(Math.ceil((faceWidth1000 / 1000) * w), 2, w),
    clamp(Math.ceil((faceHeightMesh / 1000) * h), 2, h)
  );
  const fd = faceImg.data;
  const halfW = Math.floor(faceImg.width / 2);
  let leftLuma = 0;
  let rightLuma = 0;
  let lCnt = 0;
  let rCnt = 0;
  for (let y = 0; y < faceImg.height; y += 2) {
    for (let x = 0; x < faceImg.width; x += 2) {
      const idx = (y * faceImg.width + x) * 4;
      const l = 0.299 * fd[idx] + 0.587 * fd[idx + 1] + 0.114 * fd[idx + 2];
      if (x < halfW) {
        leftLuma += l;
        lCnt++;
      } else {
        rightLuma += l;
        rCnt++;
      }
    }
  }
  const avgL = lCnt > 0 ? leftLuma / lCnt : 128;
  const avgR = rCnt > 0 ? rightLuma / rCnt : 128;
  const evenLighting = Math.abs(avgL - avgR) < 34;

  const notes: string[] = [];
  if (!eyesOpen) notes.push("keep both eyes clearly open");
  if (!neutralExpression) notes.push("keep mouth closed with neutral expression");
  if (!facingForward) notes.push("face straight toward the camera");
  if (!evenLighting) notes.push("adjust Studio Lighting Balance for even face illumination");

  const complianceNote =
    notes.length === 0
      ? "Face, eyes, and shoulders aligned automatically to official biometric proportions."
      : `Tip: ${notes.join("; ")}.`;

  return {
    faceDetected: true,
    headTopY,
    chinBottomY,
    faceCenterX,
    leftEyeX,
    leftEyeY,
    rightEyeX,
    rightEyeY,
    neckBaseY,
    shoulderLeftX,
    shoulderRightX,
    headTiltDeg,
    eyesOpen,
    neutralExpression,
    facingForward,
    evenLighting,
    backgroundUniform,
    complianceNote,
  };
}
