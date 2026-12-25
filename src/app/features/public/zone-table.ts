import { Component, inject, input } from '@angular/core';
import { SERVICES } from '../../core/domain/tariff';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';

const BANDS: [string, string][] = [
  ['Dalam satu kota', 'Within one city'],
  ['Sampai 400 km', 'Up to 400 km'],
  ['401 sampai 900 km', '401 to 900 km'],
  ['901 sampai 1.600 km', '901 to 1,600 km'],
  ['1.601 sampai 2.400 km', '1,601 to 2,400 km'],
  ['Di atas 2.400 km', 'Over 2,400 km'],
];

/** Price per chargeable kg by zone for every service, straight from the live tariff table. */
@Component({
  selector: 'app-zone-table',
  template: `
    <div class="overflow-x-auto rounded-2xl border border-line bg-surface" tabindex="0" role="region" [attr.aria-label]="i18n.x('Tabel tarif per kg menurut zona, dapat digulir', 'Price per kg by zone table, scrollable')">
      <table class="tbl min-w-[40rem]">
        <caption class="sr-only">{{ i18n.x('Tarif per kg menurut zona dan layanan', 'Price per kg by zone and service') }}</caption>
        <thead>
          <tr>
            <th scope="col">{{ i18n.x('Zona', 'Zone') }}</th>
            <th scope="col">{{ i18n.x('Jarak antarhub', 'Hub distance') }}</th>
            @for (s of services; track s) { <th scope="col" class="text-end">{{ labels.service(s) }}</th> }
          </tr>
        </thead>
        <tbody>
          @for (b of bands; track $index; let z = $index) {
            <tr [class.bg-accent-soft]="z === highlight()">
              <th scope="row" class="whitespace-nowrap">Z{{ z }}@if (z === highlight()) { <span class="chip-warn ms-2">{{ i18n.x('rute kamu', 'your route') }}</span> }</th>
              <td>{{ i18n.x(b[0], b[1]) }}</td>
              @for (s of services; track s) {
                <td class="text-end tabular-nums">@if (price(s, z); as p) { {{ i18n.idr(p) }} } @else { <span aria-label="tidak tersedia" class="text-muted">—</span> }</td>
              }
            </tr>
          }
        </tbody>
        <tfoot>
          <tr>
            <th scope="row" colspan="2">{{ i18n.x('Biaya dasar per kiriman', 'Base fee per shipment') }}</th>
            @for (s of services; track s) { <td class="text-end font-bold tabular-nums">{{ i18n.idr(store.tariffs()[s].base) }}</td> }
          </tr>
        </tfoot>
      </table>
    </div>
  `,
})
export class ZoneTable {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly store = inject(WorldStore);
  readonly highlight = input<number | null>(null);
  protected readonly services = SERVICES;
  protected readonly bands = BANDS;
  protected price = (s: (typeof SERVICES)[number], z: number) => this.store.tariffs()[s].perKg[z] || 0;
}
