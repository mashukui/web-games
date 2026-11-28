/**
 * Shared helpers for the zero-dependency build/check scripts.
 *
 * The site intentionally has no bundler and no runtime dependencies; these
 * scripts only read the repo, derive data (game registry, English strings,
 * page list) and print or write static files. Node 20+.
 */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const SITE = 'https://mashukui.github.io/web-games/';

/** Language codes in the order the picker shows them. */
export const LANGS = ['en', 'zh', 'es', 'pt', 'fr', 'de', 'ja', 'ko'];
export const DEFAULT_LANG = 'en';

const read = (p) => readFileSync(join(ROOT, p), 'utf8');

/** Parse the GAMES registry out of the hub. Single source of truth. */
export function registry() {
  const html = read('index.html');
  const re = /\{\s*id:\s*'([^']+)',\s*icon:\s*'([^']*)',\s*nameKey:\s*'([^']+)',\s*descKey:\s*'([^']+)',\s*category:\s*'([^']+)'\s*\}/g;
  const out = [];
  let m;
  while ((m = re.exec(html))) {
    out.push({ id: m[1], icon: m[2], nameKey: m[3], descKey: m[4], category: m[5] });
  }
  if (!out.length) throw new Error('GAMES registry not found in index.html');
  return out;
}

/** All directories that contain a game index.html. */
export function gameDirs() {
  return readdirSync(ROOT)
    .filter((name) => !name.startsWith('.') && name !== 'node_modules' && name !== 'tools')
    .filter((name) => {
      try {
        const st = statSync(join(ROOT, name));
        return st.isDirectory() && statSync(join(ROOT, name, 'index.html')).isFile();
      } catch {
        return false;
      }
    })
    .sort();
}

/** Every HTML page: the hub plus one page per game. */
export function pages() {
  const games = registry().map((g) => ({ id: g.id, file: `${g.id}/index.html`, url: SITE + g.id + '/' }));
  return [{ id: '', file: 'index.html', url: SITE }, ...games];
}

const cache = new Map();

/** Extract one language dictionary block from i18n.js as a plain object. */
export function dict(lang) {
  if (cache.has(lang)) return cache.get(lang);
  const src = read('i18n.js');
  const startMatch = new RegExp(`\\n    ${lang}: \\{`).exec(src);
  if (!startMatch) throw new Error(`i18n: language block "${lang}" not found`);
  const start = startMatch.index + startMatch[0].length;

  let end = src.length;
  for (const other of LANGS) {
    if (other === lang) continue;
    const m = new RegExp(`\\n    ${other}: \\{`).exec(src.slice(start));
    if (m) end = Math.min(end, start + m.index);
  }
  const tail = src.indexOf('\n  };', start);
  if (tail !== -1) end = Math.min(end, tail);

  const block = src.slice(start, end);
  const re = /'((?:[^'\\]|\\.)*)':\s*'((?:[^'\\]|\\.)*)'/g;
  const out = {};
  let m;
  while ((m = re.exec(block))) out[unescape(m[1])] = unescape(m[2]);
  cache.set(lang, out);
  return out;
}

function unescape(s) {
  return s.replace(/\\(['\\])/g, '$1');
}

/** Keys referenced by pages: data-* attributes and t('...') calls. */
export function usedKeys() {
  const keys = new Set();
  for (const page of pages()) {
    const html = read(page.file);
    for (const m of html.matchAll(/data-i18n(?:-html|-title|-aria|-content)?="([^"]+)"/g)) keys.add(m[1]);
    for (const m of html.matchAll(/data-title-key="([^"]+)"/g)) keys.add(m[1]);
    for (const m of html.matchAll(/\bt\('([\w.\-]+)'/g)) keys.add(m[1]);
  }
  return keys;
}

/** Compare every language against English: key set + {placeholder} set. */
export function dictIssues() {
  const base = dict(DEFAULT_LANG);
  const issues = [];
  const placeholders = (s) => new Set([...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]));
  for (const lang of LANGS) {
    if (lang === DEFAULT_LANG) continue;
    const cur = dict(lang);
    for (const key of Object.keys(base)) if (!(key in cur)) issues.push(`${lang}: missing key ${key}`);
    for (const key of Object.keys(cur)) if (!(key in base)) issues.push(`${lang}: key not in en: ${key}`);
    for (const key of Object.keys(base)) {
      if (!(key in cur)) continue;
      const a = placeholders(base[key]);
      const b = placeholders(cur[key]);
      for (const p of a) if (!b.has(p)) issues.push(`${lang}: ${key} missing {${p}}`);
      for (const p of b) if (!a.has(p)) issues.push(`${lang}: ${key} extra {${p}}`);
    }
  }
  return issues;
}

/** Replace a marker-delimited block, or insert it before `closer`. */
export function setBlock(html, name, body, closer) {
  const start = `<!-- ${name}:start -->`;
  const end = `<!-- ${name}:end -->`;
  const re = new RegExp(`${escapeRe(start)}[\\s\\S]*?${escapeRe(end)}`);
  const block = `${start}\n${body}\n${end}`;
  if (re.test(html)) return html.replace(re, block);
  if (!closer) throw new Error(`marker ${name} not found and no insertion point given`);
  return html.replace(closer, `${block}\n${closer}`);
}

export function getBlock(html, name) {
  const re = new RegExp(`<!-- ${name}:start -->\\n([\\s\\S]*?)\\n<!-- ${name}:end -->`);
  const m = re.exec(html);
  return m ? m[1] : null;
}

function escapeRe(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function write(p, body) {
  writeFileSync(join(ROOT, p), body, 'utf8');
}

export function readPage(p) {
  return read(p);
}
