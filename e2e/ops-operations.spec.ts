import AxeBuilder from '@axe-core/playwright';
import { Page, expect, test } from '@playwright/test';
import { freshApp, loginOps } from './helpers';

/** Edits the persisted world before the next page load (init script runs after the old page flushed its state). */
async function seed(page: Page, id: string, fn: (w: any) => void) {
  await page.addInitScript(
    ({ id, src }) => {
      if (sessionStorage.getItem('e2e-' + id)) return;
      sessionStorage.setItem('e2e-' + id, '1');
      const raw = localStorage.getItem('laju.world.v1');
      if (!raw) return;
      const w = JSON.parse(raw);
      new Function('w', src)(w);
      localStorage.setItem('laju.world.v1', JSON.stringify(w));
    },
    { id, src: `(${fn.toString()})(w)` },
  );
}

const prep = (w: any) => {
  w.couriers.forEach((c: any) => { if (c.status === 'offline') c.status = 'idle'; });
  w.settings.autoDispatch = false;
  w.settings.autoOrders = false;
  w.settings.speed = 0;
};

async function start(page: Page, id: string, extra?: (w: any) => void) {
  await freshApp(page);
  await loginOps(page);
  await seed(page, id, prep);
  if (extra) await seed(page, id + '-x', extra);
}

async function spawn(page: Page) {
  await page.goto('/id/ops/pengaturan');
  await page.getByRole('button', { name: 'Buat 5 pesanan acak sekarang' }).click();
  await expect(page.getByText(/pesanan acak dibuat/)).toBeVisible();
}

test.describe('ops operations', () => {
  test('assign via the Assign… modal', async ({ page }) => {
    await start(page, 'assign');
    await spawn(page);
    await page.goto('/id/ops/dispatch');
    await page.getByRole('button', { name: 'Semua hub' }).click();
    // Cargo cannot go on a motorbike, so pick a lighter service to guarantee a candidate.
    const card = page.locator('li.cdk-drag').filter({ hasNotText: 'Cargo' }).first();
    const resi = (await card.locator('a.mono').textContent())!.trim();
    await card.getByRole('button', { name: /^Tugaskan…/ }).click();
    const dlg = page.getByRole('dialog', { name: `Tugaskan ${resi}` });
    await expect(dlg).toBeVisible();
    const pick = dlg.getByRole('button', { name: /^Tugaskan ke / }).and(dlg.locator(':enabled')).first();
    const who = (await pick.getAttribute('aria-label'))!.replace('Tugaskan ke ', '');
    await pick.click();
    await expect(page.getByText(`${resi} ditugaskan ke ${who}`).first()).toBeVisible();
    await expect(page.getByRole('link', { name: resi }).first()).toBeVisible();
  });

  test('assign by drag and drop, invalid drop is rejected', async ({ page }) => {
    await page.setViewportSize({ width: 1500, height: 2200 });
    await start(page, 'drag');
    await spawn(page);
    await page.goto('/id/ops/dispatch');
    await page.getByRole('button', { name: 'Semua hub' }).click();
    const card = page.locator('li.cdk-drag').filter({ hasNotText: 'Cargo' }).first();
    const resi = (await card.locator('a.mono').first().textContent())!.trim();
    const handle = card.locator('.cdk-drag-handle');
    const hb = (await handle.boundingBox())!;

    // invalid drop
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + 40, hb.y + 40, { steps: 5 });
    const bad = page.locator('[data-lane]', { hasNotText: 'Lepas di sini' }).first();
    await expect(bad).toBeVisible();
    const bb = (await bad.boundingBox())!;
    await page.mouse.move(bb.x + bb.width / 2, bb.y + 10, { steps: 12 });
    await page.mouse.up();
    await expect(page.getByText(/Kurir berada di hub lain|Motor hanya|Sisa muatan|tidak bertugas|12 tugas/).first()).toBeVisible();
    await expect(page.locator('li.cdk-drag', { hasText: resi })).toHaveCount(1);

    await page.waitForTimeout(700);
    // valid drop
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2);
    await page.mouse.down();
    await page.mouse.move(hb.x + 40, hb.y + 40, { steps: 5 });
    const good = page.locator('[data-lane]', { hasText: 'Lepas di sini' }).first();
    await expect(good).toBeVisible();
    const gb = (await good.boundingBox())!;
    await page.mouse.move(gb.x + gb.width / 2, gb.y + 10, { steps: 12 });
    await page.mouse.up();
    await page.waitForTimeout(300);
    await expect(page.getByText(new RegExp(`${resi} ditugaskan ke`)).first()).toBeVisible();
  });

  test('live map renders markers and a detail card', async ({ page }) => {
    await start(page, 'map');
    await page.goto('/id/ops/peta');
    await expect(page.locator('.leaflet-marker-icon').first()).toBeVisible();
    expect(await page.locator('.leaflet-marker-icon').count()).toBeGreaterThanOrEqual(10);
    await page.locator('#map-panel ul button').first().click();
    await expect(page.getByRole('region', { name: 'Detail terpilih' })).toBeVisible();
    await page.getByRole('switch', { name: 'Hub' }).click();
    await expect(page.getByRole('switch', { name: 'Hub' })).toHaveAttribute('aria-checked', 'false');
  });

  test('linehaul depart and arrive', async ({ page }) => {
    await start(page, 'lh', (w: any) => {
      const truck = w.vehicles.find((v: any) => v.kind === 'truck' && v.status === 'available');
      const s = w.shipments.find((x: any) => x.status === 'delivered');
      w.manifests.unshift({ id: 'MF-E2E-0001', from: 'JKT', to: 'BDG', mode: 'road', vehicleId: truck.id, status: 'loading', shipmentIds: [s.id], createdAt: w.clock, departAt: 0, lat: -6.2, lng: 106.8 });
    });
    await page.goto('/id/ops/linehaul');
    const row = page.getByRole('row', { name: /MF-E2E-0001/ });
    await row.getByRole('button', { name: /Berangkat sekarang|Berangkatkan/ }).click();
    await expect(page.getByText('MF-E2E-0001 berangkat')).toBeVisible();
    await page.getByRole('button', { name: /^Berangkat \(/ }).click();
    const row2 = page.getByRole('row', { name: /MF-E2E-0001/ });
    await row2.getByRole('button', { name: /Tandai tiba/ }).click();
    await expect(page.getByText(/MF-E2E-0001 ditandai tiba/)).toBeVisible();
    await page.getByRole('button', { name: /^Tiba \(/ }).click();
    await expect(page.getByRole('row', { name: /MF-E2E-0001/ })).toBeVisible();
  });

  test('linehaul shows an error toast when no truck is assigned', async ({ page }) => {
    await start(page, 'lh2', (w: any) => {
      const s = w.shipments[0];
      w.manifests.unshift({ id: 'MF-E2E-0002', from: 'JKT', to: 'BDG', mode: 'road', status: 'loading', shipmentIds: [s.id], createdAt: w.clock, departAt: 0, lat: -6.2, lng: 106.8 });
      w.vehicles.filter((v: any) => v.kind === 'truck').forEach((v: any) => { v.status = 'in-use'; });
    });
    await page.goto('/id/ops/linehaul');
    await page.getByRole('row', { name: /MF-E2E-0002/ }).getByRole('button', { name: /Berangkat/ }).click();
    await expect(page.getByText(/Belum ada truk yang ditugaskan/)).toBeVisible();
  });

  test('courier detail modal', async ({ page }) => {
    await start(page, 'cour');
    await page.goto('/id/ops/kurir');
    await page.locator('tbody tr button').first().click();
    const dlg = page.getByRole('dialog');
    await expect(dlg.getByText('Tugas berurutan')).toBeVisible();
    await expect(dlg.getByRole('switch', { name: 'Bertugas' })).toBeVisible();
    await expect(dlg.locator('.leaflet-container')).toBeVisible();
    await dlg.getByRole('button', { name: 'Tutup' }).first().click();
    await expect(dlg).toBeHidden();
  });

  test('COD settle flow', async ({ page }) => {
    await start(page, 'cod', (w: any) => {
      const c = w.couriers[0];
      const s = w.shipments.find((x: any) => x.status === 'delivered');
      Object.assign(s, { codIdr: 123000, codSettled: false, deliveryCourierId: c.id });
      s.pod = s.pod ?? { at: w.clock, recipient: 'Test', relation: 'self', signature: '' };
      c.codOnHand = 123000;
    });
    await page.goto('/id/ops/cod');
    await page.getByRole('button', { name: /^Setor / }).first().click();
    const dlg = page.getByRole('dialog', { name: 'Setor COD' });
    await expect(dlg).toBeVisible();
    await dlg.getByRole('button', { name: 'Konfirmasi setoran' }).click();
    await expect(page.getByText(/Setoran Rp.* dicatat/)).toBeVisible();
    await expect(page.getByRole('table', { name: 'Riwayat setoran COD' }).getByRole('row').nth(1)).toContainText('ST-');
  });

  test('reports export CSV and range switch', async ({ page }) => {
    await start(page, 'rep');
    await page.goto('/id/ops/laporan');
    await page.getByRole('button', { name: '3 hari terakhir' }).click();
    await expect(page.getByRole('button', { name: '3 hari terakhir' })).toHaveAttribute('aria-pressed', 'true');
    await page.getByRole('button', { name: 'Semua riwayat' }).click();
    const [dl] = await Promise.all([page.waitForEvent('download'), page.getByRole('button', { name: 'Export CSV' }).click()]);
    expect(dl.suggestedFilename()).toBe('laju-laporan-all.csv');
  });

  test('tariff edit changes a quote, then restore defaults', async ({ page }) => {
    await start(page, 'tar');
    await page.goto('/id/ops/pengaturan');
    const input = page.getByLabel('Reguler biaya dasar');
    const before = await page.locator('[data-preview="regular"]').innerText();
    await input.fill('12345');
    await expect(page.locator('[data-preview="regular"]')).not.toHaveText(before);
    await expect(page.getByText('Belum disimpan', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Simpan tarif' }).click();
    await expect(page.getByText('Tarif disimpan', { exact: false })).toBeVisible();
    await page.waitForFunction(() => JSON.parse(localStorage.getItem('laju.world.v1') || '{}').tariffs?.regular?.base === 12345);
    await page.getByRole('button', { name: 'Kembalikan bawaan' }).click();
    await expect(input).toHaveValue('9000');
    // invalid value blocks save
    await input.fill('-5');
    await expect(page.getByRole('button', { name: 'Simpan tarif' })).toBeDisabled();
  });

  test('reset demo data', async ({ page }) => {
    await start(page, 'reset');
    await spawn(page);
    const count = () => page.evaluate(() => JSON.parse(localStorage.getItem('laju.world.v1')!).shipments.length as number);
    await page.getByRole('button', { name: 'Hitung ulang ukuran' }).click();
    const before = await count();
    await page.getByRole('button', { name: 'Reset data demo' }).click();
    await page.getByRole('dialog').getByRole('button', { name: 'Ya, reset' }).click();
    await expect(page.getByText('Data demo dikembalikan')).toBeVisible();
    expect(await count()).toBeLessThan(before);
  });
});

const PAGES = ['dispatch', 'peta', 'linehaul', 'kurir', 'armada', 'cod', 'laporan', 'pengaturan'];
test.describe('axe', () => {
  for (const lang of ['id', 'en']) {
    for (const theme of ['light', 'dark']) {
      test(`ops operations pages ${lang} ${theme}`, async ({ page }) => {
        test.setTimeout(120_000);
        await start(page, `axe-${lang}-${theme}`);
        await page.evaluate(([l, t]) => { localStorage.setItem('laju.lang', JSON.stringify(l)); localStorage.setItem('laju.theme', JSON.stringify(t)); }, [lang, theme]);
        const found: string[] = [];
        for (const p of PAGES) {
          await page.goto(`/${lang}/ops/${p}`);
          await expect(page.locator('h1')).toHaveCount(1);
          await page.waitForTimeout(400);
          const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).exclude('.leaflet-container').exclude('a[aria-label="Laju"]').analyze();
          found.push(...r.violations.map((v) => `${p}: ${v.id} ${v.nodes.map((n) => n.target.join(' ')).slice(0, 3).join(' | ')}`));
        }
        expect(found).toEqual([]);
      });
    }
  }
});
