import { useParams, Link, useOutletContext } from 'react-router-dom';
import { Share2, Copy, CheckCircle2, ArrowLeft, Moon, Sun } from 'lucide-react';
import { tools } from '../data/tools';
import { useState, useEffect, useRef, lazy, Suspense, type ComponentType } from 'react';
import SEO from '../components/SEO';
import { getToolSeoProfile } from '../utils/seoCopy.js';
import type { LayoutOutletContext } from '../components/Layout';
import { peekHandoffFiles } from '../lib/fileHandoff';
import { PRELOAD_ENABLED_TOOL_IDS } from '../data/smartToolRegistry';

function lazyWithRetry<T extends ComponentType<any>>(
  factory: () => Promise<{ default: T }>,
  retries = 2
) {
  return lazy(async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt <= retries; attempt++) {
      try {
        return await factory();
      } catch (err) {
        lastError = err;
        if (attempt < retries) {
          await new Promise((r) => setTimeout(r, 350 * (attempt + 1)));
        }
      }
    }
    const reloadKey = 'chunk_reload_attempted';
    try {
      if (!sessionStorage.getItem(reloadKey)) {
        sessionStorage.setItem(reloadKey, '1');
        window.location.reload();
        return new Promise<{ default: T }>(() => {});
      }
      sessionStorage.removeItem(reloadKey);
    } catch {
      // Ignore sessionStorage restrictions
    }
    throw lastError;
  });
}

// Lazy load all Image & PDF tool components
const SmartFileAssistant = lazyWithRetry(() => import('../tools/SmartFileAssistant'));
const BackgroundRemover = lazyWithRetry(() => import('../tools/BackgroundRemover'));
const BackgroundChanger = lazyWithRetry(() => import('../tools/BackgroundChanger'));
const AiPhotoEnhancer = lazyWithRetry(() => import('../tools/AiPhotoEnhancer'));
const PassportPhotoMaker = lazyWithRetry(() => import('../tools/PassportPhotoMaker'));
const A4PhotoSheetMaker = lazyWithRetry(() => import('../tools/A4PhotoSheetMaker'));
const IdCardPrintStudio = lazyWithRetry(() => import('../tools/IdCardPrintStudio'));
const GovernmentFormPhotoChecker = lazyWithRetry(() => import('../tools/GovernmentFormPhotoChecker'));
const ImageCompressor = lazyWithRetry(() => import('../tools/ImageCompressor'));
const PhotoSignResizer = lazyWithRetry(() => import('../tools/PhotoSignResizer'));
const ImageTools = lazyWithRetry(() => import('../tools/ImageTools'));
const ImageCropper = lazyWithRetry(() => import('../tools/ImageCropper'));
const ImageColorPicker = lazyWithRetry(() => import('../tools/ImageColorPicker'));
const PhotoFilters = lazyWithRetry(() => import('../tools/PhotoFilters'));
const RotateFlipImage = lazyWithRetry(() => import('../tools/RotateFlipImage'));
const ImageToText = lazyWithRetry(() => import('../tools/ImageToText'));
const GifMaker = lazyWithRetry(() => import('../tools/GifMaker'));
const FaviconGenerator = lazyWithRetry(() => import('../tools/FaviconGenerator'));
const SvgToPngConverter = lazyWithRetry(() => import('../tools/SvgToPngConverter'));
const PhotoCollageMaker = lazyWithRetry(() => import('../tools/PhotoCollageMaker'));
const ImageBorderFrameMaker = lazyWithRetry(() => import('../tools/ImageBorderFrameMaker'));
const PhotoMosaicMaker = lazyWithRetry(() => import('../tools/PhotoMosaicMaker'));
const StickerSheetMaker = lazyWithRetry(() => import('../tools/StickerSheetMaker'));
const ImageToAsciiArt = lazyWithRetry(() => import('../tools/ImageToAsciiArt'));
const ImageWatermarkRemover = lazyWithRetry(() => import('../tools/ImageWatermarkRemover'));
const WatermarkAdder = lazyWithRetry(() => import('../tools/WatermarkAdder'));
const VisitingCardDesigner = lazyWithRetry(() => import('../tools/VisitingCardDesigner'));
const StampDesigner = lazyWithRetry(() => import('../tools/StampDesigner'));
const CalendarMaker = lazyWithRetry(() => import('../tools/CalendarMaker'));
const IdCardMaker = lazyWithRetry(() => import('../tools/IdCardMaker'));

const PdfTools = lazyWithRetry(() => import('../tools/PdfTools'));
const WordToPdfTool = lazyWithRetry(() => import('../tools/WordToPdfTool'));
const WordToOnePage = lazyWithRetry(() => import('../tools/WordToOnePage'));
const SmartLetterheadStudio = lazyWithRetry(() => import('../tools/SmartLetterheadStudio'));
const AdvancedPdfEditor = lazyWithRetry(() => import('../tools/AdvancedPdfEditor'));
const AdvancedPdfCropper = lazyWithRetry(() => import('../tools/AdvancedPdfCropper'));
const PdfMetadataEditor = lazyWithRetry(() => import('../tools/PdfMetadataEditor'));
const PdfImageExtractor = lazyWithRetry(() => import('../tools/PdfImageExtractor'));
const PdfGrayscaleConverter = lazyWithRetry(() => import('../tools/PdfGrayscaleConverter'));
const PdfWatermarkTool = lazyWithRetry(() => import('../tools/PdfWatermarkTool'));
const PdfPageNumberDesigner = lazyWithRetry(() => import('../tools/PdfPageNumberDesigner'));
const PdfBookletLayoutTools = lazyWithRetry(() => import('../tools/PdfBookletLayoutTools'));
const PdfOrganizeTools = lazyWithRetry(() => import('../tools/PdfOrganizeTools'));
const PdfSecurityAndContentTools = lazyWithRetry(() => import('../tools/PdfSecurityAndContentTools'));
const PdfFormSignCompareTools = lazyWithRetry(() => import('../tools/PdfFormSignCompareTools'));
const PdfInvoiceGenerator = lazyWithRetry(() => import('../tools/PdfInvoiceGenerator'));
const PdfReaderStudio = lazyWithRetry(() => import('../tools/pdfReader/PdfReaderStudio'));
const MarriageBiodataMaker = lazyWithRetry(() => import('../tools/MarriageBiodataMaker'));
const AffidavitDraftMaker = lazyWithRetry(() => import('../tools/AffidavitDraftMaker'));
const SchoolAdmitCardMaker = lazyWithRetry(() => import('../tools/SchoolAdmitCardMaker'));
const GenericTool = lazyWithRetry(() => import('../tools/GenericTool'));

const ToolLoader = () => (
  <div className="space-y-3 py-4 animate-pulse" aria-busy="true" aria-label="Loading tool workspace">
    <div className="h-5 w-44 bg-bg-secondary rounded-md" />
    <div className="h-3.5 w-64 max-w-full bg-bg-secondary rounded-md" />
    <div className="h-44 w-full bg-bg-secondary/70 rounded-lg border border-border/50" />
  </div>
);

export default function ToolPage() {
  const { id } = useParams<{ id: string }>();
  const cleanId = id?.replace(/\/$/, '')?.trim()?.toLowerCase();
  const resolvedId = cleanId === 'pdf-to-text' ? 'pdf-to-word' : cleanId;
  const tool = tools.find((t) => t.id.toLowerCase() === resolvedId);
  const [copied, setCopied] = useState(false);
  const [fallbackHandoffFiles, setFallbackHandoffFiles] = useState<File[] | null>(null);
  const toolRef = useRef<HTMLDivElement>(null);
  const outletCtx = useOutletContext<LayoutOutletContext | undefined>();
  const isFullHeightStudio =
    tool?.id === 'passport-photo-maker' ||
    tool?.id === 'background-changer' ||
    tool?.id === 'pdf-reader-online';

  const isFreshToolWindow = Boolean(outletCtx?.isFreshToolWindow);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [id, tool, isFreshToolWindow]);

  useEffect(() => {
    if (!tool?.id || PRELOAD_ENABLED_TOOL_IDS.has(tool.id.toLowerCase())) {
      setFallbackHandoffFiles(null);
      return;
    }
    let active = true;
    peekHandoffFiles(tool.id)
      .then((files) => {
        if (!active) return;
        setFallbackHandoffFiles(files && files.length > 0 ? files : null);
      })
      .catch(() => {
        if (active) setFallbackHandoffFiles(null);
      });
    return () => {
      active = false;
    };
  }, [tool?.id]);

  if (!tool) {
    return (
      <div className="max-w-md mx-auto px-4 py-20 text-center space-y-3">
        <SEO
          title="Tool Not Found – SonuPix"
          description="The requested image or PDF tool could not be found on SonuPix."
          url="https://www.sonupix.com/404"
          noindex
        />
        <h1 className="text-xl font-bold text-text-primary">Tool Not Found</h1>
        <p className="text-xs sm:text-sm text-text-secondary">
          This tool is not available. Select an Image or PDF tool from the menu.
        </p>
        <Link to="/" className="btn bp text-xs">
          Back to Home
        </Link>
      </div>
    );
  }

  const renderTool = () => {
    if (tool.id === 'smart-file-assistant') return <SmartFileAssistant />;
    if (tool.id === 'background-remover') return <BackgroundRemover />;
    if (tool.id === 'background-changer') return <BackgroundChanger />;
    if (tool.id === 'ai-photo-enhancer') return <AiPhotoEnhancer />;
    if (tool.id === 'passport-photo-maker') return <PassportPhotoMaker />;
    if (tool.id === 'a4-photo-sheet-maker') return <A4PhotoSheetMaker />;
    if (tool.id === 'aadhaar-card-print-layout') return <IdCardPrintStudio key="aadhaar" variant="aadhaar" />;
    if (tool.id === 'pan-card-print-maker') return <IdCardPrintStudio key="pan" variant="pan" />;
    if (tool.id === 'government-form-photo-checker') return <GovernmentFormPhotoChecker />;
    if (tool.id === 'image-compressor') return <ImageCompressor />;
    if (tool.id === 'photo-sign-resizer') return <PhotoSignResizer />;
    if (tool.id === 'photo-collage-maker') return <PhotoCollageMaker />;
    if (tool.id === 'image-border-frame-maker') return <ImageBorderFrameMaker />;
    if (tool.id === 'photo-mosaic-maker') return <PhotoMosaicMaker />;
    if (tool.id === 'sticker-sheet-maker') return <StickerSheetMaker />;
    if (tool.id === 'image-to-ascii-art') return <ImageToAsciiArt />;
    if (tool.id === 'image-watermark-remover') return <ImageWatermarkRemover />;
    if (tool.id === 'watermark-adder') return <WatermarkAdder />;
    if (tool.id === 'image-cropper') return <ImageCropper />;
    if (tool.id === 'image-color-picker') return <ImageColorPicker />;
    if (tool.id === 'photo-filters') return <PhotoFilters />;
    if (tool.id === 'image-rotator-flipper') return <RotateFlipImage />;
    if (tool.id === 'image-to-text') return <ImageToText />;
    if (tool.id === 'gif-maker') return <GifMaker />;
    if (tool.id === 'favicon-generator') return <FaviconGenerator />;
    if (tool.id === 'svg-to-png') return <SvgToPngConverter />;
    if (tool.id === 'visiting-card-designer') return <VisitingCardDesigner />;
    if (tool.id === 'stamp-designer') return <StampDesigner />;
    if (tool.id === 'calendar-maker') return <CalendarMaker />;
    if (tool.id === 'id-card-maker') return <IdCardMaker />;
    if (tool.id === 'pdf-editor') return <AdvancedPdfEditor />;
    if (tool.id === 'crop-pdf') return <AdvancedPdfCropper />;
    if (tool.id === 'word-to-pdf') return <WordToPdfTool />;
    if (tool.id === 'word-to-one-page') return <WordToOnePage />;
    if (tool.id === 'smart-letterhead-studio') return <SmartLetterheadStudio />;
    if (tool.id === 'pdf-metadata-editor') return <PdfMetadataEditor />;
    if (tool.id === 'pdf-image-extractor') return <PdfImageExtractor />;
    if (tool.id === 'pdf-grayscale-converter') return <PdfGrayscaleConverter />;
    if (tool.id === 'add-watermark-to-pdf' || tool.id === 'pdf-watermark') return <PdfWatermarkTool />;
    if (tool.id === 'pdf-page-number-designer') return <PdfPageNumberDesigner />;
    if (['pdf-booklet-maker', 'pdf-print-layout-optimizer', 'pdf-page-size-converter'].includes(tool.id)) {
      return <PdfBookletLayoutTools key={tool.id} toolId={tool.id} />;
    }
    if (['pdf-page-reorder-studio', 'pdf-blank-page-remover', 'pdf-to-long-image'].includes(tool.id)) {
      return <PdfOrganizeTools key={tool.id} toolId={tool.id} />;
    }
    if (['pdf-redaction-tool', 'pdf-bookmark-generator', 'pdf-to-editable-html'].includes(tool.id)) {
      return <PdfSecurityAndContentTools key={tool.id} toolId={tool.id} />;
    }
    if (['pdf-form-filler', 'pdf-signature-studio', 'pdf-compare-tool'].includes(tool.id)) {
      return <PdfFormSignCompareTools key={tool.id} toolId={tool.id} />;
    }
    if (tool.id === 'pdf-invoice-generator') return <PdfInvoiceGenerator />;
    if (tool.id === 'pdf-reader-online') return <PdfReaderStudio />;
    if (tool.id === 'marriage-biodata-maker') return <MarriageBiodataMaker />;
    if (tool.id === 'affidavit-draft-maker') return <AffidavitDraftMaker />;
    if (tool.id === 'school-admit-card-maker') return <SchoolAdmitCardMaker />;
    if (tool.c === 'image') return <ImageTools toolId={tool.id} />;
    if (tool.c === 'pdf') return <PdfTools toolId={tool.id} />;
    return <GenericTool tool={tool} />;
  };

  const toolUrl = `https://www.sonupix.com/${tool.id}`;
  const categoryName = tool.c === 'pdf' ? 'PDF Tools' : 'Image Tools';
  const seoProfile = getToolSeoProfile(tool, categoryName);

  const softwareSchema = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: tool.n,
    applicationCategory: 'MultimediaApplication',
    operatingSystem: 'Web, Windows, macOS, Android, iOS',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
    description: seoProfile.description,
    url: toolUrl,
    publisher: { '@type': 'Organization', name: 'SonuPix', url: 'https://www.sonupix.com/' },
  };

  const breadcrumbSchema = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: 'https://www.sonupix.com/' },
      { '@type': 'ListItem', position: 2, name: categoryName, item: `https://www.sonupix.com/${tool.c}` },
      { '@type': 'ListItem', position: 3, name: tool.n, item: toolUrl },
    ],
  };

  const handleCopy = () => {
    try {
      navigator.clipboard.writeText(toolUrl);
    } catch {
      // Ignore clipboard restrictions
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleShare = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: tool.n, text: tool.d, url: toolUrl });
      } catch {
        // User cancelled share
      }
    } else {
      handleCopy();
    }
  };

  return (
    <div
      ref={toolRef}
      className={
        isFreshToolWindow
          ? 'min-h-[100dvh] lg:h-[100dvh] lg:overflow-hidden w-full flex flex-col bg-bg text-text-primary'
          : 'max-w-[1240px] mx-auto w-full px-1.5 sm:px-3 py-1.5 sm:py-2 space-y-1.5 sm:space-y-2'
      }
    >
      <SEO
        title={seoProfile.title}
        description={seoProfile.description}
        keywords={seoProfile.keywords}
        url={toolUrl}
        type="SoftwareApplication"
        schema={[softwareSchema, breadcrumbSchema]}
      />

      <header
        className={
          isFreshToolWindow
            ? 'sticky top-0 z-[70] h-9.5 bg-surface/95 backdrop-blur-md border-b border-border px-2 sm:px-2.5 flex items-center justify-between gap-2 shrink-0'
            : 'flex items-center justify-between gap-2 px-0.5'
        }
      >
        <div className="flex items-center gap-2 min-w-0">
          {isFreshToolWindow && (
            <>
              <Link
                to="/"
                className="h-8 px-2.5 rounded-lg border border-border bg-bg hover:bg-bg-secondary text-text-primary text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0"
                aria-label="Back to Tools"
              >
                <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
                <span className="hidden sm:inline">Tools</span>
              </Link>
              <span className="hidden sm:block h-5 w-px bg-border shrink-0" aria-hidden="true" />
            </>
          )}

          <span
            className={
              isFreshToolWindow
                ? 'w-7 h-7 rounded-md bg-bg-secondary border border-border flex items-center justify-center text-sm shrink-0'
                : 'w-8.5 h-8.5 rounded-lg bg-surface border border-border flex items-center justify-center text-base shrink-0'
            }
          >
            {tool.i}
          </span>

          <div className="min-w-0 flex items-center gap-2">
            <div className="min-w-0">
              <h1
                className={
                  isFreshToolWindow
                    ? 'text-xs sm:text-sm font-bold text-text-primary tracking-tight leading-tight truncate'
                    : 'text-sm sm:text-base font-bold text-text-primary tracking-tight leading-tight truncate'
                }
              >
                {tool.n}
              </h1>
              {!isFreshToolWindow && (
                <p className="text-[11px] sm:text-xs text-text-secondary truncate max-w-[60vw] sm:max-w-[520px]">
                  {tool.d}
                </p>
              )}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleCopy}
            className="h-8 px-2.5 rounded-lg border border-border bg-surface hover:bg-bg-secondary text-text-secondary hover:text-text-primary text-xs font-medium inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            title="Copy link"
          >
            {copied ? (
              <CheckCircle2 className="w-3.5 h-3.5 text-success" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
            <span className="hidden sm:inline">{copied ? 'Copied' : 'Copy Link'}</span>
          </button>

          <button
            type="button"
            onClick={handleShare}
            className="h-8 w-8 rounded-lg border border-border bg-surface hover:bg-bg-secondary text-text-secondary hover:text-text-primary inline-flex items-center justify-center transition-colors cursor-pointer"
            title="Share tool"
            aria-label="Share tool"
          >
            <Share2 className="w-3.5 h-3.5" />
          </button>

          {isFreshToolWindow && outletCtx?.toggleTheme && (
            <button
              type="button"
              onClick={outletCtx.toggleTheme}
              className="h-8 w-8 rounded-lg border border-border bg-surface hover:bg-bg-secondary text-text-secondary hover:text-text-primary inline-flex items-center justify-center transition-colors cursor-pointer"
              aria-label={outletCtx.isDark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={outletCtx.isDark ? 'Light mode' : 'Dark mode'}
            >
              {outletCtx.isDark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          )}
        </div>
      </header>

      {fallbackHandoffFiles && fallbackHandoffFiles.length > 0 && (
        <div className="mx-1 sm:mx-1.5 px-3 py-2 rounded-lg bg-accent/10 border border-accent/25 text-xs text-text-primary flex items-center justify-between gap-2 shrink-0">
          <span className="truncate">
            Ready with <strong>{fallbackHandoffFiles.length}</strong> file
            {fallbackHandoffFiles.length > 1 ? 's' : ''} from Smart File Assistant. Drop or select them below if not auto-loaded.
          </span>
          <button
            type="button"
            onClick={() => setFallbackHandoffFiles(null)}
            className="text-[11px] font-semibold text-accent hover:underline shrink-0 cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      <div
        className={
          isFreshToolWindow
            ? 'flex-1 w-full flex flex-col min-h-0 lg:overflow-hidden px-1 sm:px-1.5 py-0.5'
            : 'w-full'
        }
      >
        <div
          className={
            isFreshToolWindow
              ? isFullHeightStudio
                ? 'w-full flex-1 flex flex-col min-h-0 lg:overflow-hidden'
                : 'w-full flex-1 flex flex-col min-h-0 lg:overflow-y-auto lg:overflow-x-hidden bg-surface border border-border rounded-lg p-1 sm:p-1.5 shadow-xs'
              : 'bg-surface border border-border rounded-lg p-1.5 sm:p-2 shadow-xs'
          }
        >
          <Suspense fallback={<ToolLoader />}>
            {renderTool()}
          </Suspense>
        </div>
      </div>
    </div>
  );
}
