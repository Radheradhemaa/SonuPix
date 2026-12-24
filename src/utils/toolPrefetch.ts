const prefetchedTools = new Set<string>();

const SPECIFIC_PREFETCHERS: Record<string, () => Promise<unknown>> = {
  'background-remover': () => import('../tools/BackgroundRemover'),
  'ai-photo-enhancer': () => import('../tools/AiPhotoEnhancer'),
  'passport-photo-maker': () => import('../tools/PassportPhotoMaker'),
  'a4-photo-sheet-maker': () => import('../tools/A4PhotoSheetMaker'),
  'aadhaar-card-print-layout': () => import('../tools/IdCardPrintStudio'),
  'pan-card-print-maker': () => import('../tools/IdCardPrintStudio'),
  'government-form-photo-checker': () => import('../tools/GovernmentFormPhotoChecker'),
  'image-compressor': () => import('../tools/ImageCompressor'),
  'photo-sign-resizer': () => import('../tools/PhotoSignResizer'),
  'photo-collage-maker': () => import('../tools/PhotoCollageMaker'),
  'image-border-frame-maker': () => import('../tools/ImageBorderFrameMaker'),
  'photo-mosaic-maker': () => import('../tools/PhotoMosaicMaker'),
  'sticker-sheet-maker': () => import('../tools/StickerSheetMaker'),
  'image-to-ascii-art': () => import('../tools/ImageToAsciiArt'),
  'image-watermark-remover': () => import('../tools/ImageWatermarkRemover'),
  'watermark-adder': () => import('../tools/WatermarkAdder'),
  'image-cropper': () => import('../tools/ImageCropper'),
  'image-color-picker': () => import('../tools/ImageColorPicker'),
  'photo-filters': () => import('../tools/PhotoFilters'),
  'image-rotator-flipper': () => import('../tools/RotateFlipImage'),
  'image-to-text': () => import('../tools/ImageToText'),
  'gif-maker': () => import('../tools/GifMaker'),
  'favicon-generator': () => import('../tools/FaviconGenerator'),
  'svg-to-png': () => import('../tools/SvgToPngConverter'),
};

const fallbackImageTools = () => import('../tools/ImageTools');

export function prefetchToolChunk(toolId: string) {
  if (prefetchedTools.has(toolId)) return;
  prefetchedTools.add(toolId);

  const fn = SPECIFIC_PREFETCHERS[toolId] || fallbackImageTools;
  void fn().catch(() => {
    prefetchedTools.delete(toolId);
  });
}
