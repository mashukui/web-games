import { test, expect } from '@playwright/test';

test('hub: no-JS fallback still shows all 48 game links', async ({ browser }) => {
  const context = await browser.newContext({ javaScriptEnabled: false });
  const page = await context.newPage();
  await page.goto('/');

  await expect(page.locator('a.card')).toHaveCount(48);
  await expect(page.locator('a.card[href="snake/"]')).toHaveCount(1);
  await expect(page.locator('a.card').first()).toBeVisible();
  await expect(page.locator('h1')).toContainText('Web Games');

  await context.close();
});

test('hub: category filter narrows the grid and keeps ?cat', async ({ page }) => {
  await page.goto('/');

  await page.locator('.chip[data-cat="Puzzle"]').click();
  await expect(page.locator('a.card:visible')).toHaveCount(15);
  await expect(page).toHaveURL(/cat=puzzle/);

  await page.locator('.chip[data-cat="All"]').click();
  await expect(page.locator('a.card:visible')).toHaveCount(48);
  await expect(page).not.toHaveURL(/cat=/);
});

test('hub: language switch survives a category click', async ({ page }) => {
  await page.goto('/');

  await page.locator('.wg-lang-btn').click();
  await page.locator('.wg-lang-menu button[data-lang="zh"]').click();

  await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
  await expect(page.locator('h1')).toContainText('网页游戏');
  await expect(page).toHaveURL(/lang=zh/);

  await page.locator('.chip[data-cat="Puzzle"]').click();
  await expect(page).toHaveURL(/lang=zh/);
  await expect(page).toHaveURL(/cat=puzzle/);
  await expect(page.locator('a.card:visible')).toHaveCount(15);
});

test('hub: canonical and hreflang are present', async ({ page }) => {
  await page.goto('/');
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', 'https://mashukui.github.io/web-games/');
  await expect(page.locator('link[rel="alternate"][hreflang]')).toHaveCount(9);
});
