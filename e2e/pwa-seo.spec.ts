// Runs against the production build served by scripts/serve-dist.mjs:
//   npm run build && node scripts/serve-dist.mjs 4400 &
//   BASE_URL=http://localhost:4400 npx playwright test e2e/pwa-seo.spec.ts
import { expect, test } from '@playwright/test';

test.describe('SEO', () => {
  test('static HTML carries per-language, per-page meta', async ({ request }) => {
    const id = await (await request.get('/id/tarif')).text();
    expect(id).toContain('<html lang="id"');
    expect(id).toContain('<title>Cek tarif pengiriman | Laju</title>');
    expect(id).toContain('rel="canonical" href="https://laju.mujahidin.my.id/id/tarif"');
    expect(id).toContain('hreflang="en" href="https://laju.mujahidin.my.id/en/tarif"');
    const en = await (await request.get('/en/')).text();
    expect(en).toContain('<html lang="en"');
    expect(en).toContain('Intercity parcel shipping, tracked to the door | Laju');
    expect(en).toContain('og:locale" content="en_US"');
  });

  test('sitemap and robots', async ({ request }) => {
    const sitemap = await (await request.get('/sitemap.xml')).text();
    expect(sitemap).toContain('<loc>https://laju.mujahidin.my.id/id/lacak</loc>');
    expect(sitemap).not.toContain('/ops');
    const robots = await (await request.get('/robots.txt')).text();
    expect(robots).toContain('Disallow: /id/ops');
    expect(robots).toContain('Sitemap: https://laju.mujahidin.my.id/sitemap.xml');
  });

  test('private pages are noindex, public pages are indexable, after the app runs', async ({ page }) => {
    await page.goto('/id/masuk');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
    await page.goto('/id/tarif');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /^index/);
    await expect(page).toHaveTitle('Cek tarif pengiriman | Laju');
    await page.goto('/id/halaman/tidak-ada');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', /noindex/);
  });
});

test.describe('PWA', () => {
  test('manifest is valid and icons resolve', async ({ page, request }) => {
    await page.goto('/id/');
    const href = await page.locator('link[rel="manifest"]').getAttribute('href');
    const manifest = await (await request.get(`/${href}`)).json();
    expect(manifest.display).toBe('standalone');
    expect(manifest.start_url).toContain('/id/');
    expect(manifest.icons.some((i: { purpose: string; sizes: string }) => i.purpose === 'maskable' && i.sizes === '512x512')).toBe(true);
    for (const icon of manifest.icons) expect((await request.get(`/${icon.src}`)).ok()).toBe(true);
    for (const s of manifest.shortcuts) expect(s.url).toMatch(/^\/(id)\//);
  });

  test('service worker installs and the app works offline', async ({ page, context }) => {
    await page.goto('/id/lacak');
    await page.waitForFunction(async () => {
      const reg = await navigator.serviceWorker.getRegistration();
      return !!reg?.active;
    }, null, { timeout: 60_000 });
    await page.reload();
    await page.waitForFunction(() => !!navigator.serviceWorker.controller, null, { timeout: 30_000 });
    await context.setOffline(true);
    await page.goto('/id/tarif');
    await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
    await expect(page.getByText(/Offline/)).toBeVisible();
    await context.setOffline(false);
  });
});
