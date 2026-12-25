# Laju: desain

Demo portofolio sistem logistik pengiriman paket (Angular). Semua data fiktif, tanpa backend.

## Tujuan

- Menampilkan domain yang belum ada di portofolio: logistik/TMS dengan alur status, peta, dan peran ganda.
- Menonjolkan kekuatan Angular: reactive forms bertahap, signals, RxJS, router dengan guard fungsional, CDK drag-drop, lazy route.
- Terasa hidup: simulator menggerakkan kurir, truk, dan status pengiriman tanpa campur tangan pengguna.

Bukan tujuan: auth sungguhan, backend, pembayaran nyata, notifikasi nyata, routing jalan (OSRM).
Anti-tujuan: tiga aplikasi terpisah yang datanya tidak nyambung. Tindakan kurir harus langsung terlihat di konsol operator dan halaman lacak.

## Pendekatan yang dipertimbangkan

1. Operator + lacak publik saja. Kurir hanya data, simulasi pasif.
2. **Dipilih.** Operator + lacak publik + aplikasi kurir (mobile). Bukti serah terima dibuat oleh kurir sungguhan, jadi ceritanya utuh.
3. Backend Supabase seperti keluarga "desk". Ditolak: mirip proyek yang sudah ada, lebih lama, tanpa nilai tambah untuk Angular.

## Area dan rute

Awalan bahasa `/id` atau `/en` (seperti Singgah).

| Area | Rute |
|---|---|
| Publik | `/` beranda + cek tarif ringkas, `/lacak` dan `/lacak/:resi`, `/tarif`, `/jangkauan`, `/masuk` |
| Operator `/ops` | `dashboard`, `pesanan`, `pesanan/baru`, `pesanan/:resi`, `dispatch`, `peta`, `linehaul`, `kurir`, `armada`, `cod`, `laporan`, `pengaturan` |
| Kurir `/kurir` | `tugas`, `tugas/:resi`, `ringkasan`, `profil` |

Guard fungsional: `/ops` butuh peran operator, `/kurir` butuh peran kurir; keduanya mengarah ke `/masuk` (demo: satu klik).

## Model data

- **Hub** (10 kota) dengan koordinat. **Zona** dari jarak haversine (5 pita).
- **Shipment**: resi `LJ` + yymmdd + urut 4 digit + digit cek, layanan (same-day, express, regular, cargo), pengirim/penerima, paket (berat, dimensi, nilai), biaya terurai, COD, status, riwayat peristiwa, kurir jemput/antar, percobaan, SLA, bukti serah terima, pengecualian.
- Status: `created → pickup-assigned → picked-up → at-origin-hub → in-transit → at-destination-hub → out-for-delivery → delivered`; cabang `delivery-failed → (jadwal ulang | returned)` dan `cancelled`. Satu kota: lewati `in-transit`.
- **Manifest linehaul** (hub asal → hub tujuan, moda darat/udara, kendaraan, muatan) dengan posisi truk bergerak.
- **Kurir**, **Kendaraan** (motor, van, truk), **Penyetoran COD**.
- Biaya: berat tertagih = max(aktual, volumetrik `p×l×t/6000`) dibulatkan ke atas; tarif/kg per layanan × zona + biaya dasar; asuransi 0,2% (min Rp2.000); biaya COD 2,5% (min Rp2.500). Tabel tarif dapat diubah di Pengaturan.

## Simulator

Fungsi murni `tick(world, menit)` di `core/domain/simulation.ts`, jam simulasi tersimpan di world. Satu detik nyata = `kecepatan` menit simulasi (1×, 3×, 10×, 30×, jeda; bawaan 3×). Mengerjakan: pesanan masuk acak, auto-dispatch (dengan jeda agar papan dispatch tetap berisi), pergerakan kurir dan truk, pemrosesan hub, kegagalan antar (±12%), jadwal ulang otomatis, pengembalian setelah 3 percobaan. Data awal dibuat dengan menjalankan simulator 5 hari ke belakang dari seed tetap, jadi riwayat selalu konsisten. Kurir yang sedang dipakai di aplikasi kurir tidak digerakkan otomatis.

## Teknis

- Angular 22 (standalone, signals, zoneless), Tailwind 3 dengan token warna berbasis variabel CSS (mode terang/gelap), Leaflet, CDK drag-drop, qrcode-generator.
- Node `>=24` (`engines` dan `.nvmrc`).
- State: `WorldStore` (signals), disimpan ke `localStorage` berversi.
- Bahasa: Indonesia dan Inggris, teks inline `i18n.x(id, en)`, URL berawalan bahasa.
- Peta: ubin OpenStreetMap, garis lurus antar titik (tanpa routing jalan; batas yang diketahui).

## SEO

Halaman publik (`/`, `/tarif`, `/jangkauan`, `/lacak`) terindeks; `/ops`, `/kurir`, `/masuk`, `/lacak/:resi` dan 404 `noindex`. `scripts/postbuild.mjs` membuat `dist/laju/browser/{id,en}/index.html` dengan title, description, canonical, hreflang, OG/Twitter, JSON-LD per bahasa, serta `sitemap.xml`. Meta dinamis per rute di `app.ts`. `robots.txt`, OG image 1200×630 per bahasa.

## PWA

`@angular/service-worker` (hanya build produksi), `manifest.webmanifest` (ikon any + maskable 192/512, shortcuts: Lacak paket, Dasbor operator, Aplikasi kurir, `lang`, `theme_color`), cache aset + ubin peta + font, halaman offline karena seluruh data lokal, banner "pasang aplikasi" (`beforeinstallprompt`) dan toast "versi baru tersedia" lewat `SwUpdate`.

## Pengujian dan kualitas

- Vitest: tarif, resi + digit cek, mesin status, dispatch, simulator (deterministik), seed.
- Playwright: lacak resi, buat pesanan, dispatch, alur kurir sampai POD, peralihan peran.
- axe (WCAG 2.1 AA + best practice) di semua halaman publik, operator, dan kurir, dua bahasa, dua tema.
