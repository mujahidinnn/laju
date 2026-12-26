import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { HUBS, HUB_BY_ID } from '../../core/data/hubs';
import { MAX_KG, MIN_CHARGE_KG, SERVICES, etaDays } from '../../core/domain/tariff';
import { ServiceId } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { IconName } from '../../shared/icon-data';
import { Reveal } from '../../shared/directives/reveal';
import { Photo, PhotoName } from '../../shared/components/photo';
import { StatCard } from '../../shared/components/stat-card';
import { QuickRate } from './quick-rate';
import { ResiSearch } from './resi-search';
import { daysText } from './rate-utils';

const SERVICE_ICON: Record<ServiceId, IconName> = { 'same-day': 'zap', express: 'plane', regular: 'truck', cargo: 'container' };

@Component({
  selector: 'app-home',
  imports: [RouterLink, Icon, Photo, Reveal, StatCard, QuickRate, ResiSearch],
  template: `
    <section class="relative overflow-hidden bg-hero text-white" aria-labelledby="hero-title">
      <div class="page grid items-center gap-12 pb-32 pt-12 sm:pt-20 lg:grid-cols-[1.05fr_0.95fr] lg:gap-10 lg:pb-40">
        <div>
          <h1 id="hero-title" class="flex flex-wrap gap-x-4 text-5xl sm:text-7xl lg:text-[5.25rem]">
            <span class="u-solid rise inline-block" style="--d: 0ms">{{ i18n.x('Kirim.', 'Send.') }}</span>
            <span class="u-dash rise inline-block" style="--d: 140ms">{{ i18n.x('Lacak.', 'Track.') }}</span>
            <span class="u-dot rise inline-block" style="--d: 280ms">{{ i18n.x('Terima.', 'Receive.') }}</span>
          </h1>
          <p class="rise mt-6 max-w-lg text-lg text-white/80" style="--d: 420ms">{{ i18n.x('Laju menghubungkan 10 kota lewat hub, truk, dan pesawat. Semua bergerak sungguhan di simulasi: lacak paketnya, lalu coba jadi operator atau kurir.', 'Laju links 10 cities through hubs, trucks and planes. Everything really moves in the simulation: track a parcel, then try being the operator or the courier.') }}</p>
          <div class="rise mt-9 max-w-xl rounded-[28px] bg-surface p-5 text-ink shadow-[0_20px_60px_rgb(0_0_0/0.35)] sm:p-6" style="--d: 560ms"><app-resi-search /></div>
          <p class="rise mt-4 text-sm text-white/70" style="--d: 700ms">{{ i18n.x('Demo portofolio, semua data fiktif.', 'Portfolio demo, all data fictional.') }}</p>
        </div>
        <div class="relative hidden pb-6 ps-10 lg:block" aria-hidden="true">
          <app-photo name="truck-road" class="kenburns rise h-[34rem] rounded-[36px]" sizes="40vw" [eager]="true" position="50% 50%" style="--d: 200ms" />
          @if (live(); as l) {
            <div class="float-a absolute start-0 top-14 w-64 rounded-3xl bg-surface p-4 text-ink shadow-[0_20px_50px_rgb(0_0_0/0.3)]">
              <p class="flex items-center gap-2 text-xs font-semibold text-muted"><span class="live-dot h-2.5 w-2.5 rounded-full bg-ok"></span>{{ i18n.x('Dalam perjalanan', 'In transit') }}</p>
              <p class="mono mt-1.5 text-sm font-bold">{{ l.id }}</p>
              <p class="mt-0.5 text-sm font-semibold">{{ l.from }} → {{ l.to }}</p>
              <div class="relative mt-3 h-1.5 rounded-full bg-sunken"><span class="trip-dot absolute -top-1.5 grid h-5 w-5 place-items-center rounded-full bg-accent text-accent-on"><app-icon name="truck" [size]="11" /></span></div>
            </div>
          }
          <div class="float-b absolute bottom-0 end-0 flex items-center gap-3 rounded-3xl bg-accent p-4 pe-6 text-accent-on shadow-[0_20px_50px_rgb(0_0_0/0.3)]">
            <span class="grid h-11 w-11 place-items-center rounded-2xl bg-white/40"><app-icon name="package-check" [size]="22" /></span>
            <span><span class="num block text-3xl leading-none">{{ i18n.num(stats().delivered) }}</span><span class="text-xs font-semibold">{{ i18n.x('paket terkirim', 'parcels delivered') }}</span></span>
          </div>
        </div>
      </div>
    </section>

    <section class="page relative -mt-16 sm:-mt-20" aria-label="{{ i18n.x('Keunggulan', 'Highlights') }}">
      <ul class="grid gap-x-6 gap-y-6 rounded-[28px] bg-surface p-6 shadow-[0_16px_50px_rgb(var(--shadow)/0.14)] sm:grid-cols-2 sm:p-8 lg:grid-cols-4">
        @for (f of features(); track f.title; let i = $index) {
          <li class="flex items-start gap-4" [reveal]="i * 90">
            <span class="grid h-12 w-12 shrink-0 place-items-center rounded-2xl" [class]="f.bg"><app-icon [name]="f.icon" [size]="22" /></span>
            <span><span class="block font-semibold">{{ f.title }}</span><span class="mt-0.5 block text-sm text-muted">{{ f.text }}</span></span>
          </li>
        }
      </ul>
    </section>

    <section class="page py-20 sm:py-24" reveal><app-quick-rate class="block" /></section>

    <section class="pb-20 sm:pb-28" aria-labelledby="services-title">
      <div class="page">
        <div class="flex flex-wrap items-end justify-between gap-4" reveal>
          <h2 id="services-title" class="max-w-xl text-4xl sm:text-5xl">{{ i18n.x('Empat layanan, satu resi', 'Four services, one tracking number') }}</h2>
          <a routerLink="/tarif" class="btn-ghost">{{ i18n.x('Bandingkan tarif', 'Compare rates') }}</a>
        </div>
        <ul class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          @for (s of services(); track s.id; let i = $index) {
            <li class="group lift flex flex-col overflow-hidden rounded-3xl" [class]="s.solid" [reveal]="i * 100">
              <app-photo [name]="s.photo" class="photo-zoom h-48" sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 100vw" />
              <div class="flex flex-1 flex-col p-6">
                <h3 class="flex items-center gap-2.5 text-2xl"><app-icon [name]="s.icon" [size]="24" />{{ labels.service(s.id) }}</h3>
                <p class="mt-2 text-sm opacity-85">{{ labels.serviceTagline(s.id) }}</p>
                <dl class="mt-6 space-y-2 border-t border-current/25 pt-4 text-sm">
                  <div class="flex justify-between gap-2"><dt class="opacity-80">{{ i18n.x('Mulai dari', 'From') }}</dt><dd class="font-bold tabular-nums">{{ i18n.idr(s.from) }}</dd></div>
                  <div class="flex justify-between gap-2"><dt class="opacity-80">{{ i18n.x('Estimasi', 'Estimate') }}</dt><dd class="font-bold">{{ s.eta }}</dd></div>
                  <div class="flex justify-between gap-2"><dt class="opacity-80">{{ i18n.x('Berat', 'Weight') }}</dt><dd class="font-bold">{{ s.min }}–{{ i18n.kg(s.max) }}</dd></div>
                </dl>
              </div>
            </li>
          }
        </ul>
      </div>
    </section>

    <section class="bg-accent py-20 text-accent-on sm:py-28" aria-labelledby="how-title">
      <div class="page">
        <h2 id="how-title" class="max-w-2xl text-4xl sm:text-5xl" reveal>{{ i18n.x('Dari pintu ke pintu dalam empat langkah', 'Door to door in four steps') }}</h2>
        <ol class="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          @for (st of steps(); track st.icon; let i = $index) {
            <li class="lift rounded-3xl bg-surface p-6 text-ink" [reveal]="i * 100">
              <span class="grid h-12 w-12 place-items-center rounded-full text-xl font-bold text-white" [class]="st.dot" aria-hidden="true">{{ i + 1 }}</span>
              <h3 class="mt-5 text-2xl">{{ st.title }}</h3>
              <p class="mt-2 text-sm text-muted">{{ st.text }}</p>
            </li>
          }
        </ol>
      </div>
    </section>

    <section class="page py-20 sm:py-28" aria-labelledby="hubs-title">
      <div class="flex flex-wrap items-end justify-between gap-4" reveal>
        <div>
          <h2 id="hubs-title" class="text-4xl sm:text-5xl">{{ i18n.x('10 hub dari Medan sampai Makassar', '10 hubs from Medan to Makassar') }}</h2>
          <p class="mt-3 max-w-xl text-muted">{{ i18n.x('Paket antarkota dikumpulkan di hub asal, naik truk atau pesawat (Express di atas 600 km), disortir di hub tujuan, lalu diantar kurir lokal.', 'Intercity parcels are gathered at the origin hub, ride a truck or plane (Express beyond 600 km), get sorted at the destination hub, then go out with a local courier.') }}</p>
        </div>
        <a routerLink="/jangkauan" class="btn-primary">{{ i18n.x('Lihat jangkauan dan waktu tempuh', 'See coverage and transit times') }}</a>
      </div>
      <ul class="mt-10 grid grid-cols-2 gap-4 md:grid-cols-4 lg:grid-cols-5">
        @for (h of hubTiles(); track h.id; let i = $index) {
          <li class="lift flex min-h-40 flex-col justify-between rounded-3xl p-5" [class]="h.solid" [reveal]="(i % 5) * 70">
            <span class="text-xs font-semibold opacity-80">{{ h.region }}</span>
            <span><span class="block text-2xl font-semibold tracking-tight">{{ h.city }}</span><span class="mt-0.5 block text-sm opacity-80">{{ h.province }}</span><span class="mt-3 block text-sm font-bold">{{ i18n.num(h.count) }} {{ i18n.x('paket', 'parcels') }}</span></span>
          </li>
        }
      </ul>
    </section>

    <section class="relative isolate overflow-hidden py-20 text-white sm:py-28" aria-labelledby="stats-title">
      <app-photo name="container-ship" class="absolute inset-0 -z-20" sizes="100vw" position="center 60%" />
      <div class="absolute inset-0 -z-10 bg-hero/70" aria-hidden="true"></div>
      <div class="page">
        <h2 id="stats-title" class="max-w-2xl text-4xl sm:text-5xl" reveal>{{ i18n.x('Angka dari simulasi yang sedang berjalan', 'Numbers from the running simulation') }}</h2>
        <div class="mt-10 grid grid-cols-2 gap-4 lg:grid-cols-5">
          <app-stat [solid]="true" [animate]="true" [label]="i18n.x('Paket terkirim', 'Parcels delivered')" [value]="i18n.num(stats().delivered)" tone="ok" />
          <app-stat [solid]="true" [animate]="true" [label]="i18n.x('Sedang di jalan', 'On the move')" [value]="i18n.num(stats().moving)" tone="info" />
          <app-stat [solid]="true" [animate]="true" [label]="i18n.x('Kurir bertugas', 'Couriers on duty')" [value]="i18n.num(stats().couriers)" tone="accent" />
          <app-stat [solid]="true" [animate]="true" [label]="i18n.x('Tepat waktu', 'On time')" [value]="stats().onTime + '%'" tone="ok" />
          <app-stat [solid]="true" [animate]="true" class="col-span-2 lg:col-span-1" [label]="i18n.x('Hub aktif', 'Active hubs')" [value]="hubs.length" tone="brand" />
        </div>
      </div>
    </section>

    <section class="page py-20 sm:py-28" aria-labelledby="demo-title">
      <div class="relative isolate overflow-hidden rounded-[32px] bg-hero p-8 text-white sm:p-14" reveal>
        <app-photo name="forklift-woman" class="absolute inset-0 -z-20" sizes="100vw" position="center 30%" />
        <div class="absolute inset-0 -z-10 bg-gradient-to-r from-hero via-hero/90 to-hero/60" aria-hidden="true"></div>
        <h2 id="demo-title" class="max-w-xl text-4xl sm:text-5xl">{{ i18n.x('Coba demonya', 'Try the demo') }}</h2>
        <p class="mt-4 max-w-xl text-white/75">{{ i18n.x('Tanpa kata sandi. Tindakan di satu peran langsung terlihat di peran lain, termasuk di halaman lacak ini.', 'No password. What you do in one role shows up in the others, including on these tracking pages.') }}</p>
        <div class="mt-10 grid gap-4 md:grid-cols-2">
          <a routerLink="/masuk" [queryParams]="{ untuk: 'ops' }" class="group lift flex flex-col rounded-3xl bg-white p-6 text-ink">
            <span class="grid h-12 w-12 place-items-center rounded-2xl bg-brand text-brand-on"><app-icon name="layout-dashboard" [size]="24" /></span>
            <span class="mt-8 text-2xl font-semibold">{{ i18n.x('Konsol operator', 'Operator console') }}</span>
            <span class="mt-2 text-sm text-muted">{{ i18n.x('Buat pesanan, dispatch dengan drag-drop, peta langsung, COD, laporan.', 'Create orders, drag-and-drop dispatch, live map, COD, reports.') }}</span>
            <span class="mt-6 inline-flex items-center gap-1.5 text-sm font-semibold text-brand">{{ i18n.x('Masuk sebagai operator', 'Enter as operator') }}<app-icon name="arrow-right" [size]="15" class="transition-transform group-hover:translate-x-1" /></span>
          </a>
          <a routerLink="/masuk" [queryParams]="{ untuk: 'courier' }" class="group lift flex flex-col rounded-3xl bg-accent p-6 text-accent-on">
            <span class="grid h-12 w-12 place-items-center rounded-2xl bg-hero text-white"><app-icon name="smartphone" [size]="24" /></span>
            <span class="mt-8 text-2xl font-semibold">{{ i18n.x('Aplikasi kurir', 'Courier app') }}</span>
            <span class="mt-2 text-sm opacity-85">{{ i18n.x('Ambil tugas, mulai perjalanan, tanda tangan penerima, foto bukti.', 'Take tasks, start trips, capture a signature and photo proof.') }}</span>
            <span class="mt-6 inline-flex items-center gap-1.5 text-sm font-bold">{{ i18n.x('Masuk sebagai kurir', 'Enter as courier') }}<app-icon name="arrow-right" [size]="15" class="transition-transform group-hover:translate-x-1" /></span>
          </a>
        </div>
      </div>
    </section>

    <section class="page pb-24 sm:pb-32" aria-labelledby="faq-title">
      <div class="grid gap-10 lg:grid-cols-[1fr_2fr] lg:gap-16">
        <h2 id="faq-title" class="text-4xl sm:text-5xl" reveal>{{ i18n.x('Pertanyaan yang sering muncul', 'Frequently asked questions') }}</h2>
        <div class="divide-y divide-line border-y border-line" reveal="120">
          @for (f of faq(); track f.q) {
            <details class="group py-1">
              <summary class="flex min-h-14 cursor-pointer list-none items-center justify-between gap-3 py-3 text-lg font-medium [&::-webkit-details-marker]:hidden">
                {{ f.q }}<app-icon name="chevron-down" [size]="20" class="shrink-0 text-muted transition group-open:rotate-180" />
              </summary>
              <p class="max-w-2xl pb-5 text-muted">{{ f.a }}</p>
            </details>
          }
        </div>
      </div>
    </section>
  `,
})
export default class Home {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  protected readonly hubs = HUBS;
  protected readonly live = computed(() => {
    const sh = this.store.shipments().find((x) => x.status === 'in-transit');
    return sh ? { id: sh.id, from: HUB_BY_ID[sh.sender.hub].city, to: HUB_BY_ID[sh.receiver.hub].city } : null;
  });

  protected readonly features = computed(() => {
    const x = this.i18n.x.bind(this.i18n);
    return [
      { icon: 'map-pin' as IconName, bg: 'bg-brand text-brand-on', title: x('Lacak langsung', 'Live tracking'), text: x('Posisi paket di peta, diperbarui tiap detik simulasi.', 'Parcel position on the map, updated every simulated second.') },
      { icon: 'camera' as IconName, bg: 'bg-accent text-accent-on', title: x('Bukti bergeotag', 'Geotagged proof'), text: x('Tanda tangan dan foto serah terima lengkap dengan lokasi.', 'Signature and photo at handover, with location.') },
      { icon: 'banknote' as IconName, bg: 'bg-svc-regular text-svc-regular-on', title: x('COD dan asuransi', 'COD and insurance'), text: x('Tagih tunai di tujuan, lindungi barang bernilai.', 'Collect cash on delivery, protect valuable goods.') },
      { icon: 'timer' as IconName, bg: 'bg-svc-sameday text-svc-sameday-on', title: x('Estimasi jujur', 'Honest estimates'), text: x('Waktu tiba dihitung dari jarak, moda, dan jam kerja hub.', 'Arrival time from distance, mode and hub hours.') },
    ];
  });

  private static readonly REGION: Record<string, { region: string; solid: string }> = {
    MDN: { region: 'Sumatra', solid: 'bg-svc-express text-svc-express-on' },
    PLM: { region: 'Sumatra', solid: 'bg-svc-express text-svc-express-on' },
    JKT: { region: 'Jawa', solid: 'bg-brand text-brand-on' },
    BDG: { region: 'Jawa', solid: 'bg-brand text-brand-on' },
    SMG: { region: 'Jawa', solid: 'bg-brand text-brand-on' },
    YOG: { region: 'Jawa', solid: 'bg-brand text-brand-on' },
    SUB: { region: 'Jawa', solid: 'bg-brand text-brand-on' },
    MLG: { region: 'Jawa', solid: 'bg-brand text-brand-on' },
    DPS: { region: 'Bali', solid: 'bg-svc-regular text-svc-regular-on' },
    UPG: { region: 'Sulawesi', solid: 'bg-svc-sameday text-svc-sameday-on' },
  };
  protected readonly hubTiles = computed(() => {
    const counts = new Map<string, number>();
    for (const s of this.store.shipments()) for (const id of new Set([s.sender.hub, s.receiver.hub])) counts.set(id, (counts.get(id) ?? 0) + 1);
    return HUBS.map((h) => ({ id: h.id, city: h.city, province: h.province, count: counts.get(h.id) ?? 0, ...Home.REGION[h.id] }));
  });

  private static readonly SVC: Record<ServiceId, { solid: string; photo: PhotoName }> = {
    'same-day': { solid: 'bg-svc-sameday text-svc-sameday-on', photo: 'handoff' },
    express: { solid: 'bg-svc-express text-svc-express-on', photo: 'plane-apron' },
    regular: { solid: 'bg-svc-regular text-svc-regular-on', photo: 'truck-road' },
    cargo: { solid: 'bg-svc-cargo text-svc-cargo-on', photo: 'cranes-red' },
  };

  protected readonly services = computed(() =>
    SERVICES.map((id) => {
      const t = this.store.tariffs()[id];
      const zones = ([0, 1, 2, 3, 4, 5] as const).filter((z) => t.perKg[z] > 0);
      const from = Math.min(...zones.map((z) => t.base + t.perKg[z] * MIN_CHARGE_KG[id]));
      const eta: [number, number] = id === 'same-day' ? [0, 0] : [Math.min(...zones.map((z) => etaDays(id, z)[0])), Math.max(...zones.map((z) => etaDays(id, z)[1]))];
      return { id, ...Home.SVC[id], icon: SERVICE_ICON[id], from, eta: daysText(eta, this.i18n.x('Hari ini', 'Today'), this.i18n.x('hari', 'days')), min: MIN_CHARGE_KG[id], max: MAX_KG[id] };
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
      { icon: 'receipt' as IconName, dot: 'bg-brand', title: x('Pesan', 'Order'), text: x('Isi data pengirim, penerima, dan paket. Tarif dihitung dari berat tertagih, zona, asuransi, dan COD.', 'Fill in sender, receiver and parcel. The price comes from chargeable weight, zone, insurance and COD.') },
      { icon: 'bike' as IconName, dot: 'bg-svc-express', title: x('Dijemput', 'Pickup'), text: x('Dispatch menugaskan kurir terdekat yang bebannya paling ringan untuk menjemput di alamatmu.', 'Dispatch assigns the nearest, least loaded courier to collect it at your address.') },
      { icon: 'truck' as IconName, dot: 'bg-svc-regular', title: x('Hub dan linehaul', 'Hubs and linehaul'), text: x('Paket disortir di hub, dimuat ke manifest, dan berangkat lewat darat atau udara ke kota tujuan.', 'The parcel is sorted at the hub, loaded onto a manifest and sent by road or air to the destination city.') },
      { icon: 'package-check' as IconName, dot: 'bg-svc-sameday', title: x('Bukti terima', 'Proof of delivery'), text: x('Kurir lokal mengantar. Tanda tangan, nama penerima, dan foto tercatat dan tampil di halaman lacak.', 'A local courier delivers. Signature, recipient and photo are recorded and shown on the tracking page.') },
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
