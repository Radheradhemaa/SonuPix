export type StudioStep = "crop" | "bg-remove" | "bg-color" | "clothes" | "print";

export interface PassportStandard {
  id: string;
  country: string;
  documentName: string;
  widthMm: number;
  heightMm: number;
  /** Target eye line from bottom edge as percentage (0..1) */
  eyeLineFromBottomPct: number;
  /** Official head height (crown to chin) as fraction of photo height */
  headHeightPct: number;
  headMinMm: number;
  headMaxMm: number;
  recommendedBg: string;
  notes: string;
}

export interface PhotoLandmarks {
  faceDetected: boolean;
  headTopY: number;
  chinBottomY: number;
  faceCenterX: number;
  leftEyeX: number;
  leftEyeY: number;
  rightEyeX: number;
  rightEyeY: number;
  neckBaseY: number;
  shoulderLeftX: number;
  shoulderRightX: number;
  headTiltDeg: number;
  eyesOpen: boolean;
  neutralExpression: boolean;
  facingForward: boolean;
  evenLighting: boolean;
  backgroundUniform: boolean;
  complianceNote: string;
}

export interface CropTransform {
  /** Multiplier relative to cover-fit scale (1.0 = fits standard frame) */
  zoom: number;
  /** Normalized pan offset in output-width fractions */
  offsetX: number;
  /** Normalized pan offset in output-height fractions */
  offsetY: number;
  /** Fine rotation in degrees (-25..25) */
  rotationDeg: number;
  showBiometricGuides: boolean;
}

export interface ManualCropRect {
  /** Normalized left edge (0..1 of source image width) */
  x: number;
  /** Normalized top edge (0..1 of source image height) */
  y: number;
  /** Normalized width (0..1 of source image width) */
  w: number;
  /** Normalized height (0..1 of source image height) */
  h: number;
}

export type SegmentationStage =
  | "idle"
  | "running-fast"
  | "fast-ready"
  | "modnet-ready"
  | "combined-ready"
  | "error";

export type TouchUpTool =
  | "none"
  | "acne"
  | "blackspot"
  | "smooth"
  | "erase"
  | "restore"
  | "cut-suit"
  | "restore-suit";

export interface BgRemoveState {
  enabled: boolean;
  /** Perceptual color sensitivity / cutout tightness 10..90 */
  sensitivity: number;
  /** Edge feathering 0..8 */
  feather: number;
  /** Touch-up brush mode */
  brushMode: TouchUpTool;
  brushSize: number;
  /** Incremented whenever user finishes a brush stroke or changes matte */
  maskVersion: number;
}

export interface BgColorState {
  color: string;
  brightness: number; // -25..25
  contrast: number; // -20..25
  warmth: number; // -20..20
  faceSmooth: number; // 0..100
  faceGlow: number; // 0..100
  ultraHd: number; // 0..100
}

export interface AttireOption {
  id: string;
  label: string;
  category: "none" | "mens" | "womens" | "unisex";
  imageUrl?: string;
  /** Ratio of attire natural height where half-collar rim anchors vertically (0..1) */
  collarTopRatio: number;
  /** Ratio of attire natural height where front collar side wings meet neck sides */
  collarSideRatio?: number;
  /** Ratio of attire natural width across outer shoulders */
  shoulderSpanRatio: number;
  /** Half-width ratio (0..0.2) of inner neck cutout strictly between collar wings */
  neckCutHalfWRatio?: number;
  /** Bottom Y ratio (0..0.35) of inner neck cutout above tie/blouse front */
  neckCutBottomRatio?: number;
  /** True when dark inner jacket lining inside the collar V should also clear */
  neckCutAnyColor?: boolean;
}

export interface ClothesState {
  attireId: string;
  offsetX: number; // -0.25..0.25 of output width
  offsetY: number; // -0.22..0.22 of output height
  scale: number; // 0.55..1.65
  widthScale: number; // 0.70..1.40
  heightScale: number; // 0.75..1.35
  rotationDeg: number; // -12..12
  brightness: number; // -25..25
  opacity: number; // 0.5..1.0
}

export interface PaperPreset {
  id: string;
  label: string;
  widthMm: number;
  heightMm: number;
  description: string;
  fixedCols?: number;
  topAligned?: boolean;
  lockPortrait?: boolean;
}

export interface PrintSettings {
  dpi: 300 | 600;
  format: "image/png" | "image/jpeg";
  jpegQuality: number;
  paperId: string;
  copies: number; // 0 = auto-fill max
  gapMm: number;
  showCutMarks: boolean;
  previewMode: "single" | "sheet";
}
