import { Component, computed, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { checkResi, parseResiList } from '../../core/domain/resi';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { PageTitle } from '../../core/services/seo';
import { WorldStore } from '../../core/services/world.store';
import { EmptyState } from '../../shared/components/empty-state';
import { PageBanner } from '../../shared/components/page-banner';
import { Icon } from '../../shared/components/icon';
import { StatusChip } from '../../shared/components/status-chip';
import { ResiSearch } from './resi-search';
import { TrackingResult } from './tracking-result';

/** `/lacak`, `/lacak/:resi` and `/lacak?resi=a,b`: the route input carries either form. */
@Component({
  selector: 'app-tracking',
  imports: [PageBanner, RouterLink, EmptyState, Icon, StatusChip, ResiSearch, TrackingResult],
  template: `
        <app-page-banner photo="container-ship" titleId="track-title" [title]="i18n.x('Lacak paket', 'Track a parcel')" [text]="i18n.x('Status, posisi, dan bukti serah terima diperbarui langsung dari simulasi.', 'Status, position and proof of delivery update live from the simulation.')" position="center 55%" />
    <section class="page py-8 sm:py-10">
      <div class="card card-pad mt-6 max-w-3xl"><app-resi-search [initial]="list().join(', ')" [examples]="mode() !== 'multi' && !single()" /></div>
    </section>

    @switch (mode()) {
      @case ('single') {
        @if (single(); as s) {
          <app-tracking-result [shipment]="s" />
        } @else {
          <section class="page pb-10" aria-labelledby="err-title">
            <div class="card max-w-3xl">
              @if (format() === 'ok') {
                <app-empty icon="package-search" [title]="i18n.x('Resi tidak ditemukan', 'Tracking number not found')" [hint]="i18n.x('Nomor ' + list()[0] + ' berformat benar tetapi tidak ada di jaringan Laju. Periksa kembali nomor di resi atau struk, atau coba salah satu contoh.', 'Number ' + list()[0] + ' is well formed but is not in the Laju network. Check the number on your receipt, or try one of the examples.')" />
              } @else if (format() === 'checksum') {
                <app-empty icon="triangle-alert" [title]="i18n.x('Nomor resi tampaknya salah ketik', 'This number looks mistyped')" [hint]="i18n.x('Digit pengecek pada ' + list()[0] + ' tidak cocok. Periksa lagi setiap digitnya, terutama yang mirip (0 dan 8, 1 dan 7).', 'The check digit of ' + list()[0] + ' does not match. Re-check every digit, especially lookalikes (0 and 8, 1 and 7).')" />
              } @else {
                <app-empty icon="circle-alert" [title]="i18n.x('Format resi tidak dikenali', 'Unrecognised tracking number')" [hint]="i18n.x('Resi Laju diawali LJ dan diikuti 10 digit, misalnya LJ2612250017.', 'A Laju tracking number starts with LJ followed by 10 digits, for example LJ2612250017.')" />
              }
              <h2 id="err-title" class="sr-only">{{ i18n.x('Hasil pencarian', 'Search result') }}</h2>
            </div>
          </section>
        }
      }
      @case ('multi') {
        <section class="page pb-10" aria-labelledby="multi-title">
          <h2 id="multi-title" class="text-xl">{{ i18n.x('Hasil untuk ' + list().length + ' resi', 'Results for ' + list().length + ' numbers') }}</h2>
          <ul class="mt-4 grid max-w-4xl gap-3">
            @for (r of rows(); track r.id) {
              <li>
                @if (r.s; as s) {
                  <a [routerLink]="['/lacak', s.id]" class="card card-pad flex flex-wrap items-center gap-x-4 gap-y-2 hover:border-brand">
                    <span class="mono font-bold">{{ s.id }}</span>
                    <app-status-chip [status]="s.status" />
                    <span class="text-sm">{{ labels.hub(s.sender.hub) }} → {{ labels.hub(s.receiver.hub) }} · {{ labels.service(s.service) }}</span>
                    <span class="ms-auto flex items-center gap-1 text-sm text-muted">{{ eta(s) }}<app-icon name="chevron-right" [size]="16" /></span>
                  </a>
                } @else {
                  <div class="card card-pad flex flex-wrap items-center gap-3 border-dashed">
                    <span class="mono font-bold">{{ r.id }}</span>
                    <span class="chip-neutral">{{ i18n.x('Tidak ditemukan', 'Not found') }}</span>
                    <span class="text-sm text-muted">{{ i18n.x('Periksa kembali nomornya.', 'Check the number again.') }}</span>
                  </div>
                }
              </li>
            }
          </ul>
        </section>
      }
    }
  `,
})
export default class Tracking {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  private readonly title = inject(PageTitle);
  /** Path param on `/lacak/:resi`, query param (comma separated) on `/lacak?resi=`. */
  readonly resi = input<string>();

  protected readonly list = computed(() => parseResiList(this.resi() ?? ''));
  protected readonly mode = computed(() => (this.list().length > 1 ? 'multi' : this.list().length === 1 ? 'single' : 'none'));
  protected readonly format = computed(() => checkResi(this.list()[0] ?? ''));
  protected readonly single = computed(() => (this.format() === 'ok' ? this.store.shipment(this.list()[0]) : undefined));
  protected readonly rows = computed(() => this.list().map((id) => ({ id, s: checkResi(id) === 'ok' ? this.store.shipment(id) : undefined })));

  constructor() {
    effect(() => {
      const l = this.list();
      this.title.override.set(l.length === 1 ? this.i18n.x(`Lacak ${l[0]}`, `Track ${l[0]}`) : null);
    });
  }

  protected eta(s: { status: string; etaAt: number; pod?: { at: number } }): string {
    if (s.pod) return this.i18n.x('Tiba ', 'Delivered ') + this.i18n.shortDate(s.pod.at);
    if (s.status === 'returned' || s.status === 'cancelled') return '';
    return this.i18n.x('Estimasi ', 'Est. ') + this.i18n.shortDate(s.etaAt);
  }
}
