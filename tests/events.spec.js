import { test, expect } from '@playwright/test';

/** Replace GoatCounter's sender with an in-page recorder. */
async function recordEvents(page) {
  await page.waitForFunction(
    () => window.goatcounter && typeof window.goatcounter.count === 'function',
  );
  await page.evaluate(() => {
    window.__events = [];
    window.goatcounter.count = (vars) => {
      if (vars && vars.event) window.__events.push(vars.path);
    };
  });
}

test('events: a game emits start, over and share', async ({ page }) => {
  await page.goto('/snake/');
  await recordEvents(page);

  await page.locator('#btn-start').click();
  await expect.poll(() => page.evaluate(() => window.__events)).toContain('start/snake');

  await page.evaluate(() => document.getElementById('over-overlay').classList.remove('hidden'));
  await expect.poll(() => page.evaluate(() => window.__events)).toContain('over/snake');

  await page.locator('#btn-share').click();
  await expect.poll(() => page.evaluate(() => window.__events)).toContain('share/snake');
});

test('events: a hub card click emits open', async ({ page }) => {
  await page.goto('/');
  await recordEvents(page);

  /* Keep the card from navigating so the recorder can be read afterwards. */
  await page.evaluate(() => {
    document.addEventListener('click', (e) => e.preventDefault(), true);
  });
  await page.locator('a.card[href="snake/"]').click();

  await expect.poll(() => page.evaluate(() => window.__events)).toContain('open/snake');
});

test('events: instant-start games count the first move', async ({ page }) => {
  await page.goto('/minesweeper/');
  await recordEvents(page);

  await page.mouse.click(300, 320);
  await expect.poll(() => page.evaluate(() => window.__events)).toContain('start/minesweeper');
});
