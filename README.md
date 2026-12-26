# Laju

Platform logistik pengiriman paket antarkota (demo portofolio). Angular 22 (standalone, signals, zoneless) + Tailwind CSS 3 + Leaflet. Tanpa backend: semua data fiktif dan dihidupkan oleh simulator di browser.

Tiga area dalam satu aplikasi, datanya nyambung: tindakan kurir langsung tampak di konsol operator dan halaman lacak publik.

| Area | Rute | Isi |
|---|---|---|
| Publik | `/`, `/lacak`, `/lacak/:resi`, `/tarif`, `/jangkauan` | Lacak resi dengan peta dan bukti serah terima, kalkulator tarif, jangkauan dan matriks waktu antar hub |
| Operator | `/ops/*` | Dashboard, pesanan (filter, ekspor CSV, cetak label), pesanan baru (wizard), detail pesanan, dispatch drag-drop, peta langsung, linehaul, kurir, armada, COD, laporan, pengaturan (editor tarif) |
| Kurir | `/kurir/*` | Aplikasi ponsel: tugas hari ini, mulai perjalanan, konfirmasi jemput (pindai QR label, foto paket), bukti serah terima (tanda tangan, foto bergeotag, COD), gagal antar, setoran COD |

Masuk lewat `/masuk` (satu klik, tanpa kata sandi). Bahasa Indonesia dan Inggris (`/id/…`, `/en/…`), tema terang dan gelap.

## Menjalankan

Butuh Node `>=24` dan npm 11 (`nvm use` membaca `.nvmrc`).

```bash
npm install
npm start                          # http://localhost:4200
npm test -- --watch=false          # unit test (Vitest)
npm run e2e                        # Playwright; sekali saja: npx playwright install chromium
npm run build                      # ng build + scripts/postbuild.mjs
node scripts/serve-dist.mjs 4400   # sajikan hasil build seperti Vercel (uji SW/SEO)
```

Uji SEO dan PWA butuh build produksi: `BASE_URL=http://localhost:4400 npx playwright test e2e/pwa-seo.spec.ts`.

## Cara kerja

- **Dunia simulasi** (`core/domain`): fungsi murni `tick(world, menit)` menggerakkan pesanan masuk, dispatch otomatis, kurir, hub, manifest linehaul (truk darat, pesawat untuk Express ≥600 km), gagal antar (±11%), jadwal ulang, dan pengembalian setelah 3 percobaan. Data awal dibuat dengan menjalankan simulator 5 hari ke belakang dari seed tetap, jadi riwayatnya konsisten. Jam simulasi 1×/3×/10×/30×/jeda; malam hari (22.00–06.00 WIB) dipercepat otomatis.
- **State**: `WorldStore` (satu signal berisi seluruh dunia), disimpan berversi di `localStorage` (`laju.world.v1`). Kurir yang sedang dipakai di aplikasi kurir tidak digerakkan otomatis.
- **Resi**: `LJ` + yymmdd + urut + digit cek, jadi salah ketik terdeteksi sebelum pencarian.
- **Tarif**: berat tertagih = maks(berat, p×l×t/6000) dibulatkan ke atas; tarif per kg per layanan × zona jarak (haversine) + biaya dasar, asuransi 0,2%, biaya COD 2,5%. Tabel tarif dapat diubah di Pengaturan. Kode promo: `LAJU10`, `HEMAT15` (khusus Reguler).
- **Peta**: ubin OpenStreetMap, garis lurus antar titik (tidak ada routing jalan; geocoding diturunkan dari teks alamat).

## Struktur

```
src/app/
  core/       models/, data/ (hub, nama), domain/ (tarif, resi, status, dispatch, ops, simulasi, seed), services/ (store, i18n, labels, sesi, pwa)
  features/   public/, ops/, courier/ (tiap area punya shell + halaman)
  shared/     components/ (peta, grafik, timeline, tanda tangan, modal, …), icon-data.ts (Lucide, ISC)
e2e/          Playwright: ops-core, ops-operations, public, courier, courier-capture, pwa-seo
scripts/      postbuild.mjs (HTML per bahasa/halaman + sitemap), make-assets.mjs (ikon PNG, OG image), serve-dist.mjs
docs/superpowers/specs/   desain
```

## SEO

- `npm run build` menulis `dist/laju/browser/{id,en}/index.html` dan satu HTML statis per halaman terindeks (`/`, `/lacak`, `/tarif`, `/jangkauan`) dengan `<title>`, description, canonical, hreflang, Open Graph/Twitter per bahasa, plus `sitemap.xml`. Teks halaman terindeks ada di `src/seo-pages.json` (dipakai juga oleh rute).
- Meta dinamis per rute di `app.ts`. `/ops`, `/kurir`, `/masuk`, `/lacak/:resi`, dan 404 bertanda `noindex`; `robots.txt` juga memblokir area privat.
- JSON-LD `WebSite` dan `WebApplication` di `index.html`. OG image 1200×630 per bahasa (dibuat ulang dengan `node scripts/make-assets.mjs`).
- Domain tertulis di `src/app/app.ts`, `scripts/postbuild.mjs`, `public/robots.txt`, `public/manifest.webmanifest`.

## PWA

- `@angular/service-worker` (hanya build produksi), `ngsw-config.json`: aset ter-prefetch, ubin peta OSM dan font di-cache.
- `manifest.webmanifest`: ikon any + maskable 192/512, `start_url` `/id/?source=pwa`, empat shortcut (Lacak, Tarif, Operator, Kurir).
- Seluruh data lokal, jadi aplikasi berjalan offline (peta bisa kosong bila ubin belum ter-cache). Banner "Pasang Laju" (`beforeinstallprompt`), notifikasi versi baru (`SwUpdate`), dan penanda offline.
- Vercel: `vercel.json` mengatur fallback SPA per bahasa, cache panjang untuk berkas ber-hash, `no-cache` untuk `ngsw.json`/manifest, dan header keamanan dasar.

## Aksesibilitas

axe-core (WCAG 2.1 A/AA + best practice) dijalankan di halaman publik, operator, dan kurir dalam id/en dan terang/gelap. Drag-drop dispatch punya alternatif tombol "Tugaskan…". Dialog memakai `<dialog>` native.

## Catatan

- Pindai QR label memakai `BarcodeDetector` bawaan peramban (Chrome/Edge/Android); di peramban lain tombolnya menjelaskan hal itu dan resi tetap bisa diketik. Foto jemput dan foto bukti dikecilkan ke JPEG ≤640 px dan disimpan di `localStorage`.
- Foto bukti serah terima membawa geotag: koordinat GPS perangkat (izin lokasi diminta saat foto dipilih) beserta akurasinya. Tanpa GPS, koordinat berupa perkiraan di sekitar kota tujuan dan diberi label "simulasi". Ops melihat koordinat penuh dengan tautan ke peta; halaman lacak publik membulatkannya ke 3 desimal (~110 m).
- Peta tidak memakai routing jalan; posisi kurir bergerak lurus menuju tujuan.
- Nama, telepon, dan alamat fiktif. Ikon dari Lucide (ISC), peta © OpenStreetMap.

- Foto beranda dan header halaman publik berasal dari Unsplash (lisensi Unsplash) dan disimpan lokal sebagai WebP 480/960/1600 px di `public/photos/`. Dibuat ulang dengan `python3 scripts/fetch-photos.py` (butuh Pillow); daftar ID foto ada di skrip itu. Foto hanya ilustrasi suasana, bukan dokumentasi layanan nyata. Tiga foto (`plane-apron`, `cranes-red`, `forklift-woman`) berasal dari rawpixel (CC0) lewat Openverse.
