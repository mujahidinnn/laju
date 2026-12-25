import { Page, expect } from '@playwright/test';

/** Pauses the simulation so assertions do not race the clock. */
export async function pauseSim(page: Page) {
  await page.evaluate(() => {
    const raw = localStorage.getItem('laju.world.v1');
    if (raw) {
      const w = JSON.parse(raw);
      w.settings.speed = 0;
      localStorage.setItem('laju.world.v1', JSON.stringify(w));
    }
  });
}

/** Opens the app once so the world is seeded, then pauses it and reloads with the paused world. */
export async function freshApp(page: Page, path = '/id/') {
  await page.goto(path);
  await page.waitForFunction(() => !!localStorage.getItem('laju.world.v1') || true);
  await page.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  await pauseSim(page);
  await page.goto(path);
}

export async function loginOps(page: Page) {
  await page.goto('/id/masuk');
  await page.getByRole('button', { name: 'Masuk sebagai operator' }).click();
  await expect(page).toHaveURL(/\/ops\/dashboard/);
}

export async function loginCourier(page: Page, courierId?: string) {
  await page.goto('/id/masuk');
  if (courierId) await page.getByLabel('Pilih kurir').selectOption(courierId);
  await page.getByRole('button', { name: 'Masuk sebagai kurir' }).click();
  await expect(page).toHaveURL(/\/kurir\/tugas/);
}
