// Renders PNG icons and Open Graph images from inline SVG/HTML with Playwright's Chromium.
// Run: node scripts/make-assets.mjs   (needs: npx playwright install chromium)
import { chromium } from '@playwright/test';
import { writeFileSync } from 'node:fs';

const NAVY = '#142896';
const ORANGE = '#ff7a1a';

const mark = (size, { pad = 0, bg = true } = {}) => {
  const inner = size - pad * 2;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
    ${bg ? `<rect width="${size}" height="${size}" rx="${pad ? 0 : size / 2}" fill="${NAVY}"/>` : ''}
    <g transform="translate(${pad} ${pad}) scale(${inner / 32})">
      <path d="M10 7v17h8" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M16 11h8M18.5 16h5.5" stroke="${ORANGE}" stroke-width="2.6" stroke-linecap="round"/>
    </g></svg>`;
};

const og = (lang) => {
  const t = lang === 'id'
    ? { h: 'Kirim paket,<br>lacak sampai tujuan', s: 'Cek tarif, lacak resi di peta, konsol operator, dan aplikasi kurir dengan bukti serah terima.', tag: 'Demo portofolio · data fiktif' }
    : { h: 'Ship a parcel,<br>track it to the door', s: 'Rates, map tracking, a dispatch console and a courier app with proof of delivery.', tag: 'Portfolio demo · fictional data' };
  return `<!doctype html><html><head><meta charset="utf-8"><link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@500..800&display=swap" rel="stylesheet">
  <style>*{box-sizing:border-box;margin:0}body{width:1200px;height:630px;background:#0a124a;color:#fff;font-family:'Plus Jakarta Sans',system-ui,sans-serif;position:relative;overflow:hidden}
  .wrap{position:absolute;inset:0;padding:72px 80px;display:flex;flex-direction:column;justify-content:space-between}
  .brand{display:flex;align-items:center;gap:16px;font-size:40px;font-weight:800}
  h1{font-size:92px;line-height:1.02;font-weight:600;letter-spacing:-3px}
  p{font-size:28px;line-height:1.35;color:#c9ccd0;max-width:700px;margin-top:24px}
  .tag{display:inline-block;border:2px solid ${ORANGE};color:${ORANGE};padding:8px 18px;border-radius:999px;font-size:22px;font-weight:700}
  svg.route{position:absolute;right:-40px;top:60px;opacity:.95}</style></head><body>
  <svg class="route" width="620" height="520" viewBox="0 0 620 520" fill="none">
    <path d="M60 470C180 470 200 330 300 300S470 300 500 180 560 70 580 40" stroke="${ORANGE}" stroke-width="6" stroke-dasharray="4 16" stroke-linecap="round"/>
    <circle cx="60" cy="470" r="22" fill="#fff"/><circle cx="300" cy="300" r="16" fill="#ecece6"/><circle cx="500" cy="180" r="16" fill="#ecece6"/>
    <circle cx="580" cy="40" r="30" fill="${ORANGE}"/><circle cx="580" cy="40" r="12" fill="${NAVY}"/>
  </svg>
  <div class="wrap"><div class="brand">${mark(56)}Laju</div><div><h1>${t.h}</h1><p>${t.s}</p></div><div><span class="tag">${t.tag}</span></div></div></body></html>`;
};

const browser = await chromium.launch();
const shot = async (html, w, h, file, opts = {}) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.setContent(html, { waitUntil: 'networkidle' });
  await page.screenshot({ path: file, omitBackground: !!opts.transparent });
  await page.close();
};
const icon = (svg, size) => `<html><body style="margin:0;background:transparent">${svg}</body></html>`;

await shot(icon(mark(192), 192), 192, 192, 'public/icon-192.png', { transparent: true });
await shot(icon(mark(512), 512), 512, 512, 'public/icon-512.png', { transparent: true });
await shot(icon(mark(192, { pad: 38 }), 192), 192, 192, 'public/icon-maskable-192.png');
await shot(icon(mark(512, { pad: 102 }), 512), 512, 512, 'public/icon-maskable-512.png');
await shot(icon(mark(180, { pad: 0 }).replace('rx="45"', 'rx="0"'), 180), 180, 180, 'public/apple-touch-icon.png');
await shot(icon(mark(48), 48), 48, 48, 'public/favicon.png', { transparent: true });
for (const lang of ['id', 'en']) await shot(og(lang), 1200, 630, `public/og-image-${lang}.png`);
await browser.close();
writeFileSync('public/robots.txt', `User-agent: *\nAllow: /\nDisallow: /id/ops\nDisallow: /en/ops\nDisallow: /id/kurir\nDisallow: /en/kurir\nDisallow: /id/masuk\nDisallow: /en/masuk\n\nSitemap: https://laju.mujahidin.my.id/sitemap.xml\n`);
console.log('assets ok');
