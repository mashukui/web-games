/**
 * Render the 48 game cards into index.html as static HTML.
 *
 * Why: the hub used to build every card at runtime, so the served HTML had no
 * links at all for crawlers or for anyone with JS disabled. The cards are now
 * written at build time; the runtime still re-renders them for translations and
 * filtering, so behaviour is unchanged.
 *
 * Usage:
 *   node tools/build-hub.mjs           # write index.html
 *   node tools/build-hub.mjs --check   # fail if index.html is stale
 */
import { pathToFileURL } from 'node:url';
import { registry, dict, getBlock, readPage, setBlock, write } from './lib.mjs';

const CATS = { Arcade: 'ARCADE', Classic: 'CLASSIC', Puzzle: 'PUZZLE', Action: 'ACTION' };

const esc = (s) =>
  String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export function renderCards() {
  const en = dict('en');
  return registry()
    .map((g) => {
      const name = en[g.nameKey] || g.id;
      const desc = en[g.descKey] || '';
      const cat = CATS[g.category] || g.category.toUpperCase();
      return [
        `  <a class="card" href="${g.id}/" data-cat="${esc(g.category)}">`,
        `    <span class="badge">${esc(cat)}</span>`,
        `    <div class="icon" aria-hidden="true">${g.icon}</div>`,
        `    <div class="name">${esc(name)}</div>`,
        `    <div class="desc">${esc(desc)}</div>`,
        `    <div class="play">${esc(en['hub.playCard'] || 'PLAY')}</div>`,
        '  </a>',
      ].join('\n');
    })
    .join('\n');
}

export function build(html) {
  return setBlock(html, 'games', renderCards(), null);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const check = process.argv.includes('--check');
  const html = readPage('index.html');
  const next = build(html);
  const current = getBlock(html, 'games');

  if (check) {
    if (current === null) {
      console.error('build-hub: <!-- games --> block missing from index.html');
      process.exit(1);
    }
    if (current !== renderCards()) {
      console.error('build-hub: index.html is stale — run `npm run build`');
      process.exit(1);
    }
    console.log(`build-hub: OK (${registry().length} cards)`);
  } else {
    write('index.html', next);
    console.log(`build-hub: wrote ${registry().length} static cards`);
  }
}
