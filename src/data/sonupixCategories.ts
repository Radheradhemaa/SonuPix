import { tools } from './tools';

export type SonuPixTool = (typeof tools)[number];

export type SonuPixCategoryId =
  | 'photo-editing'
  | 'passport-id'
  | 'background-editing'
  | 'pdf-documents'
  | 'image-conversion'
  | 'creative-design'
  | 'productivity-tools';

export interface SonuPixCategoryMeta {
  id: SonuPixCategoryId;
  name: string;
  shortName: string;
  description: string;
  accentHex: string;
  route: string;
  legacyCategory?: string;
}

export const SONUPIX_CATEGORIES: SonuPixCategoryMeta[] = [
  {
    id: 'photo-editing',
    name: 'Photo Editing',
    shortName: 'Photo',
    description: 'Enhance, retouch, crop, resize, compress, watermark, and inspect images in full resolution.',
    accentHex: '#7C3AED',
    route: '/photo-editing',
    legacyCategory: 'image',
  },
  {
    id: 'passport-id',
    name: 'Passport & ID Photo',
    shortName: 'Passport & ID',
    description: 'Create compliant passport photos, Aadhaar & PAN print sheets, exam checkers, and ID cards.',
    accentHex: '#06B6D4',
    route: '/passport-id',
  },
  {
    id: 'background-editing',
    name: 'Background Editing',
    shortName: 'Background',
    description: 'Remove and replace photo or video backgrounds cleanly with local processing and studio backdrops.',
    accentHex: '#8B5CF6',
    route: '/background-editing',
  },
  {
    id: 'pdf-documents',
    name: 'PDF & Document Tools',
    shortName: 'PDF & Docs',
    description: 'Edit, merge, split, compress, sign, redact, convert, and build polished PDF & Word documents.',
    accentHex: '#F59E0B',
    route: '/pdf-documents',
    legacyCategory: 'pdf',
  },
  {
    id: 'image-conversion',
    name: 'Image Conversion',
    shortName: 'Conversion',
    description: 'Convert between JPG, PNG, WebP, SVG, GIF, OCR text, favicons, and PDF image formats fast.',
    accentHex: '#10B981',
    route: '/image-conversion',
  },
  {
    id: 'creative-design',
    name: 'Creative Design',
    shortName: 'Creative',
    description: 'Design collages, frames, mosaics, sticker sheets, visiting cards, stamps, calendars, and QR codes.',
    accentHex: '#EC4899',
    route: '/creative-design',
  },
  {
    id: 'productivity-tools',
    name: 'Productivity Tools',
    shortName: 'Productivity',
    description: 'Calculators, SEO helpers, developer formatters, text utilities, and social media workflows.',
    accentHex: '#38BDF8',
    route: '/productivity-tools',
  },
];

const CATEGORY_OVERRIDES: Record<string, SonuPixCategoryId> = {
  // Background Editing
  'background-remover': 'background-editing',
  'background-changer': 'background-editing',

  // Passport & ID Photo
  'passport-photo-maker': 'passport-id',
  'a4-photo-sheet-maker': 'passport-id',
  'aadhaar-card-print-layout': 'passport-id',
  'pan-card-print-maker': 'passport-id',
  'government-form-photo-checker': 'passport-id',
  'photo-sign-resizer': 'passport-id',
  'id-card-maker': 'passport-id',
  'school-admit-card-maker': 'passport-id',
  'marriage-biodata-maker': 'passport-id',

  // Photo Editing
  'ai-photo-enhancer': 'photo-editing',
  'image-compressor': 'photo-editing',
  'image-resizer': 'photo-editing',
  'image-cropper': 'photo-editing',
  'image-rotator-flipper': 'photo-editing',
  'photo-filters': 'photo-editing',
  'watermark-adder': 'photo-editing',
  'image-watermark-remover': 'photo-editing',
  'image-metadata-viewer': 'photo-editing',
  'image-color-picker': 'photo-editing',
  'smart-file-assistant': 'photo-editing',

  // Image Conversion
  'image-converter': 'image-conversion',
  'image-to-text': 'image-conversion',
  'svg-to-png': 'image-conversion',
  'gif-maker': 'image-conversion',
  'favicon-generator': 'image-conversion',
  'image-to-ascii-art': 'image-conversion',
  'pdf-to-jpg': 'image-conversion',
  'pdf-to-png': 'image-conversion',
  'jpg-to-pdf': 'image-conversion',
  'png-to-pdf': 'image-conversion',
  'pdf-to-long-image': 'image-conversion',

  // Creative Design
  'photo-collage-maker': 'creative-design',
  'image-border-frame-maker': 'creative-design',
  'photo-mosaic-maker': 'creative-design',
  'sticker-sheet-maker': 'creative-design',
  'visiting-card-designer': 'creative-design',
  'stamp-designer': 'creative-design',
  'calendar-maker': 'creative-design',
  'qr-code-generator': 'creative-design',
  'barcode-generator': 'creative-design',
  'color-palette-generator': 'creative-design',
  'spin-wheel-random-picker': 'creative-design',
  'random-picker': 'creative-design',

  // Docs moved into PDF & Documents
  'docs-editor': 'pdf-documents',
  'resume-maker': 'pdf-documents',
};

export function getStudioCategoryId(tool: SonuPixTool): SonuPixCategoryId {
  if (CATEGORY_OVERRIDES[tool.id]) {
    return CATEGORY_OVERRIDES[tool.id];
  }
  if (tool.c === 'pdf') return 'pdf-documents';
  if (tool.c === 'image') return 'photo-editing';
  return 'productivity-tools';
}

export function getStudioCategoryMeta(id: SonuPixCategoryId): SonuPixCategoryMeta {
  return SONUPIX_CATEGORIES.find((c) => c.id === id) || SONUPIX_CATEGORIES[0];
}

export function getStudioCategoryForTool(tool: SonuPixTool): SonuPixCategoryMeta {
  return getStudioCategoryMeta(getStudioCategoryId(tool));
}

export function getToolsByStudioCategory(categoryId: SonuPixCategoryId): SonuPixTool[] {
  return tools.filter((t) => getStudioCategoryId(t) === categoryId);
}

export const STUDIO_CATEGORY_IDS = new Set<string>(SONUPIX_CATEGORIES.map((c) => c.id));

export function isStudioCategoryId(value: string): value is SonuPixCategoryId {
  return STUDIO_CATEGORY_IDS.has(value);
}

export const FEATURED_TOOL_IDS: string[] = [
  'background-changer',
  'passport-photo-maker',
  'ai-photo-enhancer',
  'pdf-editor',
  'qr-code-generator',
  'visiting-card-designer',
  'smart-letterhead-studio',
  'image-compressor',
];

export const POPULAR_TOOL_IDS: string[] = [
  'background-remover',
  'passport-photo-maker',
  'merge-pdf',
  'compress-pdf',
  'pdf-to-word',
  'word-to-pdf',
  'image-compressor',
  'photo-sign-resizer',
  'qr-code-generator',
  'pdf-signature-studio',
  'sticker-sheet-maker',
  'id-card-maker',
];

export const RECENTLY_ADDED_TOOL_IDS: string[] = [
  'smart-file-assistant',
  'smart-letterhead-studio',
  'word-to-one-page',
  'marriage-biodata-maker',
  'affidavit-draft-maker',
  'school-admit-card-maker',
  'calendar-maker',
  'stamp-designer',
];

export function resolveToolsByIds(ids: string[]): SonuPixTool[] {
  const byId = new Map(tools.map((t) => [t.id, t]));
  return ids.map((id) => byId.get(id)).filter((t): t is SonuPixTool => Boolean(t));
}

export function getStudioCategoryCounts(): Record<SonuPixCategoryId, number> {
  const counts: Record<SonuPixCategoryId, number> = {
    'photo-editing': 0,
    'passport-id': 0,
    'background-editing': 0,
    'pdf-documents': 0,
    'image-conversion': 0,
    'creative-design': 0,
    'productivity-tools': 0,
  };
  for (const t of tools) {
    counts[getStudioCategoryId(t)] += 1;
  }
  return counts;
}
