import { Page, expect, test } from '@playwright/test';
import { loginCourier, loginOps } from './helpers';

test.use({ viewport: { width: 390, height: 844 } });

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAYAAABytg0kAAAAFElEQVR4nGP8z8Dwn4GBgYEJRAAAMXABBQ0bwI4AAAAASUVORK5CYII=', 'base64');

async function seedPickup(page: Page): Promise<{ courierId: string; resi: string }> {
  await page.goto('/id/');
  await page.waitForFunction(() => {
    window.dispatchEvent(new Event('pagehide'));
    return !!localStorage.getItem('laju.world.v1');
  });
  const info = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    const s = w.shipments.find((x: { status: string }) => x.status === 'delivered');
    return { courierId: w.couriers[0].id as string, resi: s.id as string };
  });
  await page.addInitScript((i) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    w.settings.speed = 0;
    const c = w.couriers.find((x: { id: string }) => x.id === i.courierId);
    c.targetId = undefined;
    const s = w.shipments.find((x: { id: string }) => x.id === i.resi);
    Object.assign(s, { status: 'pickup-assigned', pod: undefined, pickupPhoto: undefined, exception: undefined, attempts: 0, codSettled: false, pickupCourierId: i.courierId, deliveryCourierId: undefined });
    s.events = [{ at: w.clock - 3_600_000, status: 'created', hub: s.sender.hub }];
    localStorage.setItem('laju.world.v1', JSON.stringify(w));
  }, info);
  return info;
}

async function openPickup(page: Page, s: { courierId: string; resi: string }) {
  await loginCourier(page, s.courierId);
  await page.getByRole('link', { name: new RegExp(s.resi) }).click();
  await page.getByRole('button', { name: 'Mulai perjalanan' }).click();
  await page.getByRole('button', { name: 'Saya sudah tiba' }).click();
}

test('pickup: scan the label QR, attach a photo, ops sees the photo', async ({ page }) => {
  const s = await seedPickup(page);
  await page.addInitScript((resi) => {
    (window as unknown as Record<string, unknown>)['BarcodeDetector'] = class {
      async detect() {
        return [{ rawValue: `https://laju.mujahidin.my.id/id/lacak/${resi}` }];
      }
    };
    navigator.mediaDevices.getUserMedia = async () => {
      const c = document.createElement('canvas');
      c.width = 64;
      c.height = 48;
      c.getContext('2d')!.fillRect(0, 0, 64, 48);
      return c.captureStream(5);
    };
  }, s.resi);
  await openPickup(page, s);

  await page.getByRole('button', { name: 'Pindai QR label' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await expect(page.getByLabel('Verifikasi nomor resi')).toHaveValue(s.resi, { timeout: 10_000 });
  await expect(page.getByRole('dialog')).toBeHidden();

  await page.locator('#pk-photo').setInputFiles({ name: 'paket.png', mimeType: 'image/png', buffer: PNG });
  await expect(page.getByAltText('Pratinjau foto')).toBeVisible();
  await page.getByRole('button', { name: 'Konfirmasi penjemputan' }).click();
  await expect(page.getByRole('heading', { name: 'Penjemputan selesai' })).toBeVisible();

  await loginOps(page);
  await page.goto(`/id/ops/pesanan/${s.resi}`);
  await expect(page.getByRole('heading', { name: 'Foto saat penjemputan' })).toBeVisible();
  await expect(page.getByAltText(new RegExp(`Foto paket ${s.resi}`))).toBeVisible();
});

test('pickup: unsupported browsers get a clear message and can still type the resi', async ({ page }) => {
  const s = await seedPickup(page);
  await page.addInitScript(() => delete (window as unknown as Record<string, unknown>)['BarcodeDetector']);
  await openPickup(page, s);
  await page.getByRole('button', { name: 'Pindai QR label' }).click();
  await expect(page.getByText('belum bisa memindai kode')).toBeVisible();
  await page.keyboard.press('Escape');
  await page.getByLabel('Verifikasi nomor resi').fill(s.resi);
  await page.getByRole('button', { name: 'Konfirmasi penjemputan' }).click();
  await expect(page.getByRole('heading', { name: 'Penjemputan selesai' })).toBeVisible();
});

async function seedDelivery(page: Page): Promise<{ courierId: string; resi: string }> {
  await page.goto('/id/');
  await page.waitForFunction(() => {
    window.dispatchEvent(new Event('pagehide'));
    return !!localStorage.getItem('laju.world.v1');
  });
  const info = await page.evaluate(() => {
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    const s = w.shipments.find((x: { status: string }) => x.status === 'delivered');
    return { courierId: w.couriers[0].id as string, resi: s.id as string };
  });
  await page.addInitScript((i) => {
    if (sessionStorage.getItem('seeded')) return;
    sessionStorage.setItem('seeded', '1');
    const w = JSON.parse(localStorage.getItem('laju.world.v1')!);
    w.settings.speed = 0;
    const c = w.couriers.find((x: { id: string }) => x.id === i.courierId);
    c.targetId = undefined;
    const s = w.shipments.find((x: { id: string }) => x.id === i.resi);
    Object.assign(s, { status: 'out-for-delivery', pod: undefined, exception: undefined, attempts: 0, codSettled: false, codIdr: 0, pickupCourierId: undefined, deliveryCourierId: i.courierId });
    s.events = [{ at: w.clock - 3_600_000, status: 'created', hub: s.sender.hub }];
    localStorage.setItem('laju.world.v1', JSON.stringify(w));
  }, info);
  return info;
}

async function deliverWithPhoto(page: Page, s: { courierId: string; resi: string }) {
  await loginCourier(page, s.courierId);
  await page.getByRole('link', { name: new RegExp(s.resi) }).click();
  await page.getByRole('button', { name: 'Mulai perjalanan' }).click();
  await page.getByRole('button', { name: 'Saya sudah tiba' }).click();
  const canvas = page.locator('app-signature-pad canvas');
  await canvas.evaluate((el) => el.scrollIntoView({ block: 'center' }));
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + 30, box.y + 40);
  await page.mouse.down();
  await page.mouse.move(box.x + 120, box.y + 30, { steps: 6 });
  await page.mouse.up();
  await page.locator('#pod-photo').setInputFiles({ name: 'bukti.png', mimeType: 'image/png', buffer: PNG });
}

test('delivery: photo carries a GPS geotag, shown in full to ops and rounded to the customer', async ({ page, context }) => {
  await context.grantPermissions(['geolocation']);
  await context.setGeolocation({ latitude: -6.2001, longitude: 106.8166, accuracy: 15 });
  const s = await seedDelivery(page);
  await deliverWithPhoto(page, s);
  await expect(page.getByText('-6.20010, 106.81660')).toBeVisible();
  await expect(page.getByText('GPS ±15 m')).toBeVisible();
  await page.getByRole('button', { name: 'Konfirmasi pengantaran' }).click();
  await expect(page.getByRole('heading', { name: 'Paket terkirim' })).toBeVisible();

  await page.goto(`/id/lacak/${s.resi}`);
  await expect(page.getByText('-6.200, 106.817')).toBeVisible();
  await expect(page.getByText('Dibulatkan ±110 m')).toBeVisible();
  await expect(page.getByText('Waktu foto')).toBeVisible();
  await expect(page.locator('app-geo-photo dt', { hasText: 'Kurir' })).toHaveCount(0);

  await loginOps(page);
  await page.goto(`/id/ops/pesanan/${s.resi}`);
  await expect(page.getByText('-6.20010, 106.81660')).toBeVisible();
  await expect(page.getByRole('link', { name: /Buka peta/ })).toHaveAttribute('href', /openstreetmap\.org.*mlat=-6\.2001/);
});

test('delivery: without GPS the geotag is a flagged estimate', async ({ page }) => {
  const s = await seedDelivery(page);
  await deliverWithPhoto(page, s);
  await expect(page.getByText('perkiraan (GPS tidak tersedia)')).toBeVisible();
  await page.getByRole('button', { name: 'Konfirmasi pengantaran' }).click();
  await expect(page.getByRole('heading', { name: 'Paket terkirim' })).toBeVisible();
  await loginOps(page);
  await page.goto(`/id/ops/pesanan/${s.resi}`);
  await expect(page.getByText('Perkiraan (simulasi)')).toBeVisible();
  await expect(page.getByText('Jarak dari alamat')).toBeVisible();
  await expect(page.locator('app-geo-photo dt', { hasText: 'Kurir' })).toBeVisible();
});
