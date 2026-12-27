import { Component, computed, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { startWith } from 'rxjs';
import { HUBS } from '../../core/data/hubs';
import { HubId } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { buildOffers, daysText, pickBest } from './rate-utils';

@Component({
  selector: 'app-quick-rate',
  imports: [ReactiveFormsModule, RouterLink, Icon],
  host: { class: 'block rounded-[28px] bg-brand p-6 text-brand-on sm:p-10 [&_.label]:text-current [&_.label]:opacity-80 lg:grid lg:grid-cols-[1.3fr_1fr] lg:gap-12' },
  template: `
    <div>
    <h2 class="text-3xl">{{ i18n.x('Cek ongkir cepat', 'Quick rate check') }}</h2>
    <form [formGroup]="form" class="mt-3 grid grid-cols-2 gap-3 lg:grid-cols-3" novalidate>
      <div>
        <label class="label" for="qr-from">{{ i18n.x('Asal', 'From') }}</label>
        <select id="qr-from" class="field" formControlName="from">@for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }</select>
      </div>
      <div>
        <label class="label" for="qr-to">{{ i18n.x('Tujuan', 'To') }}</label>
        <select id="qr-to" class="field" formControlName="to">@for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }</select>
      </div>
      <div class="col-span-2 lg:col-span-1">
        <label class="label" for="qr-kg">{{ i18n.x('Berat (kg)', 'Weight (kg)') }}</label>
        <input id="qr-kg" class="field" type="number" inputmode="decimal" min="0.1" max="1000" step="0.1" formControlName="weight" [attr.aria-describedby]="form.controls.weight.invalid ? 'qr-kg-err' : null" />
        @if (form.controls.weight.invalid) { <p class="err" id="qr-kg-err" role="alert">{{ i18n.x('Isi berat antara 0,1 dan 1.000 kg.', 'Enter a weight between 0.1 and 1,000 kg.') }}</p> }
      </div>
    </form>
    </div>
    <div>
    <div class="mt-4 space-y-2 lg:mt-0" aria-live="polite">
      @if (best(); as b) {
        <div class="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 text-ink">
          <div><p class="text-xs font-bold text-ok">{{ i18n.x('Termurah', 'Cheapest') }} · {{ labels.service(b.cheap.service) }}</p><p class="text-xs text-muted">{{ days(b.cheap.days) }}</p></div>
          <p class="text-lg font-bold tabular-nums">{{ i18n.idr(b.cheap.fee!.total) }}</p>
        </div>
        <div class="flex items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 text-ink">
          <div><p class="text-xs font-bold text-accent-ink">{{ i18n.x('Tercepat', 'Fastest') }} · {{ labels.service(b.fast.service) }}</p><p class="text-xs text-muted">{{ days(b.fast.days) }}</p></div>
          <p class="text-lg font-bold tabular-nums">{{ i18n.idr(b.fast.fee!.total) }}</p>
        </div>
      } @else {
        <p class="rounded-xl bg-white/10 px-3 py-3 text-sm">{{ i18n.x('Isi berat yang valid untuk melihat harga.', 'Enter a valid weight to see prices.') }}</p>
      }
    </div>
    <a routerLink="/tarif" [queryParams]="{ dari: v().from, ke: v().to, berat: v().weight }" class="mt-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-bold text-brand-on hover:underline">{{ i18n.x('Kalkulator tarif lengkap', 'Full rate calculator') }}<app-icon name="arrow-right" [size]="15" /></a>
    </div>
  `,
})
export class QuickRate {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  protected readonly hubs = HUBS;
  protected readonly form = inject(FormBuilder).nonNullable.group({
    from: ['JKT' as HubId],
    to: ['SUB' as HubId],
    weight: [2, [Validators.required, Validators.min(0.1), Validators.max(1000)]],
  });
  protected readonly v = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { initialValue: this.form.getRawValue() });
  protected readonly best = computed(() => {
    const { from, to, weight } = this.v();
    if (!from || !to || this.form.controls.weight.invalid) return null;
    const offers = buildOffers(this.store.tariffs(), { from, to, weightKg: weight!, lengthCm: 0, widthCm: 0, heightCm: 0, valueIdr: 0, insured: false, codIdr: 0 });
    const pick = pickBest(offers);
    const cheap = offers.find((o) => o.service === pick.cheapest);
    const fast = offers.find((o) => o.service === pick.fastest);
    return cheap && fast ? { cheap, fast } : null;
  });
  protected days = (d: [number, number]) => daysText(d, this.i18n.x('Tiba hari ini', 'Arrives today'), this.i18n.x('hari', 'days'));
}
