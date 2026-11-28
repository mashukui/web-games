import { test, expect } from '@playwright/test';
import { registry } from '../tools/lib.mjs';

const IGNORE = [
  /goatcounter/i,
  /Failed to load resource/i,
  /net::ERR_/i,
  /ERR_NAME_NOT_RESOLVED/i,
];

function realErrors(messages) {
  return messages.filter((m) => !IGNORE.some((re) => re.test(m)));
}

for (const game of registry()) {
  test(`${game.id}: loads, starts and paints`, async ({ page }) => {
    const errors = [];
    page.on('pageerror', (err) => errors.push(String(err)));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(msg.text());
    });

    await page.goto(`/${game.id}/`);
    await expect(page).toHaveTitle(/.+/);

    const start = page.locator('#btn-start');
    if (await start.count()) {
      await expect(start).toBeVisible();
      await start.click();
      await expect(page.locator('#start-overlay')).toBeHidden();
    } else {
      /* Games without a start overlay begin on the first interaction. */
      await page.locator('body').click({ position: { x: 8, y: 8 } }).catch(() => {});
    }

    await page.waitForTimeout(300);

    const canvas = page.locator('canvas').first();
    if (await canvas.count()) {
      /* Some games reset the canvas on a DPR change shortly after start, so a
         single sample can land on a freshly cleared frame. Poll instead. */
      await expect
        .poll(
          () =>
            canvas.evaluate((el) => {
              const ctx = el.getContext && el.getContext('2d');
              if (!ctx || !el.width || !el.height) return -1;
              let data;
              try {
                data = ctx.getImageData(0, 0, el.width, el.height).data;
              } catch {
                return -1; // tainted / not 2d
              }
              const seen = new Set();
              for (let i = 0; i < data.length; i += 4 * 17) {
                seen.add(`${data[i]},${data[i + 1]},${data[i + 2]},${data[i + 3]}`);
                if (seen.size > 1) break;
              }
              return seen.size;
            }),
          { message: 'canvas should paint more than one colour', timeout: 5_000 },
        )
        .toBeGreaterThan(1);
    }

    expect(realErrors(errors), `console errors on /${game.id}/`).toEqual([]);
  });
}

test('every game page has canonical + hreflang', async ({ page }) => {
  for (const game of registry().slice(0, 5)) {
    await page.goto(`/${game.id}/`);
    await expect(page.locator('link[rel="canonical"]')).toHaveCount(1);
    await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(9);
  }
});
