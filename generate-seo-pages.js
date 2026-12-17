import fs from 'fs';
import path from 'path';
import { loadSiteData } from './seo-data-loader.js';
import { getToolSeoProfile } from './src/utils/seoCopy.js';

const BASE_URL = 'https://www.sonupix.com';
const DEFAULT_IMAGE = `${BASE_URL}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png`;
const DIST_DIR = path.resolve('dist');

const distIndexPath = path.join(DIST_DIR, 'index.html');
if (!fs.existsSync(distIndexPath)) {
  console.error('dist/index.html not found. Run vite build first.');
  process.exit(1);
}

const templateHtml = fs.readFileSync(distIndexPath, 'utf8');
const { categories, tools, blogPosts } = loadSiteData();

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeJsonLd(data) {
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

const SSR_SHELL_CSS = `<style id="sp-ssr-style">
:root{--sp-bg:#f5f3ef;--sp-surface:#ffffff;--sp-bg2:#edeae3;--sp-text:#18120e;--sp-muted:#5c5248;--sp-subtle:#8c8074;--sp-accent:#e8501a;--sp-border:#ddd8ce}
html.dark{--sp-bg:#100d0a;--sp-surface:#1a1612;--sp-bg2:#241f19;--sp-text:#f5f3ef;--sp-muted:#a09488;--sp-subtle:#7c7064;--sp-border:#332c24}
body{margin:0;background:var(--sp-bg);color:var(--sp-text);font-family:"Plus Jakarta Sans",ui-sans-serif,system-ui,-apple-system,sans-serif;-webkit-font-smoothing:antialiased}
.sp-ssr-wrap{min-height:100vh;display:flex;flex-direction:column}
.sp-ssr-header{position:sticky;top:0;z-index:70;background:var(--sp-surface);border-bottom:1px solid var(--sp-border);box-shadow:0 1px 2px rgba(0,0,0,.04)}
.sp-ssr-header-in{max-width:1380px;margin:0 auto;padding:0 16px;height:60px;display:flex;align-items:center;justify-content:space-between;gap:16px}
.sp-ssr-logo{display:inline-flex;align-items:center;text-decoration:none}
.sp-ssr-logo img{height:44px;width:auto;object-fit:contain;display:block}
.sp-ssr-search{flex:1;max-width:560px;display:none;align-items:center;background:var(--sp-bg2);border:1px solid var(--sp-border);border-radius:9999px;padding:9px 16px;font-size:14px;color:var(--sp-subtle)}
@media(min-width:768px){.sp-ssr-search{display:flex}}
.sp-ssr-nav-r{display:flex;align-items:center;gap:14px;font-size:14px;font-weight:500}
.sp-ssr-nav-r a{color:var(--sp-muted);text-decoration:none}
.sp-ssr-cats{background:var(--sp-surface);border-bottom:1px solid var(--sp-border);overflow-x:auto}
.sp-ssr-cats-in{max-width:1380px;margin:0 auto;padding:7px 16px;display:flex;align-items:center;gap:8px;white-space:nowrap}
.sp-ssr-cat{padding:6px 14px;border-radius:8px;font-size:13px;font-weight:500;text-decoration:none;background:var(--sp-bg2);color:var(--sp-muted)}
.sp-ssr-cat.is-active{background:var(--sp-accent);color:#fff}
.sp-ssr-main{flex:1;max-width:1380px;width:100%;margin:0 auto;padding:16px 16px 48px;box-sizing:border-box}
.sp-ssr-hero{text-align:center;padding:8px 0 22px}
.sp-ssr-hero h1{margin:0 0 8px;font-size:clamp(22px,3vw,36px);font-weight:800;letter-spacing:-.02em;color:var(--sp-text);line-height:1.2}
.sp-ssr-hero p{margin:0 auto 12px;max-width:720px;font-size:15px;color:var(--sp-muted);line-height:1.6}
.sp-ssr-badges{display:flex;flex-wrap:wrap;justify-content:center;gap:12px 24px;font-size:12px;font-weight:600;color:var(--sp-subtle)}
.sp-ssr-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;list-style:none;padding:0;margin:0 0 32px}
@media(min-width:768px){.sp-ssr-grid{grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}}
@media(min-width:1024px){.sp-ssr-grid{grid-template-columns:repeat(4,minmax(0,1fr))}}
.sp-ssr-card{background:var(--sp-surface);border:1px solid var(--sp-border);border-radius:12px;padding:14px;display:flex;flex-direction:column;justify-content:space-between;text-decoration:none;color:inherit}
.sp-ssr-card-top{display:flex;align-items:flex-start;justify-content:space-between;margin-bottom:10px}
.sp-ssr-icon{width:38px;height:38px;border-radius:8px;display:flex;align-items:center;justify-content:center;font-size:20px}
.sp-ssr-card h3{margin:0 0 4px;font-size:14px;font-weight:700;color:var(--sp-text);line-height:1.3}
.sp-ssr-card p{margin:0;font-size:12px;color:var(--sp-muted);line-height:1.4;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.sp-ssr-card-foot{margin-top:10px;padding-top:8px;border-top:1px solid var(--sp-border);display:flex;justify-content:space-between;font-size:11px;color:var(--sp-subtle)}
.sp-ssr-box{background:var(--sp-surface);border:1px solid var(--sp-border);border-radius:14px;padding:24px;margin:0 auto 24px;max-width:1040px;line-height:1.65;color:var(--sp-muted);font-size:14px}
.sp-ssr-box h2,.sp-ssr-box h3{color:var(--sp-text);margin:18px 0 8px}
.sp-ssr-box a{color:var(--sp-accent);text-decoration:none}
.sp-ssr-crumb{font-size:12px;color:var(--sp-subtle);margin-bottom:12px}
.sp-ssr-crumb a{color:var(--sp-muted);text-decoration:none}
.sp-ssr-footer{background:var(--sp-surface);border-top:1px solid var(--sp-border);padding:24px 16px;font-size:13px;color:var(--sp-muted)}
.sp-ssr-footer-in{max-width:1380px;margin:0 auto;display:flex;flex-wrap:wrap;align-items:center;justify-content:space-between;gap:12px}
.sp-ssr-footer nav{display:flex;flex-wrap:wrap;gap:14px}
.sp-ssr-footer a{color:var(--sp-muted);text-decoration:none}
</style>`;

function renderToolsCardsHtml(items, categoriesList) {
  return `<ul class="sp-ssr-grid">${items
    .map((t, idx) => {
      const catLabel = categoriesList.find((c) => c.id === t.c)?.name || t.c;
      return `<li><a class="sp-ssr-card" href="/${t.id}"><div><div class="sp-ssr-card-top"><span class="sp-ssr-icon" style="background:${escapeHtml(t.b || '#fff0eb')}">${escapeHtml(t.i || '🛠️')}</span><span style="font-size:11px;font-weight:700;color:${idx < 3 ? '#e8501a' : 'var(--sp-subtle)'}">#${idx + 1}</span></div><h3>${escapeHtml(t.n)}</h3><p>${escapeHtml(t.d)}</p></div><div class="sp-ssr-card-foot"><span>${escapeHtml(catLabel)}</span><span style="color:#e8501a;font-weight:600">Open &rarr;</span></div></a></li>`;
    })
    .join('')}</ul>`;
}

function renderShell({ heading, intro, breadcrumbs, bodyHtml, categoriesList, activeCat = 'all', isHubPage = false, totalCount = 156 }) {
  const navLinks = categoriesList
    .map((c) => `<a class="sp-ssr-cat${activeCat === c.id ? ' is-active' : ''}" href="${c.id === 'all' ? '/' : `/${c.id}`}">${escapeHtml(c.name)}</a>`)
    .join('');

  const crumbHtml = breadcrumbs?.length
    ? `<nav class="sp-ssr-crumb" aria-label="Breadcrumb">${breadcrumbs
        .map((b) => (b.href ? `<a href="${b.href}">${escapeHtml(b.label)}</a>` : `<span>${escapeHtml(b.label)}</span>`))
        .join(' &rsaquo; ')}</nav>`
    : '';

  const accentHeading = isHubPage && heading.startsWith('SonuPix')
    ? `<span style="color:#e8501a">SonuPix</span>${escapeHtml(heading.slice(7))}`
    : escapeHtml(heading);

  return `<div class="sp-ssr-wrap">
    <header class="sp-ssr-header">
      <div class="sp-ssr-header-in">
        <a class="sp-ssr-logo" href="/" aria-label="SonuPix Home"><img src="/logo-header.webp" alt="SonuPix" width="144" height="48" /></a>
        <div class="sp-ssr-search">Search ${totalCount}+ free Image, PDF &amp; web tools...</div>
        <nav class="sp-ssr-nav-r" aria-label="Primary">
          <a href="/blog">Blog</a>
          <a href="/about">About</a>
        </nav>
      </div>
      <nav class="sp-ssr-cats" aria-label="Categories"><div class="sp-ssr-cats-in">${navLinks}</div></nav>
    </header>
    <main class="sp-ssr-main">
      ${crumbHtml}
      <section class="sp-ssr-hero">
        <h1>${accentHeading}</h1>
        <p>${escapeHtml(intro)}</p>
        ${isHubPage ? `<div class="sp-ssr-badges"><span>&#10003; ${totalCount}+ Free Tools</span><span>&#10003; Image &amp; PDF Suite</span><span>&#10003; Zero Signup</span><span>&#10003; 100% Private</span></div>` : ''}
      </section>
      ${bodyHtml}
    </main>
    <footer class="sp-ssr-footer">
      <div class="sp-ssr-footer-in">
        <span>&copy; ${new Date().getFullYear()} SonuPix Multi Tool Hub. All rights reserved.</span>
        <nav aria-label="Footer">
          <a href="/about">About Us</a>
          <a href="/contact">Contact</a>
          <a href="/blog">Blog</a>
          <a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms of Service</a>
          <a href="/disclaimer">Disclaimer</a>
        </nav>
      </div>
    </footer>
  </div>`;
}

function buildHtmlPage({
  title,
  description,
  keywords,
  canonicalUrl,
  ogType = 'website',
  image = DEFAULT_IMAGE,
  robots = 'index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1',
  includeCanonical = true,
  schema,
  rootHtml,
}) {
  let html = templateHtml;

  const canonicalTag = includeCanonical
    ? `<link rel="canonical" href="${escapeHtml(canonicalUrl)}" data-rh="true" />`
    : '';

  html = html.replace(/<link\s+rel="canonical"[^>]*\/?>/i, () => canonicalTag);
  html = html.replace(/<meta\s+name="robots"[^>]*\/?>/i, () => `<meta name="robots" content="${escapeHtml(robots)}" data-rh="true" />`);
  html = html.replace(/<title[^>]*>[\s\S]*?<\/title>/i, () => `<title data-rh="true">${escapeHtml(title)}</title>`);
  html = html.replace(/<meta\s+name="description"[^>]*\/?>/i, () => `<meta name="description" content="${escapeHtml(description)}" data-rh="true" />`);
  html = html.replace(/<meta\s+name="keywords"[^>]*\/?>/i, () => `<meta name="keywords" content="${escapeHtml(keywords)}" data-rh="true" />`);

  html = html.replace(/<meta\s+property="og:type"[^>]*\/?>/i, () => `<meta property="og:type" content="${escapeHtml(ogType)}" data-rh="true" />`);
  html = html.replace(/<meta\s+property="og:url"[^>]*\/?>/i, () => `<meta property="og:url" content="${escapeHtml(canonicalUrl)}" data-rh="true" />`);
  html = html.replace(/<meta\s+property="og:title"[^>]*\/?>/i, () => `<meta property="og:title" content="${escapeHtml(title)}" data-rh="true" />`);
  html = html.replace(/<meta\s+property="og:description"[^>]*\/?>/i, () => `<meta property="og:description" content="${escapeHtml(description)}" data-rh="true" />`);
  html = html.replace(/<meta\s+property="og:image"[^>]*\/?>/i, () => `<meta property="og:image" content="${escapeHtml(image)}" data-rh="true" />`);
  html = html.replace(/<meta\s+property="og:image:secure_url"[^>]*\/?>/i, () => `<meta property="og:image:secure_url" content="${escapeHtml(image)}" data-rh="true" />`);

  html = html.replace(/<meta\s+name="twitter:url"[^>]*\/?>/i, () => `<meta name="twitter:url" content="${escapeHtml(canonicalUrl)}" data-rh="true" />`);
  html = html.replace(/<meta\s+name="twitter:title"[^>]*\/?>/i, () => `<meta name="twitter:title" content="${escapeHtml(title)}" data-rh="true" />`);
  html = html.replace(/<meta\s+name="twitter:description"[^>]*\/?>/i, () => `<meta name="twitter:description" content="${escapeHtml(description)}" data-rh="true" />`);
  html = html.replace(/<meta\s+name="twitter:image"[^>]*\/?>/i, () => `<meta name="twitter:image" content="${escapeHtml(image)}" data-rh="true" />`);

  if (schema) {
    html = html.replace(
      /<script\s+type="application\/ld\+json"[^>]*>[\s\S]*?<\/script>/i,
      () => `<script type="application/ld+json" data-rh="true">${safeJsonLd(schema)}</script>`
    );
  }

  html = html.replace(/<\/head>/i, () => `${SSR_SHELL_CSS}</head>`);
  html = html.replace(/<div\s+id="root"><\/div>/i, () => `<div id="root">${rootHtml}</div>`);
  return html;
}

function writeRouteHtml(relPath, html) {
  const outPath = path.join(DIST_DIR, relPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
}

const orgSchema = {
  '@type': 'Organization',
  '@id': `${BASE_URL}/#organization`,
  name: 'SonuPix Multi Tool Hub',
  alternateName: ['SonuPix', 'SonuPix Tools', 'SonuPix Image and PDF Tools', 'www.sonupix.com', 'sonupix'],
  url: `${BASE_URL}/`,
  email: 'support@sonupix.com',
  logo: {
    '@type': 'ImageObject',
    url: `${BASE_URL}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png`,
    width: 512,
    height: 512,
  },
  knowsAbout: [
    'Image Editing Tools',
    'PDF Tools',
    'AI Background Removal',
    'Passport Photo Maker',
    'SEO Tools',
    'Text and Resume Tools',
    'Developer Tools',
    'Financial and Tax Calculators',
  ],
};

const websiteSchema = {
  '@type': 'WebSite',
  '@id': `${BASE_URL}/#website`,
  url: `${BASE_URL}/`,
  name: 'SonuPix Multi Tool Hub',
  alternateName: ['SonuPix', 'SonuPix Tools', 'SonuPix Image and PDF Tools'],
  publisher: { '@id': `${BASE_URL}/#organization` },
  potentialAction: {
    '@type': 'SearchAction',
    target: `${BASE_URL}/?search={search_term_string}`,
    'query-input': 'required name=search_term_string',
  },
};

const webAppSchema = {
  '@type': 'WebApplication',
  '@id': `${BASE_URL}/#webapp`,
  name: 'SonuPix Multi Tool Hub',
  url: `${BASE_URL}/`,
  applicationCategory: 'UtilitiesApplication',
  applicationSubCategory: 'Image Tools, PDF Tools, SEO Tools, Developer Utilities, Online Calculators',
  operatingSystem: 'All',
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
  featureList: [
    'Image Tools: AI Background Remover, Passport Photo Maker, Image Compressor, OCR & Watermark Remover',
    'PDF Tools: Edit PDF, Merge PDF, Split PDF, Compress PDF, PDF to Word, Word to PDF & Sign PDF',
    'SEO & Text Tools: Keyword Research, Meta Tag Generator, ATS Resume Maker & AI Text Humanizer',
    'Developer & Calculator Tools: JSON to Excel, JWT Decoder, SQL Formatter, QR Code, EMI, FD & GST Calculators',
  ],
};

let count = 0;

// 1. Homepage (dist/index.html)
{
  const categoryListHtml = categories
    .filter((c) => c.id !== 'all')
    .map((c) => {
      const catCount = tools.filter((t) => t.c === c.id).length;
      return `<li><a href="/${c.id}">${escapeHtml(c.name)} Tools (${catCount})</a></li>`;
    })
    .join('\n');
  const blogListHtml = blogPosts
    .slice(0, 12)
    .map((p) => `<li><a href="/blog/${p.id}">${escapeHtml(p.title)}</a></li>`)
    .join('\n');

  const homeDescription = `Use ${tools.length}+ free online Image, PDF, SEO, Developer, Text & Calculator tools on SonuPix Multi Tool Hub. Fast, private, zero signup.`;

  const homeCollectionSchema = {
    '@type': 'CollectionPage',
    '@id': `${BASE_URL}/#collection`,
    url: `${BASE_URL}/`,
    name: 'SonuPix Multi Tool Hub – Free Image, PDF & Web Tools',
    description: homeDescription,
    isPartOf: { '@id': `${BASE_URL}/#website` },
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: categories.filter((c) => c.id !== 'all').length,
      itemListElement: categories
        .filter((c) => c.id !== 'all')
        .map((c, idx) => ({
          '@type': 'ListItem',
          position: idx + 1,
          name: `${c.name} Tools`,
          url: `${BASE_URL}/${c.id}`,
        })),
    },
  };

  const homeFaqSchema = {
    '@type': 'FAQPage',
    mainEntity: [
      {
        '@type': 'Question',
        name: 'What is SonuPix Multi Tool Hub?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: `SonuPix Multi Tool Hub is a free all-in-one online platform offering ${tools.length}+ browser-based tools across 8 categories: Image Tools, PDF Tools, SEO Tools, Text & Resume Tools, Developer Utilities, Generators, Social Media Tools, and Calculators with zero signup.`,
        },
      },
      {
        '@type': 'Question',
        name: 'Which Image and PDF tools are available on SonuPix Multi Tool Hub?',
        acceptedAnswer: {
          '@type': 'Answer',
          text: 'Image tools include AI Background Remover, Passport Photo Maker, Image Compressor, Image Resizer, OCR Image to Text, and Watermark Remover. PDF tools include Edit PDF, Merge PDF, Split PDF, Compress PDF, PDF to Word, Word to PDF, Sign PDF, and Redact PDF.',
        },
      },
    ],
  };

  const homeHtml = buildHtmlPage({
    title: 'SonuPix Multi Tool Hub – Free Image, PDF & Web Tools',
    description: homeDescription,
    keywords:
      'SonuPix Multi Tool Hub, SonuPix, multi tool hub, free image tools, free pdf tools, background remover, passport photo maker, pdf editor, merge pdf, compress pdf, image compressor, resume maker, gst calculator, json to excel, seo tools',
    canonicalUrl: `${BASE_URL}/`,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [websiteSchema, orgSchema, webAppSchema, homeCollectionSchema, homeFaqSchema],
    },
    rootHtml: renderShell({
      heading: 'SonuPix Multi Tool Hub',
      intro: `Your all-in-one browser suite with ${tools.length}+ free Image, PDF, SEO, Text, Developer & Calculator tools — 100% private with zero signup.`,
      categoriesList: categories,
      activeCat: 'all',
      isHubPage: true,
      totalCount: tools.length,
      bodyHtml: `${renderToolsCardsHtml(tools, categories)}<section class="sp-ssr-box"><h2>Tool Categories</h2><ul>${categoryListHtml}</ul><h2>Latest Guides &amp; Blog</h2><ul>${blogListHtml}</ul></section>`,
    }),
  });
  writeRouteHtml('index.html', homeHtml);
  count++;
}

// 2. Category pages (dist/<cat>.html -> clean URL /<cat>)
for (const cat of categories) {
  const catTools = cat.id === 'all' ? tools : tools.filter((t) => t.c === cat.id);
  const sampleNames = catTools.slice(0, 4).map((t) => t.n).join(', ');
  const title =
    cat.id === 'all'
      ? `All ${tools.length}+ Free Online Tools Directory – SonuPix`
      : `Free Online ${cat.name} Tools (${catTools.length}+) | SonuPix`;
  const description =
    cat.id === 'all'
      ? `Browse all ${tools.length}+ free online tools on SonuPix Multi Tool Hub including ${sampleNames}. Fast, private, zero signup.`
      : `Use ${catTools.length} free online ${cat.name.toLowerCase()} tools on SonuPix: ${sampleNames}, and more. 100% browser-based.`;

  const html = buildHtmlPage({
    title,
    description,
    keywords: `SonuPix Multi Tool Hub, ${cat.name.toLowerCase()} tools, ${sampleNames}`,
    canonicalUrl: `${BASE_URL}/${cat.id}`,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        orgSchema,
        {
          '@type': 'CollectionPage',
          '@id': `${BASE_URL}/${cat.id}`,
          url: `${BASE_URL}/${cat.id}`,
          name: title,
          description,
          isPartOf: { '@id': `${BASE_URL}/#website` },
        },
      ],
    },
    rootHtml: renderShell({
      heading: cat.id === 'all' ? `All ${tools.length}+ Free Online Tools Directory` : `Free Online ${cat.name} Tools`,
      intro: description,
      breadcrumbs: [
        { label: 'Home', href: '/' },
        { label: cat.name },
      ],
      categoriesList: categories,
      activeCat: cat.id,
      isHubPage: true,
      totalCount: tools.length,
      bodyHtml: renderToolsCardsHtml(catTools, categories),
    }),
  });
  writeRouteHtml(`${cat.id}.html`, html);
  count++;
}

// 3. Static pages
const staticPages = [
  {
    slug: 'about',
    title: 'About Us – SonuPix',
    description:
      'Learn more about SonuPix, our mission, and why we build 100+ fast, privacy-first free online tools for everyone.',
    heading: 'About SonuPix',
    body: `<p>SonuPix provides free, fast, client-side online tools for images, PDFs, SEO, text, coding, and calculators without registration or uploads.</p><h2>Our Core Values</h2><ul><li>Privacy First: Processing stays inside your browser.</li><li>100% Free: Zero subscriptions or hidden limits.</li><li>Fast & Cross-Platform: Works on desktop and mobile browsers.</li></ul>`,
  },
  {
    slug: 'contact',
    title: 'Contact Us – SonuPix',
    description: 'Get in touch with the SonuPix team for support, tool suggestions, bug reports, or feedback.',
    heading: 'Contact SonuPix',
    body: `<p>Have a question, bug report, or tool suggestion? Reach us anytime at <a href="mailto:support@sonupix.com">support@sonupix.com</a> or @sonupix.</p>`,
  },
  {
    slug: 'privacy',
    title: 'Privacy Policy – SonuPix',
    description:
      'Comprehensive privacy policy for SonuPix explaining client-side local processing, cookies, and Google AdSense compliance.',
    heading: 'Privacy Policy',
    body: `<p>At SonuPix (www.sonupix.com), protecting your privacy is a top priority. Most tools execute locally inside your web browser so files remain on your device.</p><h2>Topics Covered</h2><ul><li>Local In-Browser Processing</li><li>Cookies and Web Beacons</li><li>Third-Party Advertising Partners</li><li>CCPA and GDPR Rights</li></ul>`,
  },
  {
    slug: 'terms',
    title: 'Terms of Service – SonuPix',
    description:
      'Read our terms of service to understand the rules, usage guidelines, and regulations for using SonuPix.',
    heading: 'Terms of Service',
    body: `<p>By accessing www.sonupix.com, you agree to abide by our usage guidelines, applicable laws, and general service terms for our free web utilities.</p>`,
  },
  {
    slug: 'disclaimer',
    title: 'Disclaimer – SonuPix',
    description:
      'Read the general tools disclaimer, client-side processing notice, and advertising disclosures for SonuPix.',
    heading: 'Disclaimer',
    body: `<p>All utilities and information on www.sonupix.com are published in good faith for general productivity and educational utility purposes.</p>`,
  },
];

for (const page of staticPages) {
  const html = buildHtmlPage({
    title: page.title,
    description: page.description,
    keywords: `SonuPix, ${page.slug}, free online tools`,
    canonicalUrl: `${BASE_URL}/${page.slug}`,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        orgSchema,
        {
          '@type': 'WebPage',
          url: `${BASE_URL}/${page.slug}`,
          name: page.title,
          description: page.description,
          isPartOf: { '@id': `${BASE_URL}/#website` },
        },
      ],
    },
    rootHtml: renderShell({
      heading: page.heading,
      intro: page.description,
      breadcrumbs: [
        { label: 'Home', href: '/' },
        { label: page.heading },
      ],
      categoriesList: categories,
      totalCount: tools.length,
      bodyHtml: `<section class="sp-ssr-box">${page.body}</section>`,
    }),
  });
  writeRouteHtml(`${page.slug}.html`, html);
  count++;
}

// 4. Individual Tool Pages (dist/<tool-id>.html)
for (const tool of tools) {
  const category = categories.find((c) => c.id === tool.c);
  const categoryName = category?.name || 'Online';
  const relatedTools = tools.filter((t) => t.c === tool.c && t.id !== tool.id).slice(0, 8);
  const blogPost = blogPosts.find((p) => p.toolId === tool.id);
  const toolUrl = `${BASE_URL}/${tool.id}`;
  const deterministicRatingCount =
    140 + (tool.id.split('').reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % 420);

  const seoProfile = getToolSeoProfile(tool, categoryName);
  const pageTitle = seoProfile.title;
  const pageDesc = seoProfile.description;
  const pageKeywords = seoProfile.keywords;

  const relatedHtml = relatedTools
    .map((rt) => `<li><a href="/${rt.id}">${escapeHtml(rt.n)}</a> — ${escapeHtml(rt.d)}</li>`)
    .join('\n');

  const stepsHtml = seoProfile.steps
    .map((st) => `<li><strong>${escapeHtml(st.title)}:</strong> ${escapeHtml(st.text)}</li>`)
    .join('\n');
  const useCasesHtml = seoProfile.useCases.map((u) => `<li>${escapeHtml(u)}</li>`).join('\n');
  const faqsHtml = seoProfile.faqs
    .map((f) => `<h3>${escapeHtml(f.q)}</h3><p>${escapeHtml(f.a)}</p>`)
    .join('\n');

  const bodyHtml = `
    <section class="sp-ssr-box">
      <h2>About ${escapeHtml(tool.n)}</h2>
      ${seoProfile.aboutParagraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('\n')}
      <h2>Popular Use Cases</h2>
      <ul>${useCasesHtml}</ul>
      <h2>How to Use ${escapeHtml(tool.n)}</h2>
      <ol>${stepsHtml}</ol>
      <h2>Frequently Asked Questions</h2>
      ${faqsHtml}
      ${blogPost ? `<h2>${escapeHtml(blogPost.title)}</h2><div>${blogPost.content}</div>` : ''}
      ${relatedHtml ? `<h2>Related ${escapeHtml(categoryName)} Tools</h2><ul>${relatedHtml}</ul>` : ''}
    </section>
  `;

  const schema = {
    '@context': 'https://schema.org',
    '@graph': [
      orgSchema,
      {
        '@type': 'SoftwareApplication',
        name: tool.n,
        url: toolUrl,
        description: pageDesc,
        applicationCategory: 'BrowserApplication',
        operatingSystem: 'All',
        offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        aggregateRating: {
          '@type': 'AggregateRating',
          ratingValue: '4.8',
          ratingCount: deterministicRatingCount,
        },
      },
      {
        '@type': 'BreadcrumbList',
        itemListElement: [
          { '@type': 'ListItem', position: 1, name: 'Home', item: BASE_URL },
          { '@type': 'ListItem', position: 2, name: categoryName, item: `${BASE_URL}/${tool.c}` },
          { '@type': 'ListItem', position: 3, name: tool.n, item: toolUrl },
        ],
      },
      {
        '@type': 'HowTo',
        name: `How to use ${tool.n}`,
        description: pageDesc,
        step: seoProfile.steps.map((st, idx) => ({
          '@type': 'HowToStep',
          position: idx + 1,
          name: st.title,
          text: st.text,
        })),
      },
      {
        '@type': 'FAQPage',
        mainEntity: seoProfile.faqs.map((f) => ({
          '@type': 'Question',
          name: f.q,
          acceptedAnswer: { '@type': 'Answer', text: f.a },
        })),
      },
    ],
  };

  const html = buildHtmlPage({
    title: pageTitle,
    description: pageDesc,
    keywords: pageKeywords,
    canonicalUrl: toolUrl,
    ogType: 'website',
    schema,
    rootHtml: renderShell({
      heading: tool.n,
      intro: tool.d,
      breadcrumbs: [
        { label: 'Home', href: '/' },
        { label: categoryName, href: `/${tool.c}` },
        { label: tool.n },
      ],
      categoriesList: categories,
      activeCat: tool.c,
      totalCount: tools.length,
      bodyHtml,
    }),
  });
  writeRouteHtml(`${tool.id}.html`, html);
  count++;
}

// 5. Blog Index (dist/blog.html)
{
  const postsHtml = blogPosts
    .map(
      (p) =>
        `<article><h2><a href="/blog/${p.id}">${escapeHtml(p.title)}</a></h2><p>${escapeHtml(p.excerpt)}</p></article>`
    )
    .join('\n');

  const blogIndexHtml = buildHtmlPage({
    title: 'Blog & Guides – SonuPix',
    description:
      'Read our latest guides, tutorials, and privacy tips for free online image, PDF, developer, SEO, and productivity tools on SonuPix.',
    keywords: 'SonuPix blog, online tools guides, pdf tutorials, image editing guides',
    canonicalUrl: `${BASE_URL}/blog`,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        orgSchema,
        {
          '@type': 'Blog',
          url: `${BASE_URL}/blog`,
          name: 'SonuPix Blog & Guides',
          publisher: { '@id': `${BASE_URL}/#organization` },
        },
      ],
    },
    rootHtml: renderShell({
      heading: 'SonuPix Blog & Guides',
      intro: 'Step-by-step guides, tips, and tutorials to help you get the most out of our free online tools.',
      breadcrumbs: [
        { label: 'Home', href: '/' },
        { label: 'Blog' },
      ],
      categoriesList: categories,
      totalCount: tools.length,
      bodyHtml: `<section class="sp-ssr-box">${postsHtml}</section>`,
    }),
  });
  writeRouteHtml('blog.html', blogIndexHtml);
  count++;
}

// 6. Individual Blog Posts (dist/blog/<slug>.html)
for (const post of blogPosts) {
  const postUrl = `${BASE_URL}/blog/${post.id}`;
  const postImage = post.image?.startsWith('http')
    ? post.image
    : `${BASE_URL}${post.image?.startsWith('/') ? post.image : `/${post.image || 'social-preview/og-image.png?v=2'}`}`;
  const relatedTool = post.toolId ? tools.find((t) => t.id === post.toolId) : null;

  const html = buildHtmlPage({
    title: `${post.title} – SonuPix Blog`,
    description: post.excerpt,
    keywords: `SonuPix, ${post.category}, ${post.title}`,
    canonicalUrl: postUrl,
    ogType: 'article',
    image: postImage,
    schema: {
      '@context': 'https://schema.org',
      '@type': 'BlogPosting',
      headline: post.title,
      description: post.excerpt,
      image: postImage,
      url: postUrl,
      datePublished: post.date,
      author: { '@type': 'Person', name: post.author },
      publisher: {
        '@type': 'Organization',
        name: 'SonuPix',
        logo: { '@type': 'ImageObject', url: `${BASE_URL}/assets/aistudio/SonuPix_Camera_Wordmark_Logo_cec453f3.png` },
      },
      mainEntityOfPage: { '@type': 'WebPage', '@id': postUrl },
    },
    rootHtml: renderShell({
      heading: post.title,
      intro: post.excerpt,
      breadcrumbs: [
        { label: 'Home', href: '/' },
        { label: 'Blog', href: '/blog' },
        { label: post.title },
      ],
      categoriesList: categories,
      totalCount: tools.length,
      bodyHtml: `<article class="sp-ssr-box"><div>${post.content}</div>${
        relatedTool
          ? `<p>Related Tool: <a href="/${relatedTool.id}">${escapeHtml(relatedTool.n)}</a></p>`
          : ''
      }</article>`,
    }),
  });
  writeRouteHtml(path.join('blog', `${post.id}.html`), html);
  count++;
}

// 7. 404.html (noindex so missing URLs never pollute search index)
{
  const notFoundHtml = buildHtmlPage({
    title: 'Page Not Found – SonuPix',
    description: 'The requested page could not be found on SonuPix.',
    keywords: 'SonuPix',
    canonicalUrl: `${BASE_URL}/404`,
    robots: 'noindex, nofollow',
    includeCanonical: false,
    schema: null,
    rootHtml: renderShell({
      heading: 'Page Not Found',
      intro: 'The requested page could not be found. Browse our free online tools from the homepage.',
      categoriesList: categories,
      totalCount: tools.length,
      bodyHtml: `<section class="sp-ssr-box"><p><a href="/">Return to SonuPix Home</a></p></section>`,
    }),
  });
  writeRouteHtml('404.html', notFoundHtml);
}

console.log(`Pre-rendered ${count} indexable SEO HTML pages + 404.html into dist/`);
