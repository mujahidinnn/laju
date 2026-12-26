import AxeBuilder from '@axe-core/playwright';
import { Page, expect, test } from '@playwright/test';
import { makeResi } from '../src/app/core/domain/resi';
import { freshApp } from './helpers';

type World = { shipments: { id: string; status: string; sender: { name: string }; receiver: { name: string } }[] };
const world = async (page: Page) => {
  await page.waitForFunction(() => {
    window.dispatchEvent(new Event('pagehide'));
    return !!localStorage.getItem('laju.world.v1');
  });
  return page.evaluate(() => JSON.parse(localStorage.getItem('laju.world.v1')!) as World);
};
const pick = async (page: Page, status: string) => (await world(page)).shipments.filter((s) => s.status === status).at(-1);
const theme = (page: Page, t: 'light' | 'dark') => page.addInitScript((v) => localStorage.setItem('laju.theme', JSON.stringify(v)), t);

async function scan(page: Page) {
  await page.waitForTimeout(2200);
  const r = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(' | ')}`)).toEqual([]);
}

test.beforeEach(async ({ page }) => {
  await freshApp(page, '/id/');
});

test('home example chips lead to the right status page', async ({ page }) => {
  await page.goto('/id/');
  const chips = page.getByRole('list', { name: /Coba contoh/ }).getByRole('link');
  await expect(chips.first()).toBeVisible();
  for (const status of ['in-transit', 'out-for-delivery', 'delivered']) {
    const s = await pick(page, status);
    if (!s) continue;
    await page.goto('/id/');
    await page.getByRole('list', { name: /Coba contoh/ }).getByRole('link', { name: new RegExp(s.id) }).click();
    await expect(page).toHaveURL(new RegExp(`/lacak/${s.id}$`));
    await expect(page.getByRole('heading', { name: s.id, level: 2 })).toBeVisible();
  }
});

test('invalid, mistyped and unknown resi', async ({ page }) => {
  await page.goto('/id/');
  const input = page.getByLabel(/Nomor resi/).first();
  await input.fill('ABC123');
  await page.getByRole('button', { name: 'Lacak', exact: true }).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'bukan format resi' })).toBeVisible();
  const good = (await world(page)).shipments[0].id;
  const typo = good.slice(0, -1) + ((Number(good.slice(-1)) + 1) % 10);
  await input.fill(typo);
  await page.getByRole('button', { name: 'Lacak', exact: true }).first().click();
  await expect(page.getByRole('alert').filter({ hasText: 'salah ketik' })).toBeVisible();
  await page.goto(`/id/lacak/${typo}`);
  await expect(page.getByText('tampaknya salah ketik')).toBeVisible();
  await page.goto('/id/lacak/LJ12');
  await expect(page.getByText('Format resi tidak dikenali')).toBeVisible();
  await page.goto(`/id/lacak/${makeResi(Date.UTC(2020, 0, 1), 1)}`);
  await expect(page.getByText('Resi tidak ditemukan')).toBeVisible();
});

test('multiple resi list links to each page', async ({ page }) => {
  await page.goto('/id/');
  const [a, b] = (await world(page)).shipments.slice(0, 2).map((s) => s.id);
  await page.goto('/id/lacak');
  await page.getByLabel(/Nomor resi/).fill(`${a}, ${b}`);
  await page.getByRole('button', { name: 'Lacak', exact: true }).click();
  await expect(page).toHaveURL(/lacak\?resi=/);
  await expect(page.getByRole('heading', { name: /Hasil untuk 2 resi/ })).toBeVisible();
  await page.getByRole('link', { name: new RegExp(b) }).click();
  await expect(page).toHaveURL(new RegExp(`/lacak/${b}$`));
});

test('delivered tracking page shows masked name and signature', async ({ page }) => {
  await page.goto('/id/');
  const s = (await world(page)).shipments.filter((x) => x.status === 'delivered').at(-1)!;
  await page.goto(`/id/lacak/${s.id}`);
  await expect(page.getByRole('heading', { name: 'Bukti serah terima' })).toBeVisible();
  await expect(page.getByRole('img', { name: 'Tanda tangan penerima' })).toBeVisible();
  await expect(page.locator('main')).not.toContainText(s.receiver.name);
  await expect(page.locator('main')).toContainText('*');
  await expect(page).toHaveTitle(new RegExp(s.id));
});

test('rate calculator reacts to input and explains unavailable same-day', async ({ page }) => {
  await page.goto('/id/tarif');
  const regular = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Reguler' }) });
  const price = async () => (await regular.locator('p.text-3xl').innerText()).replace(/\D/g, '');
  const before = await price();
  await page.getByLabel('Berat aktual (kg)').fill('9');
  expect(await price()).not.toBe(before);
  const cheap = Number(await price());
  await page.getByLabel(/Nilai COD/).fill('500000');
  expect(Number(await price())).toBeGreaterThan(cheap);
  await expect(page.getByText('Sameday hanya melayani pengiriman dalam satu kota')).toBeVisible();
  await page.getByLabel('Tujuan').selectOption('JKT');
  await expect(page.getByText('Sameday hanya melayani')).toHaveCount(0);
  await page.getByLabel('Berat aktual (kg)').fill('');
  await expect(page.getByText('Isi berat antara 0,1 dan 1.000 kg.').first()).toBeVisible();
});

test('coverage matrix and row highlight', async ({ page }) => {
  await page.goto('/id/jangkauan');
  const matrix = page.getByRole('table', { name: /Zona dan estimasi hari/ });
  await expect(matrix.locator('tbody tr')).toHaveCount(10);
  await expect(matrix.locator('td').first()).toContainText('Z0');
  await matrix.getByRole('button', { name: 'Medan' }).focus();
  await expect(matrix.locator('tbody tr', { hasText: 'Medan' }).first()).toHaveClass(/bg-accent-soft/);
});

test('language switch updates the URL prefix', async ({ page }) => {
  await page.goto('/id/tarif');
  await page.getByRole('button', { name: 'English' }).click();
  await expect(page).toHaveURL(/\/en\/tarif/);
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Shipping rates');
});

for (const t of ['light', 'dark'] as const) {
  test.describe(`axe ${t}`, () => {
    test.beforeEach(async ({ page }) => theme(page, t));
    for (const path of ['/id/', '/en/', '/id/lacak', '/id/tarif', '/id/jangkauan', '/en/tarif', '/en/jangkauan']) {
      test(`axe ${path}`, async ({ page }) => {
        await page.goto(path);
        await scan(page);
      });
    }
    for (const status of ['delivered', 'in-transit', 'out-for-delivery']) {
      test(`axe tracking ${status}`, async ({ page }) => {
        await page.goto('/id/');
        const s = await pick(page, status);
        test.skip(!s, `no ${status} shipment in this world`);
        await page.goto(`/id/lacak/${s!.id}`);
        await scan(page);
        await page.goto(`/en/lacak/${s!.id}`);
        await scan(page);
      });
    }
  });
}
