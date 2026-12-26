import { Component, computed, inject, input, signal } from '@angular/core';
import { distanceKm } from '../../core/domain/geo';
import { GeoTag } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { fmtCoord, osmUrl } from '../../features/courier/geo-utils';
import { Icon } from './icon';

/**
 * A photo with its geotag stamped on the bottom edge and a details table below.
 * `full` is for staff (exact address, courier); public pages pass decimals=3 and leave it off.
 */
@Component({
  selector: 'app-geo-photo',
  imports: [Icon],
  host: { class: 'block' },
  template: `
    <figure class="m-0 border border-line">
      <img [src]="src()" [alt]="alt()" class="block max-h-64 w-full object-cover" (load)="loaded($event)" />
      @if (geo(); as g) {
        <figcaption class="flex flex-wrap items-center gap-x-3 gap-y-0.5 bg-ink px-3 py-1.5 text-xs text-canvas">
          <span class="flex items-center gap-1.5 font-semibold"><app-icon name="map-pin" [size]="13" /><span class="tabular-nums">{{ lat() }}, {{ lng() }}</span></span>
          <span class="text-canvas/75">{{ source() }}</span>
          <a [href]="url()" target="_blank" rel="noopener" class="ms-auto inline-flex items-center gap-1 font-semibold text-accent underline">{{ i18n.x('Buka peta', 'Open map') }}<app-icon name="external-link" [size]="12" /></a>
        </figcaption>
        <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 border-t border-line bg-surface px-3 py-2.5 text-xs">
          @for (r of rows(); track r[0]) { <dt class="text-muted">{{ r[0] }}</dt><dd class="font-semibold">{{ r[1] }}</dd> }
        </dl>
      }
    </figure>
  `,
})
export class GeoPhoto {
  protected readonly i18n = inject(I18nService);
  readonly src = input.required<string>();
  readonly alt = input.required<string>();
  readonly geo = input<GeoTag>();
  readonly decimals = input(5);
  readonly full = input(false);
  /** Sim time the photo was taken. */
  readonly at = input<number>();
  /** The delivery address point, to show how far from it the photo was taken. */
  readonly target = input<{ lat: number; lng: number }>();
  readonly place = input('');
  readonly courier = input('');
  private readonly size = signal('');

  private readonly rounded = computed(() => {
    const g = this.geo();
    const f = 10 ** this.decimals();
    return g ? { lat: Math.round(g.lat * f) / f, lng: Math.round(g.lng * f) / f } : null;
  });
  protected readonly lat = computed(() => fmtCoord(this.rounded()?.lat ?? 0, this.decimals()));
  protected readonly lng = computed(() => fmtCoord(this.rounded()?.lng ?? 0, this.decimals()));
  protected readonly url = computed(() => osmUrl(this.rounded() ?? { lat: 0, lng: 0 }));
  protected readonly source = computed(() => {
    const g = this.geo();
    return !g ? '' : g.source === 'gps' ? `GPS${g.accuracy != null ? ` ±${g.accuracy} m` : ''}` : this.i18n.x('Perkiraan (simulasi)', 'Estimate (simulated)');
  });

  protected readonly rows = computed<[string, string][]>(() => {
    const x = this.i18n.x.bind(this.i18n);
    const g = this.geo();
    const out: [string, string][] = [];
    if (this.at()) out.push([x('Waktu foto', 'Taken'), this.i18n.dateTime(this.at()!)]);
    if (this.place()) out.push([x('Lokasi tujuan', 'Destination'), this.place()]);
    const t = this.target();
    if (g && t) {
      const km = distanceKm(g, t);
      out.push([x('Jarak dari alamat', 'Distance from address'), km < 1 ? `${Math.max(1, Math.round(km * 1000))} m` : this.i18n.km(km)]);
    }
    if (g) out.push([x('Sumber lokasi', 'Location source'), g.source === 'gps' ? x('GPS perangkat kurir', "Courier's device GPS") : x('Perkiraan, GPS tidak tersedia', 'Estimate, GPS unavailable')]);
    if (this.full() && this.courier()) out.push([x('Kurir', 'Courier'), this.courier()]);
    if (this.decimals() < 5) out.push([x('Presisi publik', 'Public precision'), x('Dibulatkan ±110 m', 'Rounded ±110 m')]);
    if (this.size()) out.push([x('Foto', 'Photo'), this.size()]);
    return out;
  });

  protected loaded(e: Event): void {
    const img = e.target as HTMLImageElement;
    const kb = Math.round((this.src().length * 0.75) / 1024);
    this.size.set(`${img.naturalWidth} × ${img.naturalHeight} px · ${kb} KB`);
  }
}
