import AxeBuilder from '@axe-core/playwright';
import { Page, expect, test } from '@playwright/test';
import { loginCourier } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

interface Seed {
  courierId: string;
  pickup: string;
  deliveryCod: string;
  deliveryFail: string;
}

async function flush(page: Page) {
  await page.waitForFunction(() => {
    window.dispatchEvent(new Event('pagehide'));
    return !!localStorage.getItem('laju.world.v1');
  });
}

/** Rewrites the persisted world before the app boots, once per tab: one pickup and two deliveries for one courier. */
async function seed(page: Page): Promise<Seed> {
  await page.goto('/id/');
  await flush(page);
  const info = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    const done = w.shipments.filter((s: { status: string }) => s.status === 'delivered');
    const busy = new Set<string>();
    for (const s of w.shipments) if (s.status !== 'delivered' && s.status !== 'returned' && s.status !== 'cancelled') { if (s.pickupCourierId) busy.add(s.pickupCourierId); if (s.deliveryCourierId) busy.add(s.deliveryCourierId); }
    const free = w.couriers.find((c: { id: string }) => !busy.has(c.id)) ?? w.couriers[0];
    return { courierId: free.id as string, ids: done.slice(0, 3).map((s: { id: string }) => s.id) as string[] };
  });
  await page.addInitScript((i) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    w.settings.speed = 0;
    const c = w.couriers.find((x: { id: string }) => x.id === i.courierId);
    c.codOnHand = 0;
    c.targetId = undefined;
    const make = (id: string, status: string, patch: Record<string, unknown>) => {
      const s = w.shipments.find((x: { id: string }) => x.id === id);
      Object.assign(s, { status, pod: undefined, exception: undefined, attempts: 0, codSettled: false, pickupCourierId: undefined, deliveryCourierId: undefined, ...patch });
      s.events = [{ at: w.clock - 3_600_000, status: 'created', hub: s.sender.hub }];
      s.parcel.kind = 'general';
    };
    make(i.ids[0], 'pickup-assigned', { pickupCourierId: i.courierId, codIdr: 0 });
    make(i.ids[1], 'out-for-delivery', { deliveryCourierId: i.courierId, codIdr: 150000 });
    make(i.ids[2], 'out-for-delivery', { deliveryCourierId: i.courierId, codIdr: 0 });
    localStorage.setItem('laju.world.v1', JSON.stringify(w));
  }, info);
  return { courierId: info.courierId, pickup: info.ids[0], deliveryCod: info.ids[1], deliveryFail: info.ids[2] };
}

async function axe(page: Page) {
  await page.mouse.move(0, 0); // hover styles lower contrast on purpose; scan the resting state
  await page.waitForTimeout(500);
  const run = () => new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'best-practice']).analyze();
  // the dev server may reload the page when another file changes; one retry keeps the scan honest
  const r = await run().catch(() => page.waitForTimeout(1500).then(run));
  expect(r.violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ') + ' ' + (n.any[0]?.message ?? '')).join(' | ')}`)).toEqual([]);
}

async function scribble(page: Page) {
  const canvas = page.locator('app-signature-pad canvas');
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 90, box.y + 20, { steps: 6 });
  await page.mouse.move(box.x + 150, box.y + 60, { steps: 6 });
  await page.mouse.up();
}

test('courier flow: pickup, hub drop, delivery with COD, failure, deposit', async ({ page }) => {
  page.on('console', (m) => m.type() === 'error' && console.log('C:', m.text().slice(0, 600)));
  page.on('pageerror', (e) => console.log('E:', e.message.slice(0, 600)));
  const s = await seed(page);
  await loginCourier(page, s.courierId);
  await expect(page.getByRole('heading', { name: 'Tugas hari ini', level: 1 })).toBeVisible();
  for (const id of [s.pickup, s.deliveryCod, s.deliveryFail]) await expect(page.getByRole('link', { name: new RegExp(id) })).toBeVisible();
  await expect(page.getByText('COD Rp 150.000')).toBeVisible();

  // pickup: start, arrive, wrong then right resi
  await page.getByRole('link', { name: new RegExp(s.pickup) }).click();
  await page.getByRole('button', { name: 'Mulai perjalanan' }).click();
  await expect(page.getByRole('progressbar')).toBeVisible();
  await page.getByRole('button', { name: 'Saya sudah tiba' }).click();
  await page.getByLabel('Verifikasi nomor resi').fill('LJ000000000');
  await page.getByRole('button', { name: 'Konfirmasi penjemputan' }).click();
  await expect(page.getByText('Nomor resi tidak cocok')).toBeVisible();
  await page.getByLabel('Verifikasi nomor resi').fill(s.pickup.toLowerCase());
  await page.getByRole('button', { name: 'Konfirmasi penjemputan' }).click();
  await expect(page.getByRole('heading', { name: 'Penjemputan selesai' })).toBeVisible();
  await page.getByRole('link', { name: 'Kembali ke daftar tugas' }).click();

  // drop at hub
  await expect(page.getByText('1 paket untuk disetor ke hub')).toBeVisible();
  await page.getByRole('button', { name: 'Ke hub' }).click();
  await page.getByRole('button', { name: 'Saya sudah tiba' }).click();
  await page.getByRole('button', { name: 'Setor di hub' }).click();
  await expect(page.getByText('1 paket untuk disetor ke hub')).toBeHidden();

  // delivery with COD: validation first, then a real signature
  await page.getByRole('link', { name: new RegExp(s.deliveryCod) }).click();
  await page.getByRole('button', { name: 'Mulai perjalanan' }).click();
  await page.getByRole('button', { name: 'Saya sudah tiba' }).click();
  await page.getByRole('button', { name: 'Konfirmasi pengantaran' }).click();
  await expect(page.getByText('Tanda tangan wajib diisi.')).toBeVisible();
  await expect(page.getByText('Konfirmasi uang COD sudah diterima.')).toBeVisible();
  await page.getByLabel('Hubungan dengan penerima').selectOption('family');
  await scribble(page);
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Konfirmasi pengantaran' }).click();
  await expect(page.getByRole('heading', { name: 'Paket terkirim' })).toBeVisible();

  // the customer sees the proof of delivery
  await page.goto(`/id/lacak/${s.deliveryCod}`);
  await expect(page.getByRole('heading', { name: 'Bukti serah terima' })).toBeVisible();
  await expect(page.locator('app-signature svg path')).toHaveAttribute('d', /M/);
  await page.goto('/id/kurir/tugas');

  // failed delivery
  await page.getByRole('link', { name: new RegExp(s.deliveryFail) }).click();
  await page.getByRole('button', { name: 'Mulai perjalanan' }).click();
  await page.getByRole('button', { name: 'Saya sudah tiba' }).click();
  await page.getByRole('button', { name: 'Gagal antar' }).click();
  await page.getByLabel('Alasan gagal').selectOption('absent');
  await expect(page.getByLabel('Alasan gagal').locator('option[value="no-cod-cash"]')).toHaveCount(0);
  await page.getByRole('button', { name: 'Laporkan gagal antar' }).click();
  await expect(page.getByRole('heading', { name: 'Gagal antar dilaporkan' })).toBeVisible();

  // a finished task is no longer available
  await page.goto(`/id/kurir/tugas/${s.deliveryFail}`);
  await expect(page.getByRole('heading', { name: 'Tugas tidak tersedia lagi' })).toBeVisible();

  // summary and deposit
  await page.getByRole('link', { name: 'Ringkasan' }).click();
  await expect(page.getByText('Rp 150.000').first()).toBeVisible();
  await page.getByRole('button', { name: 'Setor COD' }).click();
  await page.getByRole('button', { name: 'Ya, setor sekarang' }).click();
  await expect(page.getByText(/Setoran terakhir\s+ST-/)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Setor COD' })).toBeDisabled();

  // sign out
  await page.getByRole('link', { name: 'Profil' }).click();
  await page.getByRole('button', { name: 'Keluar' }).click();
  await expect(page).toHaveURL(/\/id\/?$/);
});

test('empty state and offline shift', async ({ page }) => {
  await page.goto('/id/');
  await flush(page);
  await page.addInitScript(() => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    w.settings.speed = 0;
    const idle = w.couriers.find((c: { id: string }) => !w.shipments.some((s: { pickupCourierId?: string; deliveryCourierId?: string; status: string }) => ['pickup-assigned', 'picked-up', 'out-for-delivery'].includes(s.status) && (s.pickupCourierId === c.id || s.deliveryCourierId === c.id)));
    idle.status = 'offline';
    localStorage.setItem('laju.world.v1', JSON.stringify(w));
    localStorage.setItem('e2e.idle', idle.id);
  });
  await page.goto('/id/');
  const id = await page.evaluate(() => localStorage.getItem('e2e.idle')!);
  await loginCourier(page, id);
  await expect(page.getByText('Menunggu dispatch…')).toBeVisible();
  await expect(page.getByRole('link', { name: '/ops/dispatch' })).toBeVisible();
  await axe(page);
});

for (const [lang, theme] of [['id', 'light'], ['en', 'dark']] as const) {
  test(`axe: all courier pages (${lang}, ${theme})`, async ({ page }) => {
    const s = await seed(page);
    await page.addInitScript((t) => localStorage.setItem('laju.theme', JSON.stringify(t)), theme);
    await page.goto(`/${lang}/masuk`);
    await page.getByLabel(lang === 'id' ? 'Pilih kurir' : 'Choose a courier').selectOption(s.courierId);
    await page.getByRole('button', { name: lang === 'id' ? 'Masuk sebagai kurir' : 'Sign in as courier' }).click();
    await expect(page).toHaveURL(/\/kurir\/tugas/);
    await expect(page.locator('app-map')).toBeVisible();
    await axe(page);
    await page.locator('a[href*="/kurir/tugas/"]').first().click();
    await expect(page.locator('h1.mono')).toBeVisible();
    await axe(page);
    await page.getByRole('button', { name: lang === 'id' ? 'Mulai perjalanan' : 'Start trip' }).click();
    await axe(page);
    await page.getByRole('button', { name: lang === 'id' ? 'Saya sudah tiba' : 'I’ve arrived' }).click();
    await axe(page);
    await page.getByRole('button', { name: lang === 'id' ? 'Konfirmasi pengantaran' : 'Confirm delivery' }).click();
    await axe(page);
    await page.goto(`/${lang}/kurir/ringkasan`);
    await axe(page);
    await page.goto(`/${lang}/kurir/profil`);
    await axe(page);
  });
}
