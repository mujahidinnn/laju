import { Component, inject, input, model, signal } from '@angular/core';
import { GeoTag } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { fmtCoord, readGps, simulatedFix } from './geo-utils';
import { ImageError, compressImage } from './image-compress';

/** Optional photo input: camera or gallery, shrunk to a small JPEG data URL. */
@Component({
  selector: 'app-photo-field',
  template: `
    <label class="label" [for]="fieldId()">{{ label() }}</label>
    <input [id]="fieldId()" type="file" accept="image/*" capture="environment" class="field file:mr-3 file:rounded-lg file:border-0 file:bg-sunken file:px-3 file:py-1.5 file:font-bold file:text-ink" (change)="pick($event)" [attr.aria-describedby]="fieldId() + '-hint'" />
    <p [id]="fieldId() + '-hint'" class="mt-1 text-xs text-muted">{{ i18n.x('Kamera ditolak atau tidak ada? Pilih dari galeri. Foto diperkecil otomatis.', 'Camera blocked or missing? Choose from the gallery. Photos are shrunk automatically.') }}</p>
    @if (busy()) { <p class="mt-1 text-sm text-muted" role="status">{{ i18n.x('Memproses foto…', 'Processing photo…') }}</p> }
    @if (error()) { <p class="err" role="alert">{{ error() }}</p> }
    @if (photo()) {
      <div class="mt-2 flex items-center gap-3">
        <img [src]="photo()" class="h-20 w-20 border border-line object-cover" [alt]="i18n.x('Pratinjau foto', 'Photo preview')" />
        <button type="button" class="btn-ghost btn-sm" (click)="clear()">{{ i18n.x('Hapus foto', 'Remove photo') }}</button>
      </div>
    }
    @if (geotag() && photo()) {
      @if (locating()) { <p class="mt-2 text-sm text-muted" role="status">{{ i18n.x('Mengambil lokasi GPS…', 'Getting GPS location…') }}</p> }
      @else if (geo(); as g) {
        <p class="mt-2 text-sm" role="status"><span class="font-semibold">{{ i18n.x('Geotag: ', 'Geotag: ') }}</span><span class="tabular-nums">{{ fmt(g.lat) }}, {{ fmt(g.lng) }}</span> <span class="text-muted">{{ g.source === 'gps' ? 'GPS' + (g.accuracy != null ? ' ±' + g.accuracy + ' m' : '') : i18n.x('perkiraan (GPS tidak tersedia)', 'estimate (GPS unavailable)') }}</span></p>
      }
    }
  `,
})
export class PhotoField {
  protected readonly i18n = inject(I18nService);
  readonly fieldId = input.required<string>();
  readonly label = input.required<string>();
  readonly photo = model('');
  /** When true, a location is captured with each photo. */
  readonly geotag = input(false);
  /** Where to place an estimate when the device gives no GPS fix. */
  readonly fallback = input<{ lat: number; lng: number }>();
  readonly seed = input('');
  readonly geo = model<GeoTag | undefined>(undefined);
  protected readonly locating = signal(false);
  protected readonly fmt = fmtCoord;
  protected readonly busy = signal(false);
  protected readonly error = signal('');

  protected async pick(e: Event): Promise<void> {
    const input = e.target as HTMLInputElement;
    const file = input.files?.[0];
    this.error.set('');
    if (!file) return;
    this.busy.set(true);
    // ask for the fix first so it reflects where the photo was taken, not where compressing finished
    const fix = this.geotag() ? readGps().catch(() => { const f = this.fallback(); return f ? simulatedFix(f, this.seed() || file.name) : undefined; }) : undefined;
    if (fix) { this.locating.set(true); this.geo.set(undefined); }
    try {
      this.photo.set(await compressImage(file));
      if (fix) this.geo.set(await fix);
    } catch (err) {
      const big = err instanceof ImageError && String(err.message) === 'size';
      this.photo.set('');
      this.geo.set(undefined);
      this.error.set(big ? this.i18n.x('Foto terlalu besar (maks. 30 MB). Pilih foto lain.', 'That photo is too large (30 MB max). Choose another.') : this.i18n.x('Foto tidak bisa dibaca. Pilih file gambar lain atau lanjut tanpa foto.', 'That photo could not be read. Choose another image or continue without one.'));
    } finally {
      this.busy.set(false);
      this.locating.set(false);
      input.value = '';
    }
  }

  protected clear(): void {
    this.photo.set('');
    this.geo.set(undefined);
  }
}
