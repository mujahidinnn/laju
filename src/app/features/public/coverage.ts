import { Component, computed, inject, signal } from '@angular/core';
import { HUBS } from '../../core/data/hubs';
import { HUB_BY_ID } from '../../core/data/hubs';
import { distanceKm } from '../../core/domain/geo';
import { etaDays, zoneBetween } from '../../core/domain/tariff';
import { HubId } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { PageBanner } from '../../shared/components/page-banner';
import { Icon } from '../../shared/components/icon';
import { LajuMap, MapMarker } from '../../shared/components/laju-map';
import { daysText } from './rate-utils';

const AIR_KM = 600;

@Component({
  selector: 'app-coverage',
  imports: [PageBanner, Icon, LajuMap],
  template: `
        <app-page-banner photo="port-aerial" titleId="cov-title" [title]="i18n.x('Jangkauan dan hub', 'Coverage and hubs')" [text]="i18n.x('Sepuluh hub di Sumatera, Jawa, Bali, dan Sulawesi. Pilih hub di peta atau di tabel untuk menyorot barisnya.', 'Ten hubs across Sumatra, Java, Bali and Sulawesi. Pick a hub on the map or in the table to highlight its row.')" position="center 45%" />
    <section class="page py-8 sm:py-10">
      <div class="mt-6 grid gap-6 lg:grid-cols-[1.5fr_1fr]">
        <app-map class="h-[22rem] sm:h-[32rem]" [markers]="markers()" fitKey="coverage" [label]="i18n.x('Peta hub Laju', 'Laju hub map')" (picked)="pick($event)" />
        <div class="overflow-x-auto rounded-2xl border border-line bg-surface" tabindex="0" role="region" [attr.aria-label]="i18n.x('Daftar hub, dapat digulir', 'Hub list, scrollable')">
          <table class="tbl">
            <caption class="sr-only">{{ i18n.x('Daftar hub dengan jumlah kurir dan kendaraan', 'Hubs with courier and vehicle counts') }}</caption>
            <thead><tr>
              <th scope="col">{{ i18n.x('Kota', 'City') }}</th>
              <th scope="col" class="max-sm:hidden">{{ i18n.x('Provinsi', 'Province') }}</th>
              <th scope="col" class="text-end">{{ i18n.x('Kurir', 'Couriers') }}</th>
              <th scope="col" class="text-end">{{ i18n.x('Kendaraan', 'Vehicles') }}</th>
            </tr></thead>
            <tbody>
              @for (r of rows(); track r.id) {
                <tr [class.bg-accent-soft]="picked() === r.id" [attr.data-hub]="r.id">
                  <th scope="row" class="whitespace-nowrap font-bold"><button type="button" class="inline-flex min-h-9 items-center gap-1.5 rounded text-start" [attr.aria-pressed]="picked() === r.id" (click)="pick(r.id)"><app-icon name="warehouse" [size]="14" class="text-brand" />{{ r.city }}</button></th>
                  <td class="text-muted max-sm:hidden">{{ r.province }}</td>
                  <td class="text-end tabular-nums">{{ r.couriers }}</td>
                  <td class="text-end tabular-nums">{{ r.vehicles }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
      </div>
    </section>

    <section class="page pb-12" aria-labelledby="mx-title">
      <h2 id="mx-title" class="text-2xl">{{ i18n.x('Estimasi waktu tempuh antarhub', 'Estimated transit time between hubs') }}</h2>
      <p class="mt-2 max-w-3xl text-sm text-muted">{{ i18n.x('Setiap sel menampilkan zona, lalu estimasi hari untuk Reguler (R) dan Express (E). Arahkan atau fokuskan sebuah baris untuk menyorotnya.', 'Each cell shows the zone, then estimated days for Regular (R) and Express (E). Hover or focus a row to highlight it.') }}</p>

      <ul class="mt-4 grid gap-2 text-sm sm:grid-cols-2 lg:grid-cols-3" [attr.aria-label]="i18n.x('Legenda zona', 'Zone legend')">
        @for (z of legend; track z.z) { <li class="flex items-center gap-2"><span class="chip-brand w-9 justify-center">Z{{ z.z }}</span><span class="text-muted">{{ i18n.x(z.id, z.en) }}</span></li> }
        <li class="flex items-center gap-2 sm:col-span-2 lg:col-span-3"><app-icon name="plane" [size]="16" class="text-accent-ink" /><span>{{ i18n.x('Express memakai pesawat untuk jarak 600 km atau lebih (ikon pesawat pada sel). Reguler selalu lewat darat.', 'Express flies for distances of 600 km or more (plane icon on the cell). Regular always goes by road.') }}</span></li>
      </ul>

      <div class="mt-4 overflow-auto rounded-2xl border border-line bg-surface" tabindex="0" role="region" [attr.aria-label]="i18n.x('Matriks waktu tempuh antarhub, dapat digulir', 'Hub-to-hub transit time matrix, scrollable')" style="max-height: 80vh">
        <table class="tbl min-w-[56rem] text-center" (mouseleave)="active.set(null)">
          <caption class="sr-only">{{ i18n.x('Zona dan estimasi hari antar hub asal (baris) dan tujuan (kolom)', 'Zone and estimated days from origin hubs (rows) to destination hubs (columns)') }}</caption>
          <thead>
            <tr>
              <th scope="col" class="sticky start-0 top-0 z-20 bg-surface text-start">{{ i18n.x('Asal ↓ / Tujuan →', 'From ↓ / To →') }}</th>
              @for (h of hubs; track h.id) { <th scope="col" class="sticky top-0 z-10 bg-surface text-center">{{ h.city }}</th> }
            </tr>
          </thead>
          <tbody>
            @for (r of matrix(); track r.from.id) {
              <tr [class.bg-accent-soft]="active() === r.from.id || picked() === r.from.id" (mouseenter)="active.set(r.from.id)" (focusin)="active.set(r.from.id)" (focusout)="active.set(null)">
                <th scope="row" class="sticky start-0 z-10 whitespace-nowrap bg-surface text-start" [class.bg-accent-soft]="active() === r.from.id || picked() === r.from.id"><button type="button" class="min-h-9 rounded font-bold" (click)="pick(r.from.id)">{{ r.from.city }}</button></th>
                @for (c of r.cells; track c.to) {
                  <td [attr.aria-label]="c.aria" class="px-2 py-2 text-xs leading-snug">
                    @if (c.zone === 0) { <span class="font-bold text-muted">Z0</span> }
                    @else { <span class="font-bold">Z{{ c.zone }}</span> }
                    <span class="block tabular-nums">R {{ c.regular }}</span>
                    <span class="flex items-center justify-center gap-0.5 tabular-nums">E {{ c.express }}@if (c.air) { <app-icon name="plane" [size]="11" class="text-accent-ink" /> }</span>
                  </td>
                }
              </tr>
            }
          </tbody>
        </table>
      </div>
      <p class="mt-3 text-xs text-muted">{{ i18n.x('Estimasi dalam hari kerja berdasarkan janji layanan (SLA), bukan jaminan. Jarak dihitung garis lurus antar kota.', 'Estimates in days from the service promise (SLA), not a guarantee. Distances are straight-line between cities.') }}</p>
    </section>
  `,
})
export default class Coverage {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  protected readonly hubs = HUBS;
  protected readonly picked = signal<HubId | null>(null);
  protected readonly active = signal<HubId | null>(null);
  protected readonly legend = [
    { z: 0, id: 'Dalam satu kota', en: 'Within one city' },
    { z: 1, id: 'Sampai 400 km', en: 'Up to 400 km' },
    { z: 2, id: '401 sampai 900 km', en: '401 to 900 km' },
    { z: 3, id: '901 sampai 1.600 km', en: '901 to 1,600 km' },
    { z: 4, id: '1.601 sampai 2.400 km', en: '1,601 to 2,400 km' },
    { z: 5, id: 'Di atas 2.400 km', en: 'Over 2,400 km' },
  ];

  protected readonly markers = computed<MapMarker[]>(() =>
    HUBS.map((h) => ({ id: h.id, lat: h.lat, lng: h.lng, icon: 'warehouse', tone: this.picked() === h.id ? 'accent' : 'brand', pulse: this.picked() === h.id, title: `${h.city}, ${h.province}`, label: h.city })),
  );

  protected readonly rows = computed(() => {
    const couriers = this.store.couriers();
    const vehicles = this.store.vehicles();
    return HUBS.map((h) => ({ ...h, couriers: couriers.filter((c) => c.hub === h.id).length, vehicles: vehicles.filter((v) => v.hub === h.id).length }));
  });

  protected readonly matrix = computed(() => {
    const today = this.i18n.x('hari ini', 'today');
    const unit = this.i18n.x('hari', 'days');
    return HUBS.map((from) => ({
      from,
      cells: HUBS.map((to) => {
        const zone = zoneBetween(from.id, to.id);
        const reg = daysText(etaDays('regular', zone), today, '').trim();
        const exp = daysText(etaDays('express', zone), today, '').trim();
        const air = from.id !== to.id && distanceKm(HUB_BY_ID[from.id], HUB_BY_ID[to.id]) >= AIR_KM;
        return {
          to: to.id,
          zone,
          regular: reg,
          express: exp,
          air,
          aria: this.i18n.x(`${from.city} ke ${to.city}: zona ${zone}, Reguler ${reg} ${unit}, Express ${exp} ${unit}${air ? ', lewat udara' : ''}`, `${from.city} to ${to.city}: zone ${zone}, Regular ${reg} ${unit}, Express ${exp} ${unit}${air ? ', by air' : ''}`),
        };
      }),
    }));
  });

  protected pick(id: string): void {
    this.picked.update((p) => (p === id ? null : (id as HubId)));
  }
}
