import AxeBuilder from '@axe-core/playwright';
import { Page, expect, test } from '@playwright/test';
import { freshApp, loginOps } from './helpers';

/** Paused world with every courier on duty so assignment is always possible. */
async function prep(page: Page) {
  await freshApp(page);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await page.waitForFunction(() => !!localStorage.getItem('laju.world.v1'));
  await page.addInitScript(() => {
    if (sessionStorage.getItem('prepped')) return;
    sessionStorage.setItem('prepped', '1');
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    w.settings.speed = 0;
    for (const c of w.couriers) if (c.status === 'offline') c.status = 'idle';
    localStorage.setItem('laju.world.v1', JSON.stringify(w));
  });
  await page.goto('/id/');
  await loginOps(page);
}

async function createViaWizard(page: Page): Promise<string> {
  await page.goto('/id/ops/pesanan/baru');
  await page.getByRole('button', { name: 'Isi dengan data contoh' }).click();
  // Deterministic route so the service is available and a courier exists.
  const next = () => page.getByRole('button', { name: /^Lanjut/ }).click();
  await page.locator('#sender-hub').selectOption('JKT');
  await next();
  await page.locator('#receiver-hub').selectOption('BDG');
  await next();
  await page.locator('#p-weight').fill('2');
  await page.locator('#p-l').fill('30');
  await page.locator('#p-w').fill('20');
  await page.locator('#p-h').fill('10');
  await next();
  await expect(page.getByRole('heading', { name: 'Layanan dan bayar' })).toBeVisible();
  await page.getByRole('radio', { name: /Reguler/ }).check();
  await expect(page.getByTestId('total')).toBeVisible();
  await page.getByRole('button', { name: /^Lanjut/ }).click();
  await expect(page.getByRole('heading', { name: 'Tinjau' })).toBeVisible();
  await page.getByRole('button', { name: 'Buat pesanan' }).click();
  await expect(page).toHaveURL(/\/ops\/pesanan\/LJ\d+/);
  return page.url().match(/(LJ\d+)/)![1];
}

test.describe('ops core', () => {
  test.beforeEach(async ({ page }) => prep(page));

  test('dashboard shows KPIs, charts and feed', async ({ page }) => {
    await page.goto('/id/ops/dashboard');
    await expect(page.getByRole('heading', { level: 1, name: 'Dashboard' })).toBeVisible();
    for (const k of ['Pesanan hari ini', 'Antarkota', 'Sedang diantar', 'Antrean dispatch', 'Gagal antar', 'Tepat waktu', 'COD belum disetor', 'Kurir aktif']) await expect(page.getByText(k, { exact: true }).first()).toBeVisible();
    await expect(page.getByRole('heading', { name: 'Aktivitas terbaru' })).toBeVisible();
    await expect(page.locator('app-map')).toBeVisible();
    await page.getByRole('link', { name: /Gagal antar/ }).click();
    await expect(page).toHaveURL(/status=delivery-failed/);
  });

  test('orders: search, filter, sort, paginate, CSV', async ({ page }) => {
    await page.goto('/id/ops/pesanan');
    const rows = page.locator('tbody tr');
    await expect(rows).toHaveCount(15);
    await expect(page.getByRole('status').filter({ hasText: 'pesanan ditemukan' })).toBeVisible();

    await page.getByRole('button', { name: 'Berikutnya' }).click();
    await expect(page).toHaveURL(/page=2/);
    await page.getByRole('button', { name: 'Sebelumnya' }).click();

    const first = (await rows.first().locator('a.mono').textContent())!.trim();
    await page.getByLabel('Cari').fill(first);
    await expect(rows).toHaveCount(1);
    await expect(page).toHaveURL(/q=LJ/);
    await page.getByRole('button', { name: 'Reset filter' }).first().click();
    await expect(rows).toHaveCount(15);

    await page.getByLabel('Layanan', { exact: true }).selectOption('regular');
    await expect(page).toHaveURL(/service=regular/);
    const n = await rows.count();
    for (let i = 0; i < n; i++) await expect(rows.nth(i)).toContainText('Reguler');
    await page.getByLabel('Hanya COD').check();
    await expect(page).toHaveURL(/cod=1/);

    await page.getByRole('button', { name: 'Reset filter' }).first().click();
    const th = page.getByRole('columnheader', { name: /Total/ });
    await th.getByRole('button').click();
    await expect(th).toHaveAttribute('aria-sort', 'descending');
    await th.getByRole('button').click();
    await expect(th).toHaveAttribute('aria-sort', 'ascending');

    const dl = page.waitForEvent('download');
    await page.getByRole('button', { name: /Ekspor CSV/ }).click();
    expect((await dl).suggestedFilename()).toMatch(/\.csv$/);

    await page.goto('/id/ops/pesanan?status=delivery-failed');
    await expect(page.getByLabel('Status')).toHaveValue('delivery-failed');
  });

  test('wizard validates then creates an order visible in list and detail', async ({ page }) => {
    await page.goto('/id/ops/pesanan/baru');
    await page.getByRole('button', { name: /^Lanjut/ }).click();
    await expect(page.getByText('Wajib diisi.').first()).toBeVisible();
    await expect(page.locator('#sender-name')).toBeFocused();
    await page.locator('#sender-phone').fill('12345');
    await page.locator('#sender-phone').blur();
    await expect(page.getByText(/Nomor ponsel tidak valid/)).toBeVisible();
    const resi = await createViaWizard(page);
    await expect(page.getByRole('heading', { level: 1 })).toContainText(resi);
    await expect(page).toHaveTitle(new RegExp(resi));
    await page.goto('/id/ops/pesanan');
    await page.getByLabel('Cari').fill(resi);
    await expect(page.locator('tbody tr')).toHaveCount(1);
  });

  test('assign a courier from the detail page', async ({ page }) => {
    const resi = await createViaWizard(page);
    await page.getByRole('button', { name: /^Tugaskan / }).first().click();
    await expect(page.getByText('Kurir jemput', { exact: true })).toBeVisible();
    await expect(page.getByText('Pickup courier assigned').or(page.getByText('Kurir jemput ditugaskan')).first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Batalkan penugasan' })).toBeVisible();
    expect(resi).toBeTruthy();
  });

  test('cancel an order', async ({ page }) => {
    await createViaWizard(page);
    await page.getByRole('button', { name: 'Batalkan pesanan' }).click();
    await page.getByLabel('Alasan (opsional)').fill('Salah alamat');
    await page.getByRole('button', { name: 'Ya, batalkan' }).click();
    await expect(page.getByText('Pesanan dibatalkan').first()).toBeVisible();
    await expect(page.getByRole('button', { name: 'Batalkan pesanan' })).toHaveCount(0);
  });

  test('unknown resi shows not-found state', async ({ page }) => {
    await page.goto('/id/ops/pesanan/LJ0000000000');
    await expect(page.getByText('Pesanan tidak ditemukan').first()).toBeVisible();
  });
});

for (const lang of ['id', 'en']) {
  for (const theme of ['light', 'dark']) {
    test(`axe ${lang} ${theme}`, async ({ page }) => {
      test.setTimeout(90_000);
      await prep(page);
      await page.evaluate((t) => localStorage.setItem('laju.theme', JSON.stringify(t)), theme);
      await page.goto(`/${lang}/ops/pesanan`);
      const resi = (await page.locator('tbody tr a.mono').first().textContent())!.trim();
      for (const path of ['ops/dashboard', 'ops/pesanan', 'ops/pesanan/baru', `ops/pesanan/${resi}`]) {
        await page.goto(`/${lang}/${path}`);
        await page.waitForTimeout(700);
        const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('.leaflet-container').analyze();
        expect(r.violations.map((v) => `${path}: ${v.id} ${v.nodes.map((n) => n.target).join('|')}`)).toEqual([]);
      }
    });
  }
}
