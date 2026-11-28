/**
 * Submit every page to IndexNow (Bing, Yandex, Seznam, Naver, …).
 *
 *   node tools/indexnow.mjs --dry-run   # print the payload, send nothing
 *   node tools/indexnow.mjs             # POST to api.indexnow.org
 *
 * No account or verification code is needed: the key file at the repo root is
 * served as https://mashukui.github.io/web-games/<key>.txt and proves control
 * of the host. Google does not support IndexNow; use Search Console for that.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, SITE, pages } from './lib.mjs';

const keyFile = readdirSync(ROOT).find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
if (!keyFile) throw new Error('IndexNow key file (<32 hex>.txt) not found at the repo root');

const key = readFileSync(join(ROOT, keyFile), 'utf8').trim();
if (!/^[a-f0-9]{32}$/.test(key)) throw new Error(`invalid key in ${keyFile}`);

const payload = {
  host: 'mashukui.github.io',
  key,
  keyLocation: SITE + keyFile,
  urlList: pages().map((p) => p.url),
};

if (process.argv.includes('--dry-run')) {
  console.log(JSON.stringify(payload, null, 2));
  process.exit(0);
}

const res = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify(payload),
});

const body = (await res.text()).slice(0, 500);
console.log(`indexnow: HTTP ${res.status} · ${payload.urlList.length} URLs`);
if (body) console.log(body);
if (res.status !== 200 && res.status !== 202) process.exit(1);
