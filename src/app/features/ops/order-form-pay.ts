import { Component, inject, input } from '@angular/core';
import { ControlContainer, FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { ServiceId } from '../../core/models/types';
import { COD_MIN } from './order-validators';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { Icon } from '../../shared/components/icon';
import { OrderField } from './order-field';
import { Offer, PromoState } from './order-form-model';

export type PayGroup = FormGroup<{
  service: FormControl<ServiceId | ''>;
  insured: FormControl<boolean>;
  valueIdr: FormControl<number | null>;
  cod: FormControl<boolean>;
  codIdr: FormControl<number | null>;
  promo: FormControl<string>;
  note: FormControl<string>;
}>;

@Component({
  selector: 'app-order-pay',
  imports: [ReactiveFormsModule, OrderField, Icon],
  viewProviders: [{ provide: ControlContainer, useFactory: () => inject(ControlContainer, { skipSelf: true }) }],
  template: `
    <div formGroupName="pay" class="space-y-6">
      <fieldset>
        <legend class="label">{{ i18n.x('Pilih layanan', 'Choose a service') }} <span aria-hidden="true">*</span></legend>
        <div class="grid gap-3 sm:grid-cols-2" role="radiogroup">
          @for (o of offers(); track o.service) {
            <label class="relative flex cursor-pointer gap-3 rounded-2xl border border-line bg-surface p-4 transition has-[:checked]:border-brand has-[:checked]:bg-brand-soft has-[:checked]:ring-2 has-[:checked]:ring-brand has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent" [class.opacity-70]="o.reason" [class.cursor-not-allowed]="o.reason">
              <input type="radio" formControlName="service" [value]="o.service" [attr.disabled]="o.reason ? '' : null" class="mt-1" [attr.aria-describedby]="'svc-' + o.service" />
              <span class="min-w-0 flex-1">
                <span class="flex items-baseline justify-between gap-2">
                  <span class="font-extrabold">{{ labels.service(o.service) }}</span>
                  @if (o.fee) { <span class="font-extrabold tabular-nums">{{ i18n.idr(o.fee.total) }}</span> }
                </span>
                <span class="mt-0.5 block text-xs text-muted">{{ labels.serviceTagline(o.service) }}</span>
                <span class="mt-2 block text-sm" [id]="'svc-' + o.service">
                  @if (o.reason) {
                    <span class="flex items-start gap-1.5 font-semibold text-bad"><app-icon name="circle-alert" [size]="15" class="mt-0.5" />{{ reasonText(o) }}</span>
                  } @else {
                    <span class="flex flex-wrap gap-x-3 text-muted"><span>{{ etaText(o) }}</span><span>{{ i18n.x('Ditagih', 'Billed') }} {{ i18n.kg(o.chargeableKg) }}</span></span>
                  }
                </span>
              </span>
            </label>
          }
        </div>
        @if (service().touched && service().errors) { <p class="err" role="alert">{{ i18n.x('Pilih salah satu layanan yang tersedia.', 'Pick one of the available services.') }}</p> }
      </fieldset>

      <section class="rounded-2xl border border-line bg-sunken p-4 text-sm" aria-labelledby="wt-h">
        <h3 id="wt-h" class="mb-2 text-sm">{{ i18n.x('Berat tertagih', 'Chargeable weight') }}</h3>
        <dl class="grid gap-x-6 gap-y-1 sm:grid-cols-3">
          <div><dt class="text-xs text-muted">{{ i18n.x('Berat aktual', 'Actual weight') }}</dt><dd class="font-bold tabular-nums">{{ i18n.kg(actualKg()) }}</dd></div>
          <div><dt class="text-xs text-muted">{{ i18n.x('Volumetrik (p × l × t ÷ 6000)', 'Volumetric (L × W × H ÷ 6000)') }}</dt><dd class="font-bold tabular-nums">{{ i18n.kg(volKg()) }}</dd></div>
          <div><dt class="text-xs text-muted">{{ i18n.x('Dipakai', 'Used') }}</dt><dd class="font-bold">{{ volKg() > actualKg() ? i18n.x('Volumetrik', 'Volumetric') : i18n.x('Aktual', 'Actual') }}, {{ i18n.x('dibulatkan ke atas', 'rounded up') }}</dd></div>
        </dl>
      </section>

      <div class="grid gap-4 sm:grid-cols-2">
        <div class="space-y-3">
          <label class="flex min-h-11 items-center gap-2.5 font-bold"><input type="checkbox" formControlName="insured" />{{ i18n.x('Asuransi pengiriman (0,2%, min. Rp2.000)', 'Shipping insurance (0.2%, min Rp2,000)') }}</label>
          @if (insured()) {
            <app-fld [label]="i18n.x('Nilai barang (Rp)', 'Declared value (Rp)')" forId="pay-value" [control]="group().controls.valueIdr">
              <input id="pay-value" class="field" type="number" min="1" step="1000" inputmode="numeric" formControlName="valueIdr" />
            </app-fld>
          }
        </div>
        <div class="space-y-3">
          <label class="flex min-h-11 items-center gap-2.5 font-bold"><input type="checkbox" formControlName="cod" />{{ i18n.x('Bayar di tempat (COD, biaya 2,5%, min. Rp2.500)', 'Cash on delivery (COD, 2.5% fee, min Rp2,500)') }}</label>
          @if (cod()) {
            <app-fld [label]="i18n.x('Nominal COD (Rp)', 'COD amount (Rp)')" forId="pay-cod" [control]="group().controls.codIdr" [hint]="i18n.x('Minimal ' + i18n.idr(codMin) + '.', 'Minimum ' + i18n.idr(codMin) + '.')">
              <input id="pay-cod" class="field" type="number" min="0" step="1000" inputmode="numeric" formControlName="codIdr" />
            </app-fld>
          }
        </div>
      </div>

      <div class="grid gap-4 sm:grid-cols-2">
        <app-fld [label]="i18n.x('Kode promo', 'Promo code')" forId="pay-promo" [control]="group().controls.promo" [required]="false" [hint]="i18n.x('Coba LAJU10 atau HEMAT15 (Reguler).', 'Try LAJU10 or HEMAT15 (Regular).')">
          <input id="pay-promo" class="field uppercase" formControlName="promo" autocomplete="off" />
        </app-fld>
        <app-fld [label]="i18n.x('Catatan internal', 'Internal note')" forId="pay-note" [control]="group().controls.note" [required]="false">
          <input id="pay-note" class="field" formControlName="note" maxlength="140" autocomplete="off" />
        </app-fld>
      </div>
      <p class="-mt-3 text-sm" role="status" aria-live="polite">
        @switch (promo().kind) {
          @case ('unknown') { <span class="font-semibold text-bad">{{ i18n.x('Kode promo tidak dikenal.', 'Unknown promo code.') }}</span> }
          @case ('wrong-service') { <span class="font-semibold text-warn">{{ i18n.x('Kode ini hanya berlaku untuk layanan Reguler.', 'This code only works with the Regular service.') }}</span> }
          @case ('ok') { <span class="font-semibold text-ok"><app-icon name="check" [size]="14" class="me-1 align-middle" />{{ promoOk() }}</span> }
        }
      </p>
    </div>
  `,
})
export class OrderPay {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  protected readonly codMin = COD_MIN;
  readonly group = input.required<PayGroup>();
  readonly offers = input.required<Offer[]>();
  readonly actualKg = input(0);
  readonly volKg = input(0);
  readonly promo = input.required<PromoState>();

  protected service = () => this.group().controls.service;
  protected insured = () => this.group().controls.insured.value;
  protected cod = () => this.group().controls.cod.value;

  protected etaText(o: Offer): string {
    const [a, b] = o.eta;
    if (o.service === 'same-day') return this.i18n.x('Tiba hari ini', 'Arrives today');
    return a === b ? this.i18n.x(`Estimasi ${b} hari`, `ETA ${b} days`) : this.i18n.x(`Estimasi ${a}–${b} hari`, `ETA ${a}–${b} days`);
  }

  protected reasonText(o: Offer): string {
    const x = this.i18n.x.bind(this.i18n);
    const max: Record<ServiceId, number> = { 'same-day': 20, express: 50, regular: 70, cargo: 1000 };
    if (o.reason === 'zone') return x('Sameday hanya untuk pengirim dan penerima di kota yang sama.', 'Same-day only works when sender and receiver are in the same city.');
    if (o.reason === 'weight') return x(`Berat tertagih ${this.i18n.kg(o.chargeableKg)} melebihi batas ${this.i18n.kg(max[o.service])} untuk layanan ini.`, `Chargeable weight ${this.i18n.kg(o.chargeableKg)} exceeds this service's ${this.i18n.kg(max[o.service])} limit.`);
    return x('Belum ada tarif untuk rute ini.', 'No tariff for this route.');
  }

  protected promoOk(): string {
    const p = this.promo();
    if (p.kind !== 'ok') return '';
    return this.i18n.x(`Kode ${p.code} aktif: diskon ${Math.round(p.rate * 100)}% (maks. ${this.i18n.idr(p.cap)}).`, `Code ${p.code} applied: ${Math.round(p.rate * 100)}% off (max ${this.i18n.idr(p.cap)}).`);
  }
}
