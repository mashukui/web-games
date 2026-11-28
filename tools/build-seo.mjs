/**
 * Generate the per-page SEO head block (canonical + hreflang), sitemap.xml and
 * robots.txt.
 *
 * The site serves eight languages from one URL via `?lang=`, so every page
 * declares itself as canonical and lists the eight variants as alternates.
 *
 * Usage:
 *   node tools/build-seo.mjs           # write pages + sitemap + robots
 *   node tools/build-seo.mjs --check   # fail if anything is stale
 */
import { pathToFileURL } from 'node:url';
import { LANGS, SITE, getBlock, pages, readPage, setBlock, write } from './lib.mjs';

const SITEMAP = 'sitemap.xml';
const ROBOTS = 'robots.txt';

function altUrl(page, lang) {
  return lang === 'en' ? page.url : `${page.url}?lang=${lang}`;
}

export function headBlock(page) {
  const lines = [
    `<link rel="canonical" href="${page.url}">`,
    ...LANGS.map((lang) => `<link rel="alternate" hreflang="${lang}" href="${altUrl(page, lang)}">`),
    `<link rel="alternate" hreflang="x-default" href="${page.url}">`,
  ];
  return lines.join('\n');
}

export function sitemap() {
  const entries = pages().map((page) => {
    const links = [
      ...LANGS.map((lang) => `    <xhtml:link rel="alternate" hreflang="${lang}" href="${altUrl(page, lang)}"/>`),
      `    <xhtml:link rel="alternate" hreflang="x-default" href="${page.url}"/>`,
    ];
    return [`  <url>`, `    <loc>${page.url}</loc>`, ...links, `  </url>`].join('\n');
  });
  return [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">',
    ...entries,
    '</urlset>',
    '',
  ].join('\n');
}

export function robots() {
  return ['User-agent: *', 'Allow: /', '', `Sitemap: ${SITE}${SITEMAP}`, ''].join('\n');
}

function withHead(html, page) {
  return setBlock(html, 'seo', headBlock(page), '</head>');
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check');
  const errors = [];

  for (const page of pages()) {
    const html = readPage(page.file);
    const next = withHead(html, page);
    if (check) {
      if (getBlock(html, 'seo') !== headBlock(page)) errors.push(`${page.file}: stale canonical/hreflang block`);
    } else if (next !== html) {
      write(page.file, next);
    }
  }

  const expected = { [SITEMAP]: sitemap(), [ROBOTS]: robots() };
  for (const [file, body] of Object.entries(expected)) {
    if (check) {
      let current = '';
      try {
        current = readPage(file);
      } catch {
        current = '';
      }
      if (current !== body) errors.push(`${file}: stale`);
    } else {
      write(file, body);
    }
  }

  if (check && errors.length) {
    console.error('build-seo: stale output\n  ' + errors.join('\n  '));
    process.exit(1);
  }
  console.log(check ? `build-seo: OK (${pages().length} pages)` : `build-seo: wrote ${pages().length} pages + sitemap + robots`);
}
