import fs from 'fs';
import path from 'path';
import { loadSiteData } from './seo-data-loader.js';
import { getToolSeoProfile } from './src/utils/seoCopy.js';

const BASE_URL = 'https://www.sonupix.com';
const DEFAULT_IMAGE = `${BASE_URL}/social-preview/og-image.png?v=2`;
const DIST_DIR = path.resolve('dist');

const distIndexPath = path.join(DIST_DIR, 'index.html');
if (!fs.existsSync(distIndexPath)) {
  console.error('dist/index.html not found. Run vite build first.');
  process.exit(1);
}

const templateHtml = fs.readFileSync(distIndexPath, 'utf8');
const { tools } = loadSiteData();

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

function renderToolCardsGrid(toolItems) {
  return `<div class="spx-ssr-grid">${toolItems
    .map(
      (t, idx) =>
        `<a class="spx-ssr-card" href="/${t.id}"><div class="spx-ssr-card-top"><span class="spx-ssr-ico">${escapeHtml(t.i || '🖼️')}</span><span class="spx-ssr-rk">#${idx + 1}</span></div><h3>${escapeHtml(t.n)}</h3><p>${escapeHtml(t.d)}</p></a>`
    )
    .join('')}</div>`;
}

function renderShell({ heading, intro, breadcrumbs, bodyHtml }) {
  const crumbHtml = breadcrumbs?.length
    ? `<nav aria-label="Breadcrumb" style="font-size:12px;color:var(--spx-tm);margin-bottom:8px">${breadcrumbs
        .map((b) =>
          b.href
            ? `<a style="color:var(--spx-t2);text-decoration:none" href="${b.href}">${escapeHtml(b.label)}</a>`
            : `<span style="color:var(--spx-t1);font-weight:600">${escapeHtml(b.label)}</span>`
        )
        .join(' &rsaquo; ')}</nav>`
    : '';

  return `<div class="spx-ssr-wrap">
    <header class="spx-ssr-hd"><div class="spx-ssr-hd-in">
      <a class="spx-ssr-brand" href="/"><img src="/logo-header.webp" alt="SonuPix" height="36" style="height:36px;width:auto;display:block" /></a>
      <nav class="spx-ssr-links" aria-label="Primary">
        <a href="/">Image Tools</a>
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
      </nav>
    </div></header>
    <main class="spx-ssr-main">
      <section class="spx-ssr-hero">${crumbHtml}<h1>${escapeHtml(heading)}</h1><p>${escapeHtml(intro)}</p></section>
      ${bodyHtml}
    </main>
    <footer class="spx-ssr-ft">
      <p style="margin:0 0 8px">&copy; ${new Date().getFullYear()} SonuPix. All rights reserved.</p>
      <nav aria-label="Footer">
        <a href="/about">About</a>
        <a href="/contact">Contact</a>
        <a href="/privacy">Privacy</a>
        <a href="/terms">Terms</a>
        <a href="/disclaimer">Disclaimer</a>
      </nav>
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

  const ssrRegex = /<div\s+id="root"><!--SONUPIX_SSR_START-->[\s\S]*?<!--SONUPIX_SSR_END--><\/div>/i;
  if (ssrRegex.test(html)) {
    html = html.replace(ssrRegex, () => `<div id="root">${rootHtml}</div>`);
  } else {
    html = html.replace(/<div\s+id="root"><\/div>/i, () => `<div id="root">${rootHtml}</div>`);
  }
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
  name: 'SonuPix',
  url: `${BASE_URL}/`,
  logo: {
    '@type': 'ImageObject',
    url: `${BASE_URL}/logo.png?v=2`,
    width: 512,
    height: 512,
  },
};

let count = 0;

// 1. Homepage (dist/index.html)
{
  const homeHtml = buildHtmlPage({
    title: 'SonuPix – Image Tools Studio App',
    description: `Fast, private image tools studio app with ${tools.length} browser-based tools: AI background remover, passport photo maker, print sheets, compressor, cropper, OCR, watermarks, mosaics, and stickers.`,
    keywords: 'SonuPix, image tools studio, ai background remover, passport photo maker, image compressor, image cropper',
    canonicalUrl: `${BASE_URL}/`,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        orgSchema,
        {
          '@type': 'CollectionPage',
          url: `${BASE_URL}/`,
          name: 'SonuPix Image Studio',
          mainEntity: {
            '@type': 'ItemList',
            numberOfItems: tools.length,
            itemListElement: tools.map((t, idx) => ({
              '@type': 'ListItem',
              position: idx + 1,
              name: t.n,
              url: `${BASE_URL}/${t.id}`,
            })),
          },
        },
      ],
    },
    rootHtml: renderShell({
      heading: 'SonuPix Image Studio',
      intro: `${tools.length} focused image tools running directly in your browser. Fast, private, and installable as an app.`,
      bodyHtml: renderToolCardsGrid(tools),
    }),
  });
  writeRouteHtml('index.html', homeHtml);
  count++;
}

// 2. Static pages
const staticPages = [
  { slug: 'about', title: 'About Us – SonuPix', description: 'Learn about SonuPix Image Studio and our privacy-first image tools.' },
  { slug: 'contact', title: 'Contact – SonuPix', description: 'Get in touch with the SonuPix team for support or feedback.' },
  { slug: 'privacy', title: 'Privacy Policy – SonuPix', description: 'How SonuPix keeps image processing private inside your browser.' },
  { slug: 'terms', title: 'Terms of Service – SonuPix', description: 'Usage terms for SonuPix Image Studio.' },
  { slug: 'disclaimer', title: 'Disclaimer – SonuPix', description: 'General disclaimer for SonuPix Image Studio.' },
];

for (const page of staticPages) {
  const html = buildHtmlPage({
    title: page.title,
    description: page.description,
    keywords: `SonuPix, ${page.slug}, image tools`,
    canonicalUrl: `${BASE_URL}/${page.slug}`,
    schema: { '@context': 'https://schema.org', '@graph': [orgSchema] },
    rootHtml: renderShell({
      heading: page.title.replace(' – SonuPix', ''),
      intro: page.description,
      breadcrumbs: [{ label: 'Image Tools', href: '/' }, { label: page.title.replace(' – SonuPix', '') }],
      bodyHtml: '',
    }),
  });
  writeRouteHtml(`${page.slug}.html`, html);
  count++;
}

// 3. Individual Image Tool Pages (dist/<tool-id>.html)
for (const tool of tools) {
  const seoProfile = getToolSeoProfile(tool, 'Image');
  const toolUrl = `${BASE_URL}/${tool.id}`;
  const html = buildHtmlPage({
    title: seoProfile.title,
    description: seoProfile.description,
    keywords: seoProfile.keywords,
    canonicalUrl: toolUrl,
    schema: {
      '@context': 'https://schema.org',
      '@graph': [
        orgSchema,
        {
          '@type': 'SoftwareApplication',
          name: tool.n,
          url: toolUrl,
          description: tool.d,
          applicationCategory: 'MultimediaApplication',
          operatingSystem: 'All',
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
        },
      ],
    },
    rootHtml: renderShell({
      heading: tool.n,
      intro: tool.d,
      breadcrumbs: [{ label: 'Image Tools', href: '/' }, { label: tool.n }],
      bodyHtml: `<div class="spx-ssr-ws" aria-hidden="true"><div class="spx-ssr-skel" style="width:36%;height:20px"></div><div class="spx-ssr-skel" style="width:68%"></div><div class="spx-ssr-skel" style="width:100%;height:170px;margin-top:18px"></div></div>`,
    }),
  });
  writeRouteHtml(`${tool.id}.html`, html);
  count++;
}

// 4. 404.html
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
      intro: 'The requested page could not be found. Choose an image tool from the homepage.',
      bodyHtml: `<p><a href="/">Back to SonuPix Image Studio</a></p>`,
    }),
  });
  writeRouteHtml('404.html', notFoundHtml);
}

console.log(`Pre-rendered ${count} clean SonuPix Image Studio HTML pages + 404.html into dist/`);
