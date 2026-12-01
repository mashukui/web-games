/**
 * Repo invariants that used to be checked by hand (or not at all).
 *
 *   node tools/check.mjs
 *
 * Zero dependencies. Exits non-zero with a grouped list of problems.
 */
import { statSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import {
  DEFAULT_LANG, LANGS, ROOT, SITE, dict, dictIssues, gameDirs,
  getBlock, pages, readPage, registry, usedKeys,
} from './lib.mjs';
import { renderCards } from './build-hub.mjs';

const errors = [];
const fail = (msg) => errors.push(msg);

// ---------------------------------------------------------------- registry
const games = registry();
const dirs = gameDirs();
const ids = games.map((g) => g.id);

if (new Set(ids).size !== ids.length) fail('registry: duplicate game ids');
if (games.length !== 48) fail(`registry: expected 48 games, found ${games.length}`);

for (const id of ids) if (!dirs.includes(id)) fail(`registry: "${id}" has no folder`);
for (const dir of dirs) if (!ids.includes(dir)) fail(`registry: folder "${dir}" is not in GAMES`);
for (const g of games) {
  if (!/^(Arcade|Classic|Puzzle|Action)$/.test(g.category)) fail(`registry: ${g.id} has unknown category ${g.category}`);
}

// ------------------------------------------------------------ static cards
const hub = readPage('index.html');
const cards = getBlock(hub, 'games');
if (cards === null) {
  fail('hub: <!-- games --> block missing');
} else {
  const built = renderCards();
  if (cards !== built) fail('hub: static cards are stale — run `npm run build`');
  const cardCount = (hub.match(/<a class="card" /g) || []).length;
  if (cardCount !== games.length) fail(`hub: ${cardCount} static cards for ${games.length} games`);
  for (const g of games) {
    if (!hub.includes(`href="${g.id}/"`)) fail(`hub: no static link for ${g.id}`);
  }
}

// -------------------------------------------------------------------- i18n
const en = dict(DEFAULT_LANG);
if (Object.keys(en).length < 800) fail(`i18n: only ${Object.keys(en).length} English keys`);
errors.push(...dictIssues().slice(0, 40));

const used = usedKeys();
for (const key of used) {
  if (key.endsWith('.')) continue; // built dynamically: t('prefix.' + name)
  if (!(key in en)) fail(`i18n: missing key "${key}" (used by a page)`);
}
if (!('common.language' in en)) fail('i18n: common.language missing');

// ------------------------------------------------------------------- pages
const all = pages();
const titles = new Map();
const descs = new Map();
const hrefCache = new Map();

for (const page of all) {
  const html = readPage(page.file);
  const bytes = statSync(join(ROOT, page.file)).size;
  if (bytes > 90 * 1024) fail(`${page.file}: ${(bytes / 1024).toFixed(0)} KB is over the 90 KB budget`);

  const canon = html.match(/<link rel="canonical" href="([^"]+)">/g) || [];
  if (canon.length !== 1) fail(`${page.file}: expected 1 canonical, found ${canon.length}`);
  if (canon.length === 1 && !canon[0].includes(page.url)) fail(`${page.file}: canonical does not point at ${page.url}`);

  const alts = html.match(/<link rel="alternate" hreflang="([^"]+)"/g) || [];
  if (alts.length !== LANGS.length + 1) fail(`${page.file}: expected ${LANGS.length + 1} hreflang links, found ${alts.length}`);
  for (const lang of LANGS) if (!html.includes(`hreflang="${lang}"`)) fail(`${page.file}: missing hreflang ${lang}`);
  if (!html.includes('hreflang="x-default"')) fail(`${page.file}: missing x-default`);

  const title = /<title>([^<]+)<\/title>/.exec(html);
  if (!title) fail(`${page.file}: no <title>`);
  else if (titles.has(title[1])) fail(`${page.file}: duplicate title with ${titles.get(title[1])}`);
  else titles.set(title[1], page.file);

  const desc = /<meta name="description" content="([^"]*)"/.exec(html);
  if (!desc || desc[1].length < 60) fail(`${page.file}: missing or short meta description`);
  else if (descs.has(desc[1])) fail(`${page.file}: duplicate description with ${descs.get(desc[1])}`);
  else descs.set(desc[1], page.file);

  if (!/<html lang="en"/.test(html)) fail(`${page.file}: <html lang="en"> missing`);

  const h1s = (html.match(/<h1[\s>]/g) || []).length;
  if (h1s !== 1) fail(`${page.file}: expected exactly one <h1>, found ${h1s}`);
  if (!/property="og:title"/.test(html)) fail(`${page.file}: og:title missing`);
  if (!/data-title-key="/.test(html)) fail(`${page.file}: data-title-key missing`);

  // relative links must resolve on disk
  const base = dirname(join(ROOT, page.file));
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    const href = m[1];
    if (!href || href.startsWith('#') || /^(https?:|mailto:|data:|tel:)/.test(href)) continue;
    if (href.startsWith('?')) continue;
    const clean = href.split('#')[0].split('?')[0];
    if (!clean) continue;
    let target = resolve(base, clean);
    try {
      const st = statSync(target);
      if (st.isDirectory()) target = join(target, 'index.html');
      if (!statSync(target).isFile()) throw new Error();
    } catch {
      const key = `${page.file} -> ${href}`;
      if (!hrefCache.has(key)) {
        hrefCache.set(key, true);
        fail(`${page.file}: broken relative link ${href}`);
      }
    }
  }
}

// --------------------------------------------------------- sitemap + robots
const sitemap = readPage('sitemap.xml');
const urlCount = (sitemap.match(/<url>/g) || []).length;
if (urlCount !== all.length) fail(`sitemap: ${urlCount} <url> entries for ${all.length} pages`);
for (const page of all) if (!sitemap.includes(`<loc>${page.url}</loc>`)) fail(`sitemap: missing ${page.url}`);
if (sitemap.includes('xhtml:link')) fail('sitemap: hreflang belongs in the page <head>, not the sitemap');

const robots = readPage('robots.txt');
if (!robots.includes(`Sitemap: ${SITE}sitemap.xml`)) fail('robots.txt: sitemap line missing');

// ------------------------------------------------------------------ output
if (errors.length) {
  console.error(`check: ${errors.length} problem(s)\n`);
  for (const e of errors) console.error('  ✗ ' + e);
  process.exit(1);
}
console.log(`check: OK — ${games.length} games, ${all.length} pages, ${Object.keys(en).length} keys × ${LANGS.length} languages`);
