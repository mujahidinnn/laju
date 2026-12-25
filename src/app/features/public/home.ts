import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUBS } from '../../core/data/hubs';
import { MAX_KG, MIN_CHARGE_KG, SERVICES, etaDays } from '../../core/domain/tariff';
import { ServiceId } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { IconName } from '../../shared/icon-data';
import { LajuMap, MapMarker } from '../../shared/components/laju-map';
import { StatCard } from '../../shared/components/stat-card';
import { NetworkMotif } from './network-motif';
import { QuickRate } from './quick-rate';
import { ResiSearch } from './resi-search';
import { daysText } from './rate-utils';

const SERVICE_ICON: Record<ServiceId, IconName> = { 'same-day': 'zap', express: 'plane', regular: 'truck', cargo: 'container' };

@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon, LajuMap, StatCard, NetworkMotif, QuickRate, ResiSearch],
  template: `
    <section class="relative overflow-hidden border-b border-line" aria-labelledby="hero-title">
      <app-network-motif class="pointer-events-none absolute -end-24 top-4 w-[46rem] max-w-none opacity-80 lg:end-0 lg:w-[52rem]" />
      <div class="page relative grid gap-8 py-10 sm:py-14 lg:grid-cols-[1.2fr_1fr] lg:items-start lg:gap-12 lg:py-20">
        <div>
          <p class="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-extrabold uppercase tracking-wider text-accent"><app-icon name="sparkles" [size]="13" />{{ i18n.x('Demo portofolio · data fiktif', 'Portfolio demo · fictional data') }}</p>
          <h1 id="hero-title" class="mt-4 text-4xl leading-[1.05] sm:text-5xl lg:text-6xl">
            {{ i18n.x('Kirim ke mana saja,', 'Ship anywhere,') }}
            <span class="relative whitespace-nowrap text-accent">{{ i18n.x('lacak sampai depan pintu.', 'track it to the door.') }}</span>
          </h1>
          <p class="mt-4 max-w-xl text-lg text-muted">{{ i18n.x('Laju menghubungkan 10 kota lewat hub, truk, dan pesawat. Semua bergerak sungguhan di simulasi: lacak paketnya, lalu coba jadi operator atau kurir.', 'Laju links 10 cities through hubs, trucks and planes. Everything really moves in the simulation: track a parcel, then try being the operator or the courier.') }}</p>
          <div class="card card-pad mt-6 max-w-xl bg-surface/95"><app-resi-search /></div>
        </div>
        <app-quick-rate class="bg-surface/95 lg:mt-6" />
      </div>
    </section>

    <section class="page py-14" aria-labelledby="services-title">
      <p class="text-xs font-extrabold uppercase tracking-widest text-accent">{{ i18n.x('Layanan', 'Services') }}</p>
      <h2 id="services-title" class="mt-1 text-3xl">{{ i18n.x('Empat layanan, satu resi', 'Four services, one tracking number') }}</h2>
      <ul class="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        @for (s of services(); track s.id) {
          <li class="card card-pad flex flex-col">
            <span class="grid h-11 w-11 place-items-center rounded-xl bg-brand-soft text-brand"><app-icon [name]="s.icon" [size]="22" /></span>
            <h3 class="mt-4 text-xl">{{ labels.service(s.id) }}</h3>
            <p class="mt-1 text-sm text-muted">{{ labels.serviceTagline(s.id) }}</p>
            <dl class="mt-4 space-y-2 border-t border-line pt-4 text-sm">
              <div class="flex justify-between gap-2"><dt class="text-muted">{{ i18n.x('Mulai dari', 'From') }}</dt><dd class="font-extrabold tabular-nums">{{ i18n.idr(s.from) }}</dd></div>
              <div class="flex justify-between gap-2"><dt class="text-muted">{{ i18n.x('Estimasi', 'Estimate') }}</dt><dd class="font-bold">{{ s.eta }}</dd></div>
              <div class="flex justify-between gap-2"><dt class="text-muted">{{ i18n.x('Berat', 'Weight') }}</dt><dd class="font-bold">{{ s.min }}–{{ i18n.kg(s.max) }}</dd></div>
            </dl>
          </li>
        }
      </ul>
    </section>

    <section class="border-y border-line bg-surface py-14" aria-labelledby="how-title">
      <div class="page">
        <p class="text-xs font-extrabold uppercase tracking-widest text-accent">{{ i18n.x('Cara kerja', 'How it works') }}</p>
        <h2 id="how-title" class="mt-1 text-3xl">{{ i18n.x('Dari pintu ke pintu dalam empat langkah', 'Door to door in four steps') }}</h2>
        <ol class="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          @for (st of steps(); track st.icon; let i = $index) {
            <li class="relative">
              <div class="flex items-center gap-3">
                <span class="grid h-12 w-12 place-items-center rounded-full bg-brand text-brand-on"><app-icon [name]="st.icon" [size]="22" /></span>
                <span class="h-px flex-1 bg-line max-lg:hidden" [class.hidden]="i === 3" aria-hidden="true"></span>
              </div>
              <h3 class="mt-4 text-lg"><span class="text-accent">{{ i + 1 }}.</span> {{ st.title }}</h3>
              <p class="mt-1 text-sm text-muted">{{ st.text }}</p>
            </li>
          }
        </ol>
      </div>
    </section>

    <section class="page py-14" aria-labelledby="stats-title">
      <p class="text-xs font-extrabold uppercase tracking-widest text-accent">{{ i18n.x('Jaringan langsung', 'Live network') }}</p>
      <h2 id="stats-title" class="mt-1 text-3xl">{{ i18n.x('Angka dari simulasi yang sedang berjalan', 'Numbers from the running simulation') }}</h2>
      <div class="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <app-stat [label]="i18n.x('Paket terkirim', 'Parcels delivered')" [value]="i18n.num(stats().delivered)" icon="package-check" tone="ok" />
        <app-stat [label]="i18n.x('Sedang di jalan', 'On the move')" [value]="i18n.num(stats().moving)" icon="truck" tone="info" />
        <app-stat [label]="i18n.x('Kurir bertugas', 'Couriers on duty')" [value]="i18n.num(stats().couriers)" icon="bike" tone="accent" />
        <app-stat [label]="i18n.x('Tepat waktu', 'On time')" [value]="stats().onTime + '%'" icon="timer" tone="ok" />
        <app-stat class="col-span-2 lg:col-span-1" [label]="i18n.x('Hub aktif', 'Active hubs')" [value]="hubs.length" icon="warehouse" tone="brand" />
      </div>
    </section>

    <section class="page pb-14" aria-labelledby="coverage-title">
      <div class="grid items-center gap-6 lg:grid-cols-2">
        <div>
          <p class="text-xs font-extrabold uppercase tracking-widest text-accent">{{ i18n.x('Jangkauan', 'Coverage') }}</p>
          <h2 id="coverage-title" class="mt-1 text-3xl">{{ i18n.x('10 hub dari Medan sampai Makassar', '10 hubs from Medan to Makassar') }}</h2>
          <p class="mt-3 text-muted">{{ i18n.x('Paket antarkota dikumpulkan di hub asal, naik truk atau pesawat (Express di atas 600 km), disortir di hub tujuan, lalu diantar kurir lokal.', 'Intercity parcels are gathered at the origin hub, ride a truck or plane (Express beyond 600 km), get sorted at the destination hub, then go out with a local courier.') }}</p>
          <a routerLink="/jangkauan" class="btn-primary mt-5">{{ i18n.x('Lihat jangkauan dan waktu tempuh', 'See coverage and transit times') }}<app-icon name="arrow-right" [size]="16" /></a>
        </div>
        <app-map class="h-72 sm:h-96" [markers]="markers" [label]="i18n.x('Peta 10 hub Laju', 'Map of the 10 Laju hubs')" fitKey="home" />
      </div>
    </section>

    <section class="border-y border-line bg-brand-soft py-14" aria-labelledby="demo-title">
      <div class="page">
        <h2 id="demo-title" class="text-3xl">{{ i18n.x('Coba demonya', 'Try the demo') }}</h2>
        <p class="mt-2 max-w-2xl text-muted">{{ i18n.x('Tanpa kata sandi. Tindakan di satu peran langsung terlihat di peran lain, termasuk di halaman lacak ini.', 'No password. What you do in one role shows up in the others, including on these tracking pages.') }}</p>
        <div class="mt-6 grid gap-4 md:grid-cols-2">
          <a routerLink="/masuk" [queryParams]="{ untuk: 'ops' }" class="card card-pad group flex items-start gap-4 hover:border-brand">
            <span class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-brand text-brand-on"><app-icon name="layout-dashboard" [size]="22" /></span>
            <span><span class="block text-lg font-extrabold">{{ i18n.x('Konsol operator', 'Operator console') }}</span><span class="mt-1 block text-sm text-muted">{{ i18n.x('Buat pesanan, dispatch dengan drag-drop, peta langsung, COD, laporan.', 'Create orders, drag-and-drop dispatch, live map, COD, reports.') }}</span><span class="mt-2 inline-flex items-center gap-1 text-sm font-bold text-brand">{{ i18n.x('Masuk sebagai operator', 'Enter as operator') }}<app-icon name="arrow-right" [size]="15" /></span></span>
          </a>
          <a routerLink="/masuk" [queryParams]="{ untuk: 'courier' }" class="card card-pad group flex items-start gap-4 hover:border-accent">
            <span class="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent text-accent-on"><app-icon name="smartphone" [size]="22" /></span>
            <span><span class="block text-lg font-extrabold">{{ i18n.x('Aplikasi kurir', 'Courier app') }}</span><span class="mt-1 block text-sm text-muted">{{ i18n.x('Ambil tugas, mulai perjalanan, tanda tangan penerima, foto bukti.', 'Take tasks, start trips, capture a signature and photo proof.') }}</span><span class="mt-2 inline-flex items-center gap-1 text-sm font-bold text-accent">{{ i18n.x('Masuk sebagai kurir', 'Enter as courier') }}<app-icon name="arrow-right" [size]="15" /></span></span>
          </a>
        </div>
      </div>
    </section>

    <section class="page py-14" aria-labelledby="faq-title">
      <h2 id="faq-title" class="text-3xl">{{ i18n.x('Pertanyaan yang sering muncul', 'Frequently asked questions') }}</h2>
      <div class="mt-6 max-w-3xl divide-y divide-line rounded-2xl border border-line bg-surface">
        @for (f of faq(); track f.q) {
          <details class="group px-4 py-1 sm:px-5">
            <summary class="flex min-h-12 cursor-pointer list-none items-center justify-between gap-3 py-2 font-bold [&::-webkit-details-marker]:hidden">
              {{ f.q }}<app-icon name="chevron-down" [size]="18" class="text-muted transition group-open:rotate-180" />
            </summary>
            <p class="pb-4 text-sm text-muted">{{ f.a }}</p>
          </details>
        }
      </div>
    </section>
  `,
})
export default class Home {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  protected readonly hubs = HUBS;
  protected readonly markers: MapMarker[] = HUBS.map((h) => ({ id: h.id, lat: h.lat, lng: h.lng, icon: 'warehouse', tone: 'brand', title: `${h.city}, ${h.province}`, label: h.city }));

  protected readonly services = computed(() =>
    SERVICES.map((id) => {
      const t = this.store.tariffs()[id];
      const zones = ([0, 1, 2, 3, 4, 5] as const).filter((z) => t.perKg[z] > 0);
      const from = Math.min(...zones.map((z) => t.base + t.perKg[z] * MIN_CHARGE_KG[id]));
      const eta: [number, number] = id === 'same-day' ? [0, 0] : [Math.min(...zones.map((z) => etaDays(id, z)[0])), Math.max(...zones.map((z) => etaDays(id, z)[1]))];
      return { id, icon: SERVICE_ICON[id], from, eta: daysText(eta, this.i18n.x('Hari ini', 'Today'), this.i18n.x('hari', 'days')), min: MIN_CHARGE_KG[id], max: MAX_KG[id] };
    }),
  );

  protected readonly stats = computed(() => {
    let delivered = 0;
    let onTime = 0;
    let moving = 0;
    for (const s of this.store.shipments()) {
      if (s.status === 'delivered') {
        delivered++;
        if (s.pod && s.pod.at <= s.slaAt) onTime++;
      } else if (['picked-up', 'at-origin-hub', 'in-transit', 'at-destination-hub', 'out-for-delivery'].includes(s.status)) moving++;
    }
    return { delivered, moving, couriers: this.store.couriers().filter((c) => c.status !== 'offline').length, onTime: delivered ? Math.round((onTime / delivered) * 100) : 100 };
  });

  protected readonly steps = computed(() => {
    const x = this.i18n.x.bind(this.i18n);
    return [
      { icon: 'receipt' as IconName, title: x('Pesan', 'Order'), text: x('Isi data pengirim, penerima, dan paket. Tarif dihitung dari berat tertagih, zona, asuransi, dan COD.', 'Fill in sender, receiver and parcel. The price comes from chargeable weight, zone, insurance and COD.') },
      { icon: 'bike' as IconName, title: x('Dijemput', 'Pickup'), text: x('Dispatch menugaskan kurir terdekat yang bebannya paling ringan untuk menjemput di alamatmu.', 'Dispatch assigns the nearest, least loaded courier to collect it at your address.') },
      { icon: 'truck' as IconName, title: x('Hub dan linehaul', 'Hubs and linehaul'), text: x('Paket disortir di hub, dimuat ke manifest, dan berangkat lewat darat atau udara ke kota tujuan.', 'The parcel is sorted at the hub, loaded onto a manifest and sent by road or air to the destination city.') },
      { icon: 'package-check' as IconName, title: x('Bukti terima', 'Proof of delivery'), text: x('Kurir lokal mengantar. Tanda tangan, nama penerima, dan foto tercatat dan tampil di halaman lacak.', 'A local courier delivers. Signature, recipient and photo are recorded and shown on the tracking page.') },
    ];
  });

  protected readonly faq = computed(() => {
    const x = this.i18n.x.bind(this.i18n);
    return [
      { q: x('Apa itu berat volumetrik?', 'What is volumetric weight?'), a: x('Paket besar tapi ringan memakan ruang. Karena itu ongkir memakai yang lebih besar antara berat asli dan volumetrik (panjang × lebar × tinggi dalam cm, dibagi 6.000), dibulatkan ke atas.', 'Large but light parcels take up space. Pricing therefore uses the larger of actual and volumetric weight (length × width × height in cm, divided by 6,000), rounded up.') },
      { q: x('Bagaimana cara kerja COD?', 'How does COD work?'), a: x('Kurir menagih nilai barang ke penerima saat serah terima, lalu menyetorkannya ke hub. Biaya COD 2,5% dari nilai tagihan, minimal Rp2.500.', 'The courier collects the amount from the receiver at handover and deposits it at the hub. The COD fee is 2.5% of the amount, minimum Rp2,500.') },
      { q: x('Apakah paket diasuransikan?', 'Is my parcel insured?'), a: x('Asuransi bersifat pilihan: 0,2% dari nilai barang yang dideklarasikan, minimal Rp2.000. Tanpa asuransi, ganti rugi terbatas pada ongkos kirim.', 'Insurance is optional: 0.2% of the declared value, minimum Rp2,000. Without it, compensation is limited to the shipping fee.') },
      { q: x('Bagaimana jika pengantaran gagal?', 'What if delivery fails?'), a: x('Kurir mencatat alasannya, paket kembali ke hub, lalu dijadwalkan ulang otomatis. Setelah 3 percobaan, paket dikembalikan ke pengirim.', 'The courier records the reason, the parcel returns to the hub and is rescheduled automatically. After 3 attempts it is returned to the sender.') },
      { q: x('Bisakah pesanan dibatalkan?', 'Can I cancel an order?'), a: x('Bisa selama kurir belum menjemput paket (status Pesanan dibuat atau Kurir jemput ditugaskan). Setelah itu pesanan tidak dapat dibatalkan.', 'Yes, until the courier has picked the parcel up (status Order created or Pickup courier assigned). After that it cannot be cancelled.') },
      { q: x('Apa yang fiktif di sini?', 'What is fictional here?'), a: x('Semuanya. Laju adalah prototipe portofolio: tidak ada backend, pembayaran, atau paket nyata. Nama, nomor telepon, alamat, dan pergerakan kurir dibuat oleh simulator di peramban kamu.', 'Everything. Laju is a portfolio prototype: no backend, payments or real parcels. Names, phone numbers, addresses and courier movement are generated by a simulator in your browser.') },
    ];
  });
}
