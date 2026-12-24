export interface ToolDefinition {
  id: string;
  c: 'image';
  n: string;
  d: string;
  i: string;
  b: string;
  popular?: boolean;
}

export const tools: ToolDefinition[] = [
  { id: 'background-remover', c: 'image', n: 'AI Background Remover', d: 'Remove image backgrounds instantly with professional precision using MediaPipe & MODNet AI.', i: '🪄', b: '#fff0eb', popular: true },
  { id: 'ai-photo-enhancer', c: 'image', n: 'AI Photo Enhancer 4X', d: 'Enhance blurry photos, restore faces with RestoreFormer++/GFPGAN, upscale 4× with Real-ESRGAN, and export exact 2440×2578 px locally.', i: '✨', b: '#fff0eb', popular: true },
  { id: 'passport-photo-maker', c: 'image', n: 'Passport Photo Maker', d: 'Create professional passport photos with background removal and auto-print layouts.', i: '👤', b: '#fff0eb', popular: true },
  { id: 'a4-photo-sheet-maker', c: 'image', n: 'A4 Photo Sheet Maker', d: 'Arrange multiple photos on A4 Portrait or Landscape sheets in 2, 4, 6, 8, 10, or 35×45mm passport layouts at 300 DPI.', i: '🗂️', b: '#fff0eb', popular: true },
  { id: 'aadhaar-card-print-layout', c: 'image', n: 'Aadhaar Card Print Layout', d: 'Arrange Aadhaar front and back at exact CR80 size (85.6×54mm) on A4 or 4×6 paper with cut marks and 300 DPI PDF export.', i: '🪪', b: '#fff0eb', popular: true },
  { id: 'pan-card-print-maker', c: 'image', n: 'PAN Card Print Maker', d: 'Arrange PAN card front and back for crisp A4 or 4×6 printing with duplex fold guides, borders, and 300 DPI PDF/JPG/PNG export.', i: '💳', b: '#fff0eb', popular: true },
  { id: 'government-form-photo-checker', c: 'image', n: 'Government Form Photo Checker', d: 'Check photo, signature, and document scans for SSC, UPSC, NEET/JEE, IBPS, RRB, PAN, and Passport KB/size rules with 1-click Auto-Fix.', i: '✅', b: '#fff0eb', popular: true },
  { id: 'image-compressor', c: 'image', n: 'Image Compressor', d: 'Compress images without losing quality.', i: '🗜️', b: '#fff0eb', popular: true },
  { id: 'image-to-text', c: 'image', n: 'Image to Text (OCR)', d: 'Extract editable text from images, screenshots, receipts, and scanned documents with 20+ languages.', i: '📝', b: '#fff0eb', popular: true },
  { id: 'photo-sign-resizer', c: 'image', n: 'Photo & Sign Resizer', d: 'Resize photo and signature to exact KB and pixels.', i: '🖼️', b: '#fff0eb', popular: true },
  { id: 'image-resizer', c: 'image', n: 'Image Resizer', d: 'Resize images to exact dimensions.', i: '↔️', b: '#fff0eb' },
  { id: 'image-cropper', c: 'image', n: 'Image Cropper', d: 'Crop images online easily.', i: '✂️', b: '#fff0eb' },
  { id: 'image-converter', c: 'image', n: 'Image Converter', d: 'Convert images between formats.', i: '🔄', b: '#fff0eb' },
  { id: 'image-rotator-flipper', c: 'image', n: 'Image Rotator & Flipper', d: 'Rotate and flip images.', i: '🔃', b: '#fff0eb' },
  { id: 'photo-filters', c: 'image', n: 'Photo Filters', d: 'Apply filters to your photos.', i: '🎨', b: '#fff0eb' },
  { id: 'watermark-adder', c: 'image', n: 'Watermark Adder', d: 'Add customizable text and logo/image watermarks with drag positioning, tiling, blend modes, and batch ZIP export.', i: '💧', b: '#fff0eb', popular: true },
  { id: 'image-metadata-viewer', c: 'image', n: 'Image Metadata Viewer', d: 'View EXIF data of images.', i: '🔍', b: '#fff0eb' },
  { id: 'image-color-picker', c: 'image', n: 'Image Color Picker', d: 'Pick colors from an image.', i: '🎯', b: '#fff0eb' },
  { id: 'gif-maker', c: 'image', n: 'GIF Maker', d: 'Create GIFs from images.', i: '🎬', b: '#fff0eb' },
  { id: 'favicon-generator', c: 'image', n: 'Favicon Generator', d: 'Create pixel-perfect multi-size favicons from any image.', i: '🌟', b: '#fff0eb', popular: true },
  { id: 'svg-to-png', c: 'image', n: 'SVG to PNG Converter', d: 'Convert SVG files to PNG with custom resolution and background.', i: '🔄', b: '#fff0eb' },
  { id: 'photo-collage-maker', c: 'image', n: 'Photo Collage Maker', d: 'Create custom grid photo collages with drag-to-pan slots, aspect ratios, frames, and captions.', i: '🧩', b: '#fff0eb', popular: true },
  { id: 'image-border-frame-maker', c: 'image', n: 'Image Border & Frame Maker', d: 'Add Polaroid, wood, gold luxury, neon glow, 35mm film, and gallery mat frames to photos.', i: '🖼️', b: '#fff0eb', popular: true },
  { id: 'photo-mosaic-maker', c: 'image', n: 'Photo Mosaic Maker', d: 'Build multi-photo tile mosaics (up to 300 photos), self-slice mosaics, or honeycomb hex & diamond mosaics with zoom inspect and 4K/PDF export.', i: '🎨', b: '#fff0eb', popular: true },
  { id: 'sticker-sheet-maker', c: 'image', n: 'Sticker Sheet Maker', d: 'Create printable die-cut vinyl sticker sheets with auto-pack & freeform drag, BG removal, kiss-cut borders, Cricut marks, and 300 DPI PDF/PNG/JPG/SVG cut-line export.', i: '🏷️', b: '#fff0eb', popular: true },
  { id: 'image-to-ascii-art', c: 'image', n: 'Image to ASCII Art', d: 'Convert any photo into monochrome, matrix green, or full-color ASCII art (.TXT, .HTML, .PNG).', i: '⌨️', b: '#fff0eb' },
  { id: 'image-watermark-remover', c: 'image', n: 'Image Watermark Remover', d: 'Remove text watermarks, logos, and blemishes with edge-aware inpainting, texture cloning, and clone stamp.', i: '🪄', b: '#fff0eb', popular: true },
];
