import { Component, computed, effect, inject, input, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { startWith } from 'rxjs';
import { HUB_BY_ID, HUBS } from '../../core/data/hubs';
import { DAY } from '../../core/domain/ops';
import { MAX_KG, MIN_CHARGE_KG, PROMOS, volumetricKg } from '../../core/domain/tariff';
import { distanceKm } from '../../core/domain/geo';
import { HubId, ServiceId } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { IconName } from '../../shared/icon-data';
import { Offer, buildOffers, daysText, pickBest } from './rate-utils';
import { ZoneTable } from './zone-table';

const ICON: Record<ServiceId, IconName> = { 'same-day': 'zap', express: 'plane', regular: 'truck', cargo: 'container' };
const HUB_IDS = new Set<string>(HUBS.map((h) => h.id));

@Component({
  selector: 'app-rates',
  imports: [ReactiveFormsModule, RouterLink, Icon, ZoneTable],
  template: `
    <section class="page py-8 sm:py-12" aria-labelledby="rates-title">
      <h1 id="rates-title" class="text-3xl sm:text-4xl">{{ i18n.x('Cek tarif pengiriman', 'Shipping rates') }}</h1>
      <p class="mt-2 max-w-2xl text-muted">{{ i18n.x('Bandingkan keempat layanan untuk paket yang sama. Harga dihitung langsung dari tabel tarif jaringan.', 'Compare all four services for the same parcel. Prices are computed live from the network tariff table.') }}</p>

      <div class="mt-8 grid gap-8 lg:grid-cols-[22rem_1fr]">
        <form [formGroup]="form" novalidate class="card card-pad h-fit space-y-4" [attr.aria-label]="i18n.x('Data paket', 'Parcel details')">
          <h2 class="text-lg">{{ i18n.x('Data paket', 'Parcel details') }}</h2>
          <div class="grid grid-cols-2 gap-3">
            <div>
              <label class="label" for="r-from">{{ i18n.x('Asal', 'Origin') }}</label>
              <select id="r-from" class="field" formControlName="from">@for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }</select>
            </div>
            <div>
              <label class="label" for="r-to">{{ i18n.x('Tujuan', 'Destination') }}</label>
              <select id="r-to" class="field" formControlName="to">@for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }</select>
            </div>
          </div>
          <div>
            <label class="label" for="r-kg">{{ i18n.x('Berat aktual (kg)', 'Actual weight (kg)') }}</label>
            <input id="r-kg" class="field" type="number" inputmode="decimal" step="0.1" formControlName="weight" [attr.aria-invalid]="bad('weight')" [attr.aria-describedby]="bad('weight') ? 'r-kg-e' : null" />
            @if (bad('weight')) { <p class="err" id="r-kg-e" role="alert">{{ i18n.x('Isi berat antara 0,1 dan 1.000 kg.', 'Enter a weight between 0.1 and 1,000 kg.') }}</p> }
          </div>
          <fieldset>
            <legend class="label">{{ i18n.x('Dimensi (cm)', 'Dimensions (cm)') }}</legend>
            <div class="grid grid-cols-3 gap-2">
              @for (d of dims; track d.c) {
                <div>
                  <label class="sr-only" [for]="'r-' + d.c">{{ i18n.x(d.id, d.en) }} (cm)</label>
                  <input [id]="'r-' + d.c" class="field" type="number" inputmode="numeric" min="1" max="300" [formControlName]="d.c" [placeholder]="i18n.x(d.id, d.en)" [attr.aria-invalid]="bad(d.c)" [attr.aria-describedby]="bad(d.c) ? 'r-dim-e' : null" />
                </div>
              }
            </div>
            @if (bad('length') || bad('width') || bad('height')) { <p class="err" id="r-dim-e" role="alert">{{ i18n.x('Setiap sisi harus antara 1 dan 300 cm.', 'Each side must be between 1 and 300 cm.') }}</p> }
          </fieldset>
          <div>
            <label class="label" for="r-val">{{ i18n.x('Nilai barang (Rp)', 'Declared value (Rp)') }}</label>
            <input id="r-val" class="field" type="number" inputmode="numeric" step="1000" formControlName="value" [attr.aria-invalid]="bad('value')" [attr.aria-describedby]="bad('value') ? 'r-val-e' : null" />
            @if (bad('value')) { <p class="err" id="r-val-e" role="alert">{{ i18n.x('Nilai barang 0 sampai Rp100.000.000.', 'Value must be between Rp0 and Rp100,000,000.') }}</p> }
          </div>
          <label class="flex min-h-11 items-center gap-2.5 text-sm font-semibold"><input type="checkbox" formControlName="insured" />{{ i18n.x('Asuransi (0,2% dari nilai, min. Rp2.000)', 'Insurance (0.2% of value, min. Rp2,000)') }}</label>
          <div>
            <label class="label" for="r-cod">{{ i18n.x('Nilai COD (Rp, 0 jika tidak)', 'COD amount (Rp, 0 if none)') }}</label>
            <input id="r-cod" class="field" type="number" inputmode="numeric" step="1000" formControlName="cod" [attr.aria-invalid]="bad('cod')" [attr.aria-describedby]="bad('cod') ? 'r-cod-e' : null" />
            @if (bad('cod')) { <p class="err" id="r-cod-e" role="alert">{{ i18n.x('COD 0 sampai Rp20.000.000.', 'COD must be between Rp0 and Rp20,000,000.') }}</p> }
          </div>
          <div>
            <label class="label" for="r-promo">{{ i18n.x('Kode promo (opsional)', 'Promo code (optional)') }}</label>
            <input id="r-promo" class="field mono uppercase" formControlName="promo" autocomplete="off" placeholder="LAJU10" [attr.aria-describedby]="'r-promo-h'" />
            <p id="r-promo-h" class="mt-1 text-xs" [class]="promoState() === 'unknown' ? 'font-semibold text-bad' : promoState() === 'ok' ? 'font-semibold text-ok' : 'text-muted'">
              @switch (promoState()) {
                @case ('ok') { {{ i18n.x('Kode dipakai. HEMAT15 hanya untuk Reguler.', 'Code applied. HEMAT15 only works on Regular.') }} }
                @case ('unknown') { {{ i18n.x('Kode tidak dikenal. Coba LAJU10 atau HEMAT15.', 'Unknown code. Try LAJU10 or HEMAT15.') }} }
                @default { {{ i18n.x('Coba LAJU10 (10%, maks. Rp20.000) atau HEMAT15 (Reguler).', 'Try LAJU10 (10%, max Rp20,000) or HEMAT15 (Regular).') }} }
              }
            </p>
          </div>
        </form>

        <div class="min-w-0 space-y-6">
          <section class="card card-pad" aria-labelledby="w-title">
            <h2 id="w-title" class="text-lg">{{ i18n.x('Berat tertagih', 'Chargeable weight') }}</h2>
            @if (calc(); as c) {
              <div class="mt-3 grid gap-3 sm:grid-cols-3">
                <div class="rounded-xl bg-sunken p-3"><p class="text-xs font-bold uppercase text-muted">{{ i18n.x('Aktual', 'Actual') }}</p><p class="text-xl font-extrabold">{{ i18n.kg(c.actual) }}</p></div>
                <div class="rounded-xl bg-sunken p-3"><p class="text-xs font-bold uppercase text-muted">{{ i18n.x('Volumetrik', 'Volumetric') }}</p><p class="text-xl font-extrabold">{{ i18n.kg(c.vol) }}</p><p class="text-xs text-muted">{{ c.l }}×{{ c.w }}×{{ c.h }} ÷ 6.000</p></div>
                <div class="rounded-xl bg-brand-soft p-3"><p class="text-xs font-bold uppercase text-brand">{{ i18n.x('Dipakai', 'Used') }}</p><p class="text-xl font-extrabold">{{ i18n.kg(c.used) }}</p><p class="text-xs text-muted">{{ c.vol > c.actual ? i18n.x('volumetrik lebih besar', 'volumetric is larger') : i18n.x('berat aktual lebih besar', 'actual weight is larger') }}</p></div>
              </div>
              <p class="mt-3 text-sm text-muted">{{ i18n.x('Yang lebih besar dibulatkan ke atas. Cargo memiliki tagihan minimum ' + minCargo + ' kg.', 'The larger one is rounded up. Cargo has a ' + minCargo + ' kg minimum charge.') }}</p>
              <p class="mt-1 text-sm font-semibold">{{ labels.hub(c.from) }} → {{ labels.hub(c.to) }}: {{ i18n.x('zona', 'zone') }} Z{{ c.zone }}, {{ c.zone === 0 ? i18n.x('dalam satu kota', 'within one city') : '≈ ' + i18n.km(c.km) }}</p>
            } @else {
              <p class="mt-3 rounded-xl bg-bad-soft px-3 py-3 text-sm font-semibold text-bad" role="status">{{ i18n.x('Perbaiki isian yang bertanda merah untuk melihat harga.', 'Fix the fields marked in red to see prices.') }}</p>
            }
          </section>

          <section aria-labelledby="cmp-title">
            <h2 id="cmp-title" class="text-lg">{{ i18n.x('Perbandingan layanan', 'Service comparison') }}</h2>
            <ul class="mt-3 grid gap-4 md:grid-cols-2" aria-live="polite">
              @for (o of offers(); track o.service) {
                <li class="card card-pad flex flex-col" [class.border-accent]="best().cheapest === o.service && o.fee">
                  <div class="flex items-start justify-between gap-2">
                    <div class="flex items-center gap-2.5">
                      <span class="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand"><app-icon [name]="icon(o.service)" [size]="20" /></span>
                      <div><h3 class="text-lg leading-tight">{{ labels.service(o.service) }}</h3><p class="text-xs text-muted">{{ labels.serviceTagline(o.service) }}</p></div>
                    </div>
                    <div class="flex flex-col items-end gap-1">
                      @if (o.fee && best().cheapest === o.service) { <span class="chip-ok">{{ i18n.x('Termurah', 'Cheapest') }}</span> }
                      @if (o.fee && best().fastest === o.service) { <span class="chip-warn">{{ i18n.x('Tercepat', 'Fastest') }}</span> }
                    </div>
                  </div>
                  @if (o.fee; as f) {
                    <p class="mt-4 text-3xl font-extrabold tabular-nums">{{ i18n.idr(f.total) }}</p>
                    <p class="mt-1 text-sm text-muted">{{ i18n.x('Estimasi', 'Estimate') }}: <strong class="text-ink">{{ eta(o) }}</strong>{{ arrival(o) }}</p>
                    <details class="mt-3 border-t border-line pt-2">
                      <summary class="flex min-h-11 cursor-pointer items-center text-sm font-bold text-brand">{{ i18n.x('Rincian biaya', 'Price breakdown') }}</summary>
                      <dl class="space-y-1.5 pb-2 text-sm">
                        <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Biaya dasar', 'Base fee') }}</dt><dd class="tabular-nums">{{ i18n.idr(f.base) }}</dd></div>
                        <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Berat', 'Weight') }} ({{ i18n.kg(f.chargeableKg) }})</dt><dd class="tabular-nums">{{ i18n.idr(f.weight) }}</dd></div>
                        @if (f.insurance) { <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Asuransi', 'Insurance') }}</dt><dd class="tabular-nums">{{ i18n.idr(f.insurance) }}</dd></div> }
                        @if (f.codFee) { <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Biaya COD', 'COD fee') }}</dt><dd class="tabular-nums">{{ i18n.idr(f.codFee) }}</dd></div> }
                        @if (f.discount) { <div class="flex justify-between text-ok"><dt>{{ i18n.x('Diskon promo', 'Promo discount') }}</dt><dd class="tabular-nums">−{{ i18n.idr(f.discount) }}</dd></div> }
                        <div class="flex justify-between border-t border-line pt-1.5 font-extrabold"><dt>Total</dt><dd class="tabular-nums">{{ i18n.idr(f.total) }}</dd></div>
                      </dl>
                    </details>
                    <a routerLink="/masuk" [queryParams]="{ untuk: 'ops', lanjut: '/ops/pesanan/baru' }" class="btn-primary mt-auto">{{ i18n.x('Buat pesanan ' + labels.service(o.service), 'Create ' + labels.service(o.service) + ' order') }}<app-icon name="arrow-right" [size]="15" /></a>
                  } @else {
                    <div class="mt-4 flex gap-2 rounded-xl bg-sunken p-3 text-sm" role="note"><app-icon name="info" [size]="18" class="mt-0.5 text-info" /><p><strong>{{ i18n.x('Tidak tersedia.', 'Not available.') }}</strong> {{ reason(o) }}</p></div>
                  }
                </li>
              }
            </ul>
          </section>
        </div>
      </div>
    </section>

    <section class="page pb-10" aria-labelledby="zone-title">
      <h2 id="zone-title" class="text-2xl">{{ i18n.x('Tabel tarif per zona', 'Price table by zone') }}</h2>
      <p class="mt-2 max-w-3xl text-sm text-muted">{{ i18n.x('Zona ditentukan dari jarak garis lurus antara hub asal dan tujuan. Harga per kg dikalikan berat tertagih, lalu ditambah biaya dasar. Sameday hanya berlaku di zona 0.', 'The zone comes from the straight-line distance between origin and destination hubs. The per-kg price is multiplied by chargeable weight, then the base fee is added. Same-day only works in zone 0.') }}</p>
      <div class="mt-4"><app-zone-table [highlight]="calc()?.zone ?? null" /></div>
      <p class="mt-3 text-xs text-muted">{{ i18n.x('Batas berat: ', 'Weight limits: ') }}{{ limits }}</p>
    </section>
  `,
})
export default class Rates {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  readonly dari = input<string>();
  readonly ke = input<string>();
  readonly berat = input<string>();

  protected readonly hubs = HUBS;
  protected readonly minCargo = MIN_CHARGE_KG.cargo;
  protected readonly limits = (Object.keys(MAX_KG) as ServiceId[]).map((s) => `${s === 'same-day' ? 'Sameday' : s[0].toUpperCase() + s.slice(1)} ${MAX_KG[s]} kg`).join(' · ');
  protected readonly dims = [
    { c: 'length' as const, id: 'Panjang', en: 'Length' },
    { c: 'width' as const, id: 'Lebar', en: 'Width' },
    { c: 'height' as const, id: 'Tinggi', en: 'Height' },
  ];
  protected readonly form = inject(FormBuilder).nonNullable.group({
    from: ['JKT' as HubId],
    to: ['SUB' as HubId],
    weight: [2, [Validators.required, Validators.min(0.1), Validators.max(1000)]],
    length: [20, [Validators.required, Validators.min(1), Validators.max(300)]],
    width: [15, [Validators.required, Validators.min(1), Validators.max(300)]],
    height: [10, [Validators.required, Validators.min(1), Validators.max(300)]],
    value: [0, [Validators.required, Validators.min(0), Validators.max(100_000_000)]],
    insured: [false],
    cod: [0, [Validators.required, Validators.min(0), Validators.max(20_000_000)]],
    promo: [''],
  });
  private readonly v = toSignal(this.form.valueChanges.pipe(startWith(this.form.getRawValue())), { initialValue: this.form.getRawValue() });

  constructor() {
    effect(() => {
      const [from, to, kg] = [this.dari(), this.ke(), Number(this.berat())];
      untracked(() => {
        if (from && HUB_IDS.has(from)) this.form.controls.from.setValue(from as HubId);
        if (to && HUB_IDS.has(to)) this.form.controls.to.setValue(to as HubId);
        if (kg > 0) this.form.controls.weight.setValue(kg);
      });
    });
  }

  protected bad(name: keyof typeof this.form.controls): 'true' | null {
    const c: AbstractControl = this.form.controls[name];
    return c.invalid && (c.touched || c.dirty) ? 'true' : null;
  }

  protected readonly promoState = computed(() => {
    const p = (this.v().promo ?? '').trim().toUpperCase();
    return !p ? 'none' : PROMOS[p] ? 'ok' : 'unknown';
  });

  /** Valid input signal, or null while the form has errors. */
  private readonly input = computed(() => {
    const v = this.v();
    if (this.form.invalid || !v.from || !v.to) return null;
    return { from: v.from, to: v.to, weightKg: v.weight!, lengthCm: v.length!, widthCm: v.width!, heightCm: v.height!, valueIdr: v.value!, insured: !!v.insured, codIdr: v.cod!, promo: v.promo };
  });

  protected readonly offers = computed<Offer[]>(() => {
    const i = this.input();
    return i ? buildOffers(this.store.tariffs(), i) : [];
  });
  protected readonly best = computed(() => pickBest(this.offers()));
  protected readonly calc = computed(() => {
    const i = this.input();
    const o = this.offers()[0];
    if (!i || !o) return null;
    const vol = volumetricKg(i.lengthCm, i.widthCm, i.heightCm);
    return { from: i.from, to: i.to, actual: i.weightKg, vol, used: Math.ceil(Math.max(i.weightKg, vol) - 1e-9), l: i.lengthCm, w: i.widthCm, h: i.heightCm, zone: o.zone, km: distanceKm(HUB_BY_ID[i.from], HUB_BY_ID[i.to]) };
  });

  protected icon = (s: ServiceId) => ICON[s];
  protected eta = (o: Offer) => daysText(o.days, this.i18n.x('Tiba hari ini', 'Arrives today'), this.i18n.x('hari', 'days'));
  protected arrival(o: Offer): string {
    if (!o.days[1]) return '';
    const now = this.store.clock();
    const a = this.i18n.shortDate(now + o.days[0] * DAY);
    const b = this.i18n.shortDate(now + o.days[1] * DAY);
    return ` (${a === b ? a : a + ' – ' + b})`;
  }

  protected reason(o: Offer): string {
    const x = this.i18n.x.bind(this.i18n);
    const c = this.calc();
    if (o.reason === 'zone') return x('Sameday hanya melayani pengiriman dalam satu kota. Pilih asal dan tujuan di kota yang sama, atau gunakan Express.', 'Same-day only serves deliveries within one city. Pick the same origin and destination, or use Express.');
    if (o.reason === 'weight') return x(`Berat tertagih ${this.i18n.kg(o.fee?.chargeableKg ?? c?.used ?? 0)} melebihi batas ${MAX_KG[o.service]} kg untuk layanan ini. Coba Cargo atau kurangi berat/dimensi.`, `Chargeable weight exceeds this service’s ${MAX_KG[o.service]} kg limit. Try Cargo or reduce weight or dimensions.`);
    return x('Layanan ini belum memiliki tarif untuk rute tersebut.', 'This service has no tariff for that route.');
  }
}
