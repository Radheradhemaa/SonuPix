import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowRight,
  ChevronDown,
  ShieldCheck,
  Zap,
  Layers,
  Smartphone,
} from 'lucide-react';
import { categories, tools } from '../data/tools';
import {
  SONUPIX_CATEGORIES,
  FEATURED_TOOL_IDS,
  POPULAR_TOOL_IDS,
  RECENTLY_ADDED_TOOL_IDS,
  getStudioCategoryCounts,
  getStudioCategoryId,
  getStudioCategoryMeta,
  getToolsByStudioCategory,
  isStudioCategoryId,
  resolveToolsByIds,
  type SonuPixCategoryId,
} from '../data/sonupixCategories';
import {
  SonuPixButton,
  SonuPixCategoryCard,
  SonuPixSearch,
  SonuPixToolCard,
  STUDIO_CATEGORY_ICONS,
} from '../components/sonupix';
import SEO from '../components/SEO';

import heroStudioImg from '../assets/images/sonupix_hero_multitools_1798876508375.jpg';
import showcaseBgImg from '../assets/images/sonupix_bg_studio_showcase_1798876506744.jpg';
import showcasePassportImg from '../assets/images/sonupix_passport_sheet_showcase_1798876510084.jpg';
import showcaseCreativeImg from '../assets/images/sonupix_creative_multitool_showcase_1798876508538.jpg';

const SHOWCASE_IMAGES: Partial<Record<SonuPixCategoryId, { src: string; alt: string }>> = {
  'background-editing': {
    src: showcaseBgImg,
    alt: 'Portrait background remover and blue studio backdrop replacement preview',
  },
  'passport-id': {
    src: showcasePassportImg,
    alt: 'Glossy printed A4 passport photo sheet with scissors, ruler, and ID card',
  },
  'creative-design': {
    src: showcaseCreativeImg,
    alt: 'Creative multi-tool print desk with photo collage, stickers, ID badge, cards, and swatches',
  },
};

const WHY_ITEMS = [
  {
    icon: ShieldCheck,
    title: 'Private by Design',
    description:
      'Photo edits, background removal, and PDF processing execute locally inside your browser so sensitive files stay on your device.',
  },
  {
    icon: Zap,
    title: 'Fast Local Processing',
    description:
      'Instant previews with WebAssembly, Canvas, and hardware acceleration eliminate upload queues and waiting screens.',
  },
  {
    icon: Layers,
    title: 'Complete Creative Suite',
    description:
      'All 176 photo, passport, PDF, conversion, design, and productivity utilities share one clean workspace without switching tabs.',
  },
  {
    icon: Smartphone,
    title: 'Desktop & Mobile Ready',
    description:
      'Responsive editing panels, touch-friendly drag-and-drop uploads, and 300 DPI print exports work smoothly on phones and desktops.',
  },
];

const HOME_FAQS = [
  {
    q: 'Are my photos and PDF documents uploaded to a server?',
    a: 'No. SonuPix processes your images, passport sheets, signatures, and PDF documents directly in your browser using modern web APIs. Your files stay private on your device.',
  },
  {
    q: 'Do I need to create an account or pay to use SonuPix tools?',
    a: 'No sign-up is required. Every tool across photo editing, passport printing, background removal, PDF editing, and creative design opens immediately in your browser.',
  },
  {
    q: 'Can I print passport, Aadhaar, and PAN photos at exact size?',
    a: 'Yes. Dedicated print studio tools arrange photos and ID cards at accurate millimeter dimensions (including 35×45mm and CR80 85.6×54mm) with cut marks and 300 DPI A4 or 4×6 PDF export.',
  },
  {
    q: 'Which browsers and devices work best with SonuPix?',
    a: 'SonuPix runs smoothly on current versions of Chrome, Edge, Safari, and Firefox across Windows, macOS, Android, and iOS with touch-friendly sliders and drag-and-drop uploads.',
  },
  {
    q: 'Are all my favorite tools still available at their original links?',
    a: 'Yes. Every existing tool route remains preserved alongside the new category views so bookmarks and shared links continue working seamlessly.',
  },
];

interface HomeProps {
  categoryProp?: string;
}

export default function Home({ categoryProp }: HomeProps) {
  const [directoryFilter, setDirectoryFilter] = useState<'all' | SonuPixCategoryId>('all');
  const [openFaqIndex, setOpenFaqIndex] = useState<number | null>(0);

  const categoryCounts = useMemo(() => getStudioCategoryCounts(), []);
  const featuredTools = useMemo(() => resolveToolsByIds(FEATURED_TOOL_IDS), []);
  const popularTools = useMemo(() => resolveToolsByIds(POPULAR_TOOL_IDS), []);
  const recentTools = useMemo(() => resolveToolsByIds(RECENTLY_ADDED_TOOL_IDS), []);

  const isLandingHome = !categoryProp;
  const activeStudioCat = categoryProp && isStudioCategoryId(categoryProp)
    ? getStudioCategoryMeta(categoryProp)
    : undefined;
  const activeLegacyCat =
    !activeStudioCat && categoryProp && categoryProp !== 'all'
      ? categories.find((c) => c.id === categoryProp)
      : undefined;

  const filteredDirectoryTools = useMemo(() => {
    if (activeStudioCat) return getToolsByStudioCategory(activeStudioCat.id);
    if (activeLegacyCat) return tools.filter((t) => t.c === activeLegacyCat.id);
    if (directoryFilter === 'all') return tools;
    return tools.filter((t) => getStudioCategoryId(t) === directoryFilter);
  }, [activeStudioCat, activeLegacyCat, directoryFilter]);

  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: HOME_FAQS.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: {
        '@type': 'Answer',
        text: item.a,
      },
    })),
  };

  // Dedicated Category / All Tools Directory View
  if (!isLandingHome) {
    const title = activeStudioCat
      ? `${activeStudioCat.name} – SonuPix`
      : activeLegacyCat
        ? `${activeLegacyCat.name} Tools – SonuPix`
        : 'All Tools – SonuPix';
    const description = activeStudioCat
      ? activeStudioCat.description
      : activeLegacyCat
        ? `Browse all ${activeLegacyCat.name.toLowerCase()} utilities on SonuPix.`
        : `Explore all ${tools.length} photo, passport, PDF, conversion, design, and productivity tools on SonuPix.`;

    return (
      <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-10 space-y-5 sm:space-y-8">
        <SEO
          title={title}
          description={description}
          url={`https://www.sonupix.com/${categoryProp === 'all' ? 'all-tools' : categoryProp}`}
          type="website"
        />

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-5 pb-6 border-b border-border">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold text-accent-cyan uppercase tracking-wider mb-2">
              {activeStudioCat ? 'Studio Category' : activeLegacyCat ? 'Tool Category' : 'Complete Library'}
            </p>
            <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-text-primary leading-tight">
              {activeStudioCat
                ? activeStudioCat.name
                : activeLegacyCat
                  ? `${activeLegacyCat.name} Tools`
                  : 'All SonuPix Tools'}
            </h1>
            <p className="text-sm sm:text-base text-text-secondary mt-2 leading-relaxed">
              {description}{' '}
              <span className="font-mono text-xs text-text-muted tabular-nums">
                ({filteredDirectoryTools.length} tools)
              </span>
            </p>
          </div>
          <div className="w-full md:w-80 shrink-0">
            <SonuPixSearch size="sm" placeholder="Filter or jump to a tool..." />
          </div>
        </div>

        {/* Interactive Studio Category Filter Strip when browsing All Tools */}
        {categoryProp === 'all' && (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setDirectoryFilter('all')}
              className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                directoryFilter === 'all'
                  ? 'bg-accent text-white'
                  : 'bg-surface border border-border text-text-secondary hover:text-text-primary hover:border-border-hover'
              }`}
            >
              All ({tools.length})
            </button>
            {SONUPIX_CATEGORIES.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setDirectoryFilter(cat.id)}
                className={`px-3.5 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  directoryFilter === cat.id
                    ? 'bg-accent text-white'
                    : 'bg-surface border border-border text-text-secondary hover:text-text-primary hover:border-border-hover'
                }`}
              >
                {cat.shortName} ({categoryCounts[cat.id]})
              </button>
            ))}
          </div>
        )}

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
          {filteredDirectoryTools.map((tool) => (
            <SonuPixToolCard key={tool.id} tool={tool} />
          ))}
        </div>
      </div>
    );
  }

  // Full Redesigned SonuPix.com Homepage
  return (
    <div className="w-full">
      <SEO
        title="SonuPix – Create, Edit & Transform Your Photos Online"
        description="Online photo editing, background removal, passport photo printing, PDF document workflows, and creative design tools — fast, private, and browser-based."
        url="https://www.sonupix.com/"
        type="website"
        schema={faqSchema}
      />

      {/* HERO SECTION */}
      <section className="relative z-20 border-b border-border">
        <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
          <div className="absolute -top-32 left-1/4 w-[520px] h-[520px] rounded-full bg-accent/15 blur-[120px]" />
          <div className="absolute -bottom-28 right-1/6 w-[440px] h-[440px] rounded-full bg-accent-cyan/12 blur-[120px]" />
        </div>

        <div className="relative max-w-[1440px] mx-auto px-2.5 sm:px-6 lg:px-8 py-4 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-10 lg:gap-12 items-center">
            <div className="lg:col-span-6 space-y-3 sm:space-y-6">
              <div className="space-y-2 sm:space-y-4">
                <h1 className="text-[24px] sm:text-5xl lg:text-[54px] font-extrabold tracking-tight text-text-primary leading-[1.12] text-balance font-heading">
                  Create, Edit &amp; Transform Your Photos{' '}
                  <span className="bg-gradient-to-r from-accent via-violet-400 to-accent-cyan bg-clip-text text-transparent">
                    Online
                  </span>
                </h1>
                <p className="text-sm sm:text-lg text-text-secondary leading-relaxed max-w-xl">
                  SonuPix brings together photo editing, background removal, passport &amp; ID printing, PDF document workflows, and creative design tools inside one fast, private browser studio.
                </p>
              </div>

              <div className="relative z-30 max-w-xl">
                <SonuPixSearch size="lg" />
              </div>

              <div className="flex flex-wrap items-center gap-2 sm:gap-3 pt-0.5 sm:pt-1">
                <Link to="/all-tools">
                  <SonuPixButton variant="primary" size="md" className="sm:h-11.5 sm:px-6 sm:text-base" rightIcon={<ArrowRight className="w-4 h-4" />}>
                    Explore Tools
                  </SonuPixButton>
                </Link>
                <Link to="/background-changer">
                  <SonuPixButton variant="secondary" size="md" className="sm:h-11.5 sm:px-6 sm:text-base">
                    Open Background Studio
                  </SonuPixButton>
                </Link>
              </div>

              <p className="text-[11px] sm:text-sm text-text-muted tabular-nums">
                {tools.length} browser tools · Private local processing · Desktop &amp; mobile ready
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="relative rounded-2xl overflow-hidden border border-border bg-surface shadow-2xl shadow-black/45">
                <img
                  src={heroStudioImg}
                  alt="SonuPix multi-tool photo editing desk featuring passport photo grid, ID cards, camera, and color swatches"
                  width={1280}
                  height={720}
                  fetchPriority="high"
                  decoding="async"
                  referrerPolicy="no-referrer"
                  className="w-full h-auto aspect-[16/9] object-cover block"
                />
                <div
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-20 bg-gradient-to-t from-[#111827]/70 to-transparent"
                  aria-hidden="true"
                />
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* CATEGORIES SECTION */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary font-heading">
              Explore by Category
            </h2>
            <p className="text-sm sm:text-base text-text-secondary mt-1.5">
              Every tool organized into seven dedicated creative and document workspaces.
            </p>
          </div>
          <Link
            to="/all-tools"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-cyan hover:underline whitespace-nowrap shrink-0"
          >
            View all {tools.length} tools
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        {/* 3 Visual Showcase Categories */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 sm:gap-5 mb-2.5 sm:mb-5">
          {(['background-editing', 'passport-id', 'creative-design'] as SonuPixCategoryId[]).map(
            (catId) => {
              const cat = getStudioCategoryMeta(catId);
              const Icon = STUDIO_CATEGORY_ICONS[catId];
              const showcase = SHOWCASE_IMAGES[catId];
              return (
                <SonuPixCategoryCard
                  key={cat.id}
                  category={cat}
                  count={categoryCounts[cat.id]}
                  icon={<Icon className="w-4 h-4" />}
                  imageSrc={showcase?.src}
                  imageAlt={showcase?.alt}
                />
              );
            }
          )}
        </div>

        {/* Remaining 4 Editorial Categories */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
          {(['photo-editing', 'pdf-documents', 'image-conversion', 'productivity-tools'] as SonuPixCategoryId[]).map(
            (catId) => {
              const cat = getStudioCategoryMeta(catId);
              const Icon = STUDIO_CATEGORY_ICONS[catId];
              return (
                <SonuPixCategoryCard
                  key={cat.id}
                  category={cat}
                  count={categoryCounts[cat.id]}
                  icon={<Icon className="w-5 h-5" />}
                />
              );
            }
          )}
        </div>
      </section>

      {/* FEATURED TOOLS */}
      <section className="border-y border-border bg-surface/35">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary font-heading">
                Featured Studio Tools
              </h2>
              <p className="text-sm sm:text-base text-text-secondary mt-1.5">
                Flagship editors built for high-resolution exports, clean print layouts, and fast daily workflows.
              </p>
            </div>
            <Link
              to="/photo-tools"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-cyan hover:underline whitespace-nowrap shrink-0"
            >
              Browse photo tools
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {featuredTools.map((tool) => (
              <SonuPixToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      {/* POPULAR TOOLS */}
      <section className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-16">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-8">
          <div>
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary font-heading">
              Popular Tools
            </h2>
            <p className="text-sm sm:text-base text-text-secondary mt-1.5">
              Most-used image, passport, PDF, and QR utilities opened every day.
            </p>
          </div>
          <Link
            to="/pdf-documents"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-cyan hover:underline whitespace-nowrap shrink-0"
          >
            Browse PDF tools
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-2.5 sm:gap-4">
          {popularTools.map((tool) => (
            <SonuPixToolCard key={tool.id} tool={tool} compact />
          ))}
        </div>
      </section>

      {/* RECENTLY ADDED TOOLS */}
      <section className="border-t border-border bg-surface/25">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 sm:gap-4 mb-5 sm:mb-8">
            <div>
              <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary font-heading">
                Recently Added Tools
              </h2>
              <p className="text-sm sm:text-base text-text-secondary mt-1.5">
                New studio additions for document fitting, letterheads, stamps, calendars, and print cards.
              </p>
            </div>
            <Link
              to="/creative-studio"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-accent-cyan hover:underline whitespace-nowrap shrink-0"
            >
              Open Creative Studio
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {recentTools.map((tool) => (
              <SonuPixToolCard key={tool.id} tool={tool} />
            ))}
          </div>
        </div>
      </section>

      {/* WHY CHOOSE SONUPIX */}
      <section className="border-t border-border">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-16">
          <div className="max-w-2xl mb-6 sm:mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary font-heading">
              Why Choose SonuPix
            </h2>
            <p className="text-sm sm:text-base text-text-secondary mt-1.5">
              Engineered as a calm, dependable creative suite that respects your privacy and keeps every workflow fast.
            </p>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-5">
            {WHY_ITEMS.map(({ icon: Icon, title, description }) => (
              <div
                key={title}
                className="bg-surface border border-border rounded-xl sm:rounded-2xl p-3 sm:p-6 space-y-2 sm:space-y-3"
              >
                <div className="w-10 h-10 rounded-xl bg-accent/15 text-accent-cyan flex items-center justify-center">
                  <Icon className="w-5 h-5" />
                </div>
                <h3 className="text-base font-bold text-text-primary tracking-tight">
                  {title}
                </h3>
                <p className="text-sm text-text-secondary leading-relaxed">{description}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* FAQ ACCORDION */}
      <section className="border-t border-border bg-surface/25">
        <div className="max-w-4xl mx-auto px-3 sm:px-6 lg:px-8 py-8 sm:py-16">
          <div className="text-center mb-6 sm:mb-10">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-text-primary font-heading">
              Frequently Asked Questions
            </h2>
            <p className="text-sm sm:text-base text-text-secondary mt-2">
              Quick answers about privacy, print quality, and using SonuPix on any device.
            </p>
          </div>

          <div className="space-y-3">
            {HOME_FAQS.map((item, idx) => {
              const isOpen = openFaqIndex === idx;
              return (
                <div
                  key={item.q}
                  className="bg-surface border border-border rounded-2xl overflow-hidden"
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqIndex(isOpen ? null : idx)}
                    className="w-full px-5 py-4 flex items-center justify-between gap-4 text-left cursor-pointer hover:bg-surface-elevated/60 transition-colors"
                  >
                    <span className="text-sm sm:text-[15px] font-bold text-text-primary leading-snug">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-text-muted shrink-0 transition-transform duration-150 ${
                        isOpen ? 'rotate-180 text-accent-cyan' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-5 pb-5 pt-0.5 text-sm text-text-secondary leading-relaxed border-t border-border/60">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      </section>
    </div>
  );
}
