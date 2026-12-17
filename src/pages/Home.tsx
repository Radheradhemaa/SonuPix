import { useState, useEffect } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { categories, tools } from '../data/tools';
import { getRankedTools } from '../utils/toolRanking';
import { Zap, CheckCircle2, ArrowUpRight, Search, X, History, Trash2 } from 'lucide-react';
import SEO from '../components/SEO';
import AdSlot from '../components/AdSlot';
import {
  clearRecentTools,
  getRecentTools,
  subscribeRecentTools,
  type RecentToolItem,
} from '../utils/recentTools';

export default function Home({ categoryProp }: { categoryProp?: string }) {
  const [searchParams] = useSearchParams();
  const categoryParam = categoryProp || searchParams.get('c') || 'all';
  const urlSearchParam = searchParams.get('search') || '';
  const [activeCategory, setActiveCategory] = useState(categoryParam);
  const [toolSearch, setToolSearch] = useState(urlSearchParam);
  const [showMobileRecent, setShowMobileRecent] = useState(false);
  const [recentTools, setRecentTools] = useState<RecentToolItem[]>(() => getRecentTools());

  useEffect(() => {
    setActiveCategory(categoryParam);
    setToolSearch(urlSearchParam);
  }, [categoryParam, urlSearchParam]);

  useEffect(() => {
    return subscribeRecentTools(() => {
      setRecentTools(getRecentTools());
    });
  }, []);

  const rankedTools = getRankedTools(activeCategory);
  const trimmedSearch = toolSearch.trim().toLowerCase();
  const displayedTools = trimmedSearch
    ? getRankedTools('all').filter(
        (t) =>
          t.n.toLowerCase().includes(trimmedSearch) ||
          t.d.toLowerCase().includes(trimmedSearch) ||
          t.c.toLowerCase().includes(trimmedSearch)
      )
    : rankedTools;
  const activeCategoryName = categories.find(c => c.id === activeCategory)?.name || 'All';

  const isCategoryRoute = Boolean(categoryProp);
  const canonicalUrl = isCategoryRoute
    ? `https://www.sonupix.com/${categoryProp}`
    : 'https://www.sonupix.com/';

  const sampleNames = rankedTools.slice(0, 4).map(t => t.n).join(', ');
  const pageTitle = isCategoryRoute
    ? (categoryProp === 'all'
        ? `All ${tools.length}+ Free Online Tools Directory – SonuPix`
        : `Free Online ${activeCategoryName} Tools (${rankedTools.length}+) | SonuPix`)
    : `SonuPix Multi Tool Hub – Free Image, PDF & Web Tools`;

  const pageDescription = isCategoryRoute
    ? (categoryProp === 'all'
        ? `Browse all ${tools.length}+ free online tools on SonuPix Multi Tool Hub including ${sampleNames}. Fast, private, zero signup.`
        : `Use ${rankedTools.length} free online ${activeCategoryName.toLowerCase()} tools on SonuPix: ${sampleNames}, and more. 100% browser-based.`)
    : `Use ${tools.length}+ free online Image, PDF, SEO, Developer, Text & Calculator tools on SonuPix Multi Tool Hub. Fast, private, zero signup.`;

  const pageSchema = isCategoryRoute
    ? [
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "@id": canonicalUrl,
          "url": canonicalUrl,
          "name": pageTitle,
          "description": pageDescription,
          "isPartOf": { "@id": "https://www.sonupix.com/#website" },
          "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": rankedTools.length,
            "itemListElement": rankedTools.slice(0, 20).map((t, idx) => ({
              "@type": "ListItem",
              "position": idx + 1,
              "name": t.n,
              "url": `https://www.sonupix.com/${t.id}`
            }))
          }
        }
      ]
    : [
        {
          "@context": "https://schema.org",
          "@type": "WebSite",
          "@id": "https://www.sonupix.com/#website",
          "url": "https://www.sonupix.com/",
          "name": "SonuPix Multi Tool Hub",
          "alternateName": ["SonuPix", "SonuPix Tools", "SonuPix Image and PDF Tools", "www.sonupix.com", "sonupix"],
          "potentialAction": {
            "@type": "SearchAction",
            "target": "https://www.sonupix.com/?search={search_term_string}",
            "query-input": "required name=search_term_string"
          }
        },
        {
          "@context": "https://schema.org",
          "@type": "WebApplication",
          "@id": "https://www.sonupix.com/#webapp",
          "name": "SonuPix Multi Tool Hub",
          "url": "https://www.sonupix.com/",
          "applicationCategory": "UtilitiesApplication",
          "applicationSubCategory": "Image Tools, PDF Tools, SEO Tools, Developer Utilities, Online Calculators",
          "operatingSystem": "All",
          "description": pageDescription,
          "offers": {
            "@type": "Offer",
            "price": "0",
            "priceCurrency": "USD"
          },
          "featureList": [
            "Image Tools: AI Background Remover, Passport Photo Maker, Image Compressor, OCR & Watermark Remover",
            "PDF Tools: Edit PDF, Merge PDF, Split PDF, Compress PDF, PDF to Word, Word to PDF & Sign PDF",
            "SEO & Text Tools: Keyword Research, Meta Tag Generator, ATS Resume Maker & AI Text Humanizer",
            "Developer & Calculator Tools: JSON to Excel, JWT Decoder, SQL Formatter, QR Code, EMI, FD & GST Calculators"
          ]
        },
        {
          "@context": "https://schema.org",
          "@type": "CollectionPage",
          "@id": "https://www.sonupix.com/#collection",
          "url": "https://www.sonupix.com/",
          "name": "SonuPix Multi Tool Hub – Image, PDF & Web Tools Directory",
          "description": pageDescription,
          "isPartOf": { "@id": "https://www.sonupix.com/#website" },
          "mainEntity": {
            "@type": "ItemList",
            "numberOfItems": categories.filter(c => c.id !== 'all').length,
            "itemListElement": categories
              .filter(c => c.id !== 'all')
              .map((cat, idx) => ({
                "@type": "ListItem",
                "position": idx + 1,
                "name": `${cat.name} Tools`,
                "url": `https://www.sonupix.com/${cat.id}`
              }))
          }
        },
        {
          "@context": "https://schema.org",
          "@type": "FAQPage",
          "mainEntity": [
            {
              "@type": "Question",
              "name": "What is SonuPix Multi Tool Hub?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": `SonuPix Multi Tool Hub is a free all-in-one online platform offering ${tools.length}+ browser-based tools across 8 categories: Image Tools, PDF Tools, SEO Tools, Text & Resume Tools, Developer Utilities, Generators, Social Media Tools, and Financial Calculators with zero signup.`
              }
            },
            {
              "@type": "Question",
              "name": "Which Image and PDF tools are included on SonuPix Multi Tool Hub?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Image tools include AI Background Remover, Passport Photo Maker, Image Compressor, Image Resizer, OCR Image to Text, and Watermark Remover. PDF tools include Edit PDF, Merge PDF, Split PDF, Compress PDF, PDF to Word, Word to PDF, PDF Signature Studio, and PDF Redaction."
              }
            },
            {
              "@type": "Question",
              "name": "Is SonuPix Multi Tool Hub 100% free to use?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Yes, SonuPix Multi Tool Hub is 100% free forever with no hidden subscriptions, no watermarks, and no signup required."
              }
            },
            {
              "@type": "Question",
              "name": "Is my data private and secure on SonuPix?",
              "acceptedAnswer": {
                "@type": "Answer",
                "text": "Yes, SonuPix executes processing client-side in your browser via WebAssembly and HTML5 Canvas. Your images, PDFs, and documents never leave your device."
              }
            }
          ]
        }
      ];

  return (
    <div className="max-w-[1380px] mx-auto px-2.5 sm:px-6 lg:px-8 pt-1.5 sm:pt-3 pb-6 sm:pb-12">
      <SEO 
        title={pageTitle}
        description={pageDescription}
        keywords={
          isCategoryRoute
            ? `SonuPix Multi Tool Hub, ${activeCategoryName.toLowerCase()} tools, ${sampleNames}, free online tools`
            : 'SonuPix Multi Tool Hub, image tools, pdf tools, background remover, passport photo maker, pdf editor, merge pdf, compress pdf, image compressor, resume maker, developer tools, gst calculator'
        }
        url={canonicalUrl}
        schema={pageSchema}
      />

      {/* Compact Hero Header */}
      <section className="text-center pt-1 pb-2.5 sm:pt-2 sm:pb-4 relative overflow-hidden mb-3 sm:mb-6">
        <div className="absolute inset-0 bg-[radial-gradient(circle_at_top,var(--color-accent)_0%,transparent_40%)] opacity-5 pointer-events-none"></div>
        
        <h1 className="text-lg sm:text-2xl md:text-3xl lg:text-4xl font-extrabold tracking-tight text-text-primary mt-0 mb-1 sm:mb-2 w-full mx-auto leading-snug sm:leading-tight [text-wrap:balance]">
          {isCategoryRoute || activeCategory !== 'all' ? (
            activeCategory === 'all'
              ? <><span className="text-accent">All {tools.length}+</span> Free Online Tools Directory</>
              : <>Free Online <span className="text-accent">{activeCategoryName}</span> Tools</>
          ) : (
            <><span className="text-accent">SonuPix</span> Multi Tool Hub</>
          )}
        </h1>
        <p className="text-xs sm:text-sm md:text-base text-text-secondary max-w-3xl mx-auto mb-2 sm:mb-4 leading-relaxed">
          {isCategoryRoute || activeCategory !== 'all'
            ? pageDescription
            : <>Your all-in-one browser suite with <strong>{tools.length}+ free Image, PDF, SEO, Text, Developer &amp; Calculator tools</strong> — 100% private with zero signup.</>
          }
        </p>

        <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 sm:gap-6 text-[11px] sm:text-xs font-medium text-text-muted">
          <div className="flex items-center gap-1 sm:gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-success" /> {tools.length}+ Free Tools</div>
          <div className="flex items-center gap-1 sm:gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-success" /> Image &amp; PDF Suite</div>
          <div className="flex items-center gap-1 sm:gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-success" /> Zero Signup</div>
          <div className="flex items-center gap-1 sm:gap-1.5"><CheckCircle2 className="w-3.5 h-3.5 text-success" /> 100% Private</div>
        </div>

        {/* Mobile Homepage Tool Search + Recently Used Button */}
        <div className="mt-3 md:hidden max-w-md mx-auto">
          <div className="flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 text-text-muted w-4 h-4 pointer-events-none" />
              <input
                type="text"
                inputMode="search"
                value={toolSearch}
                onChange={(e) => setToolSearch(e.target.value)}
                placeholder="Search 100+ tools..."
                aria-label="Search tools"
                className="w-full min-h-[44px] bg-surface border border-border rounded-xl py-2.5 pl-10 pr-10 text-base text-text-primary placeholder:text-text-muted shadow-xs focus:outline-none focus:ring-2 focus:ring-accent/40 focus:border-accent transition-all"
              />
              {toolSearch && (
                <button
                  type="button"
                  onClick={() => setToolSearch('')}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 rounded-full text-text-muted hover:text-text-primary hover:bg-bg-secondary transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowMobileRecent(prev => !prev)}
              aria-expanded={showMobileRecent}
              aria-label="Recently used tools"
              className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 shadow-xs transition-colors ${
                showMobileRecent
                  ? 'bg-accent text-white border-accent'
                  : 'bg-surface border-border text-text-primary hover:border-accent/50'
              }`}
            >
              <History className={`w-4 h-4 ${showMobileRecent ? 'text-white' : 'text-accent'}`} />
              <span>Recent</span>
              {recentTools.length > 0 && (
                <span
                  className={`px-1.5 py-0.5 rounded-full text-[10px] font-bold leading-none ${
                    showMobileRecent ? 'bg-white/20 text-white' : 'bg-accent/15 text-accent'
                  }`}
                >
                  {recentTools.length}
                </span>
              )}
            </button>
          </div>

          {showMobileRecent && (
            <div className="mt-2 bg-surface border border-border rounded-xl shadow-md text-left overflow-hidden">
              <div className="flex items-center justify-between px-3 py-2 border-b border-border bg-bg-secondary/40">
                <span className="text-xs font-bold text-text-primary flex items-center gap-1.5">
                  <History className="w-3.5 h-3.5 text-accent" /> Recently Used Tools
                </span>
                {recentTools.length > 0 && (
                  <button
                    type="button"
                    onClick={clearRecentTools}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-text-muted hover:text-red-500"
                  >
                    <Trash2 className="w-3 h-3" /> Clear
                  </button>
                )}
              </div>
              <div className="max-h-56 overflow-y-auto divide-y divide-border/70">
                {recentTools.length > 0 ? (
                  recentTools.map(rt => (
                    <Link
                      key={rt.id}
                      to={`/${rt.id}`}
                      onClick={() => setShowMobileRecent(false)}
                      className="flex items-center gap-2.5 p-2.5 hover:bg-bg-secondary/60"
                    >
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0"
                        style={{ backgroundColor: rt.b }}
                      >
                        {rt.i}
                      </div>
                      <span className="flex-1 text-xs font-semibold text-text-primary truncate">{rt.n}</span>
                      <ArrowUpRight className="w-3.5 h-3.5 text-text-muted shrink-0" />
                    </Link>
                  ))
                ) : (
                  <div className="p-3.5 text-center text-xs text-text-muted">
                    No recently used tools yet. Open any tool to see it here.
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      <AdSlot adSlot="home-top-section" />

      {/* Main Ranked Tools Grid */}
      <section id="tools-grid" className="min-w-0 scroll-mt-16 sm:scroll-mt-24">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between mb-2.5 sm:mb-4 gap-2 sm:gap-3">
          <div className="flex items-baseline gap-2 min-w-0">
            <h2 className="text-base sm:text-xl font-bold flex items-center gap-1.5 sm:gap-2 text-text-primary">
              <Zap className="w-4 h-4 sm:w-5 sm:h-5 text-accent shrink-0" />
              <span className="truncate">
                {trimmedSearch
                  ? `Results for "${toolSearch.trim()}"`
                  : activeCategory === 'all'
                    ? 'All Tools (Ranked)'
                    : `${activeCategoryName} Tools (Ranked)`}
              </span>
            </h2>
            <span className="text-xs font-mono tabular-nums text-text-muted shrink-0">
              {displayedTools.length} {displayedTools.length === 1 ? 'tool' : 'tools'}
            </span>
          </div>

          {/* Interactive Category Filter Controls */}
          <div className="flex gap-1 sm:gap-1.5 overflow-x-auto pb-1 sm:pb-0 w-full sm:w-auto no-scrollbar">
            {categories.map(cat => (
              <Link
                key={cat.id}
                to={cat.id === 'all' && !categoryProp ? '/' : `/${cat.id}`}
                className={`whitespace-nowrap shrink-0 px-2.5 py-1 sm:px-3 sm:py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  activeCategory === cat.id 
                    ? 'bg-accent text-white shadow-xs' 
                    : 'bg-surface border border-border text-text-secondary hover:text-text-primary hover:border-accent/40'
                }`}
              >
                {cat.name}
              </Link>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3.5 mb-6 sm:mb-10">
            {displayedTools.map((tool, idx) => {
              const catLabel = categories.find(c => c.id === tool.c)?.name || tool.c;
              const isTopRanked = idx < 3;
              return (
                <Link 
                  key={tool.id} 
                  to={`/${tool.id}`}
                  className="group bg-surface border border-border rounded-xl p-2.5 sm:p-4 hover:-translate-y-0.5 hover:border-accent/50 hover:shadow-md transition-all flex flex-col justify-between relative overflow-hidden min-w-0"
                >
                  <div className="absolute top-0 left-0 w-full h-[2px] bg-accent scale-x-0 group-hover:scale-x-100 transition-transform origin-left"></div>
                  <div>
                    <div className="flex items-start justify-between gap-2 mb-1.5 sm:mb-2.5">
                      <div 
                        className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg flex items-center justify-center text-lg sm:text-xl shrink-0"
                        style={{ backgroundColor: tool.b }}
                      >
                        {tool.i}
                      </div>
                      <span
                        className={`font-mono tabular-nums text-[11px] sm:text-xs font-bold ${
                          isTopRanked ? 'text-accent' : 'text-text-muted'
                        }`}
                      >
                        #{idx + 1}
                      </span>
                    </div>
                    <h3 className="font-bold text-xs sm:text-sm md:text-[15px] text-text-primary group-hover:text-accent transition-colors leading-snug mb-1 line-clamp-1">
                      {tool.n}
                    </h3>
                    <p className="text-text-secondary text-[11px] sm:text-xs line-clamp-2 leading-snug">
                      {tool.d}
                    </p>
                  </div>
                  <div className="mt-2 pt-1.5 border-t border-border/60 flex items-center justify-between text-[10px] sm:text-[11px] text-text-muted">
                    <span>{catLabel}</span>
                    <span className="font-semibold text-accent opacity-80 group-hover:opacity-100 flex items-center gap-0.5">
                      Open <ArrowUpRight className="w-3 h-3" />
                    </span>
                  </div>
                </Link>
              );
            })}
          </div>
          
          {displayedTools.length === 0 && (
            <div className="text-center py-10 px-4 text-text-muted text-sm bg-surface border border-border rounded-xl mb-6">
              <p className="mb-3">
                {trimmedSearch
                  ? `No tools found matching "${toolSearch.trim()}".`
                  : 'No tools found for this category.'}
              </p>
              {trimmedSearch && (
                <button
                  type="button"
                  onClick={() => setToolSearch('')}
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-accent text-white hover:opacity-90 transition-opacity"
                >
                  Clear Search
                </button>
              )}
            </div>
          )}
      </section>

      <AdSlot adSlot="home-middle-section" />

      {/* SEO Content Block for Homepage */}
      <section className="bg-surface border border-border rounded-xl sm:rounded-[14px] p-3.5 sm:p-8 md:p-12 mt-6 sm:mt-16 max-w-5xl mx-auto prose prose-sm sm:prose-lg dark:prose-invert">
        <h2 className="text-lg sm:text-3xl font-extrabold mb-3 sm:mb-6 text-center">SonuPix Multi Tool Hub – All-in-One Image, PDF &amp; Web Tools</h2>
        <p className="text-xs sm:text-base"><strong>SonuPix Multi Tool Hub</strong> brings together over <strong>{tools.length}+ free online utilities</strong> across <strong>Image editing</strong>, <strong>PDF conversion &amp; editing</strong>, <strong>SEO optimization</strong>, <strong>Text &amp; ATS Resume building</strong>, <strong>Developer tools</strong>, <strong>QR/Barcode generators</strong>, <strong>Social Media helpers</strong>, and <strong>Financial &amp; Tax calculators</strong>. Unlike traditional cloud sites that upload your private files to remote servers, tools on SonuPix run directly inside your browser using HTML5 Canvas and WebAssembly.</p>
        <p className="text-xs sm:text-base">From <Link to="/background-remover">AI Background Remover</Link>, <Link to="/passport-photo-maker">Passport Photo Maker</Link>, <Link to="/image-compressor">Image Compressor</Link>, and <Link to="/image-to-text">OCR Image to Text</Link> to <Link to="/pdf-editor">Edit PDF</Link>, <Link to="/merge-pdf">Merge PDF</Link>, <Link to="/compress-pdf">Compress PDF</Link>, and <Link to="/pdf-to-word">PDF to Word</Link>, <strong>www.sonupix.com</strong> gives you instant, watermark-free results with zero signup.</p>

        {/* Semantic Category Hub Directory for Users & Search Engines */}
        <div className="not-prose mt-5 sm:mt-8 grid grid-cols-2 sm:grid-cols-4 gap-2.5 sm:gap-3.5 text-left">
          {categories.filter(c => c.id !== 'all').map(cat => {
            const catCount = tools.filter(t => t.c === cat.id).length;
            return (
              <Link
                key={cat.id}
                to={`/${cat.id}`}
                className="bg-background/70 border border-border hover:border-accent/60 rounded-xl p-3 transition-colors group"
              >
                <div className="font-bold text-xs sm:text-sm text-text-primary group-hover:text-accent transition-colors">
                  {cat.name} Tools
                </div>
                <div className="text-[11px] sm:text-xs text-text-muted mt-0.5">
                  {catCount} free utilities
                </div>
              </Link>
            );
          })}
        </div>

        <div className="not-prose mt-5 sm:mt-10 grid grid-cols-1 md:grid-cols-2 gap-3 sm:gap-6 text-left">
          <div className="bg-background/60 border border-border p-3 sm:p-5 rounded-xl">
            <h3 className="font-bold text-sm sm:text-base text-text-primary mb-1 sm:mb-2 flex items-center gap-2">
              <span className="text-accent text-base sm:text-lg">🔒</span> 100% Client-Side Privacy
            </h3>
            <p className="text-text-muted text-xs sm:text-sm leading-relaxed">
              Your photos, confidential PDF contracts, resumes, and personal documents stay inside your browser memory on your computer or smartphone.
            </p>
          </div>
          <div className="bg-background/60 border border-border p-3 sm:p-5 rounded-xl">
            <h3 className="font-bold text-sm sm:text-base text-text-primary mb-1 sm:mb-2 flex items-center gap-2">
              <span className="text-accent text-base sm:text-lg">⚡</span> Blazing Fast Multi-Tool Suite
            </h3>
            <p className="text-text-muted text-xs sm:text-sm leading-relaxed">
              Zero server queue delays across Image, PDF, Developer, SEO, and Calculator tools. Process multi-megabyte files in seconds.
            </p>
          </div>
          <div className="bg-background/60 border border-border p-3 sm:p-5 rounded-xl">
            <h3 className="font-bold text-sm sm:text-base text-text-primary mb-1 sm:mb-2 flex items-center gap-2">
              <span className="text-accent text-base sm:text-lg">🆓</span> 100% Free With Zero Signup
            </h3>
            <p className="text-text-muted text-xs sm:text-sm leading-relaxed">
              Every tool on SonuPix Multi Tool Hub is permanently free with no daily caps, no hidden watermarks, and no registration required.
            </p>
          </div>
          <div className="bg-background/60 border border-border p-3 sm:p-5 rounded-xl">
            <h3 className="font-bold text-sm sm:text-base text-text-primary mb-1 sm:mb-2 flex items-center gap-2">
              <span className="text-accent text-base sm:text-lg">📱</span> Cross-Device &amp; Mobile PWA
            </h3>
            <p className="text-text-muted text-xs sm:text-sm leading-relaxed">
              Works smoothly across Chrome, Safari, Firefox, and Edge on Android, iOS, Windows, and Mac. Installable as a Progressive Web App.
            </p>
          </div>
        </div>

        {/* Frequently Asked Questions */}
        <div className="not-prose mt-6 sm:mt-12 border-t border-border pt-5 sm:pt-8 text-left">
          <h3 className="text-lg sm:text-2xl font-bold text-text-primary mb-3 sm:mb-6 text-center">Frequently Asked Questions (FAQ)</h3>
          <div className="space-y-2.5 sm:space-y-4">
            <div className="bg-background/80 border border-border rounded-xl p-3 sm:p-5">
              <h4 className="font-semibold text-text-primary text-sm sm:text-base mb-1">What is SonuPix Multi Tool Hub?</h4>
              <p className="text-text-muted text-xs sm:text-sm">SonuPix Multi Tool Hub is an all-in-one free online platform featuring {tools.length}+ browser-based utilities across 8 categories: Image Tools, PDF Tools, SEO Tools, Text &amp; Resume Tools, Developer Tools, Generators, Social Media Helpers, and Calculators with zero signup.</p>
            </div>
            <div className="bg-background/80 border border-border rounded-xl p-3 sm:p-5">
              <h4 className="font-semibold text-text-primary text-sm sm:text-base mb-1">Which Image and PDF tools are included on SonuPix?</h4>
              <p className="text-text-muted text-xs sm:text-sm">You get 21+ Image tools (AI Background Remover, Passport Photo Maker, Image Compressor, Resizer, Cropper, OCR Image to Text, Watermark Remover) and 33+ PDF tools (Edit PDF, Merge PDF, Split PDF, Compress PDF, PDF to Word, Word to PDF, Sign PDF, Redact PDF, Booklet Maker).</p>
            </div>
            <div className="bg-background/80 border border-border rounded-xl p-3 sm:p-5">
              <h4 className="font-semibold text-text-primary text-sm sm:text-base mb-1">Is SonuPix Multi Tool Hub 100% free forever?</h4>
              <p className="text-text-muted text-xs sm:text-sm">Yes, all {tools.length}+ utilities on SonuPix are 100% free with no hidden charges, no watermarks on output files, and no subscription fees.</p>
            </div>
            <div className="bg-background/80 border border-border rounded-xl p-3 sm:p-5">
              <h4 className="font-semibold text-text-primary text-sm sm:text-base mb-1">Is my data safe when using SonuPix?</h4>
              <p className="text-text-muted text-xs sm:text-sm">Absolutely. Your images, PDFs, and documents are processed directly inside your device&apos;s browser memory with zero third-party uploads.</p>
            </div>
          </div>
        </div>
      </section>
      
      <AdSlot adSlot="home-bottom-section" className="mt-6 sm:mt-12" />
    </div>
  );
}
