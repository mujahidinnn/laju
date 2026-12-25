import { Component, ElementRef, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { map, startWith } from 'rxjs';
import { HubId, ParcelKind } from '../../core/models/types';
import { volumetricKg } from '../../core/domain/tariff';
import { Rng } from '../../core/domain/rng';
import { randomOrder } from '../../core/domain/simulation';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';
import { OrderField } from './order-field';
import { OrderParty } from './order-form-party';
import { OrderPay, PayGroup } from './order-form-pay';
import { OrderReview } from './order-form-review';
import { OrderValue, PARCEL_KINDS, PartyGroup, offersFor, promoState, toInput } from './order-form-model';
import { codAmount, declaredValue, numberRange, phoneId } from './order-validators';

@Component({
  selector: 'app-order-new',
  imports: [ReactiveFormsModule, RouterLink, Icon, OrderField, OrderParty, OrderPay, OrderReview],
  template: `
    <div class="mx-auto max-w-6xl space-y-5">
      <header class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <nav [attr.aria-label]="i18n.x('Remah roti', 'Breadcrumb')" class="mb-1 text-sm text-muted"><a routerLink="/ops/pesanan" class="font-semibold hover:underline">{{ i18n.x('Pesanan', 'Orders') }}</a> / {{ i18n.x('Baru', 'New') }}</nav>
          <h1 class="text-2xl sm:text-3xl">{{ i18n.x('Pesanan baru', 'New order') }}</h1>
        </div>
        <button type="button" class="btn-ghost" (click)="fillSample()"><app-icon name="sparkles" [size]="16" />{{ i18n.x('Isi dengan data contoh', 'Fill with sample data') }}</button>
      </header>

      <nav [attr.aria-label]="i18n.x('Langkah pesanan', 'Order steps')">
        <ol class="grid grid-cols-5 gap-1.5 sm:gap-3">
          @for (s of stepLabels(); track $index) {
            <li [attr.aria-current]="$index === step() ? 'step' : null" class="min-w-0">
              @if ($index < step()) {
                <button type="button" class="group w-full text-start" (click)="goTo($index)">
                  <span class="block h-1.5 rounded-full bg-ok"></span>
                  <span class="mt-1.5 flex items-center gap-1.5 text-xs font-bold text-ok sm:text-sm"><app-icon name="check" [size]="14" /><span class="truncate group-hover:underline">{{ s }}</span></span>
                </button>
              } @else {
                <span class="block h-1.5 rounded-full" [class]="$index === step() ? 'bg-brand' : 'bg-line'"></span>
                <span class="mt-1.5 block truncate text-xs font-bold sm:text-sm" [class]="$index === step() ? 'text-ink' : 'text-muted'"><span class="tabular-nums">{{ $index + 1 }}.</span> {{ s }}</span>
              }
            </li>
          }
        </ol>
      </nav>

      <div class="grid items-start gap-5 lg:grid-cols-[1fr_20rem]">
        <form [formGroup]="form" (ngSubmit)="onSubmit()" class="card card-pad" novalidate>
          <h2 #heading tabindex="-1" class="mb-4 text-xl outline-none">{{ stepLabels()[step()] }}</h2>

          @switch (step()) {
            @case (0) { <app-order-party side="sender" [group]="form.controls.sender" /> }
            @case (1) { <app-order-party side="receiver" [group]="form.controls.receiver" /> }
            @case (2) {
              <div formGroupName="parcel" class="grid gap-4 sm:grid-cols-2">
                <app-fld [label]="i18n.x('Jenis barang', 'Item type')" forId="p-kind" [control]="form.controls.parcel.controls.kind">
                  <select id="p-kind" class="field" formControlName="kind">@for (k of kinds; track k) { <option [value]="k">{{ labels.parcelKind(k) }}</option> }</select>
                </app-fld>
                <app-fld [label]="i18n.x('Isi paket', 'Contents')" forId="p-desc" [control]="form.controls.parcel.controls.description">
                  <input id="p-desc" class="field" formControlName="description" autocomplete="off" />
                </app-fld>
                <app-fld [label]="i18n.x('Berat (kg)', 'Weight (kg)')" forId="p-weight" [control]="form.controls.parcel.controls.weightKg" unit="kg" [hint]="i18n.x('0,1 sampai 1.000 kg.', '0.1 to 1,000 kg.')">
                  <input id="p-weight" class="field" type="number" step="0.1" min="0" inputmode="decimal" formControlName="weightKg" />
                </app-fld>
                <div class="grid grid-cols-3 gap-3 sm:col-span-2">
                  <app-fld [label]="i18n.x('Panjang (cm)', 'Length (cm)')" forId="p-l" [control]="form.controls.parcel.controls.lengthCm" unit="cm"><input id="p-l" class="field" type="number" min="0" inputmode="numeric" formControlName="lengthCm" /></app-fld>
                  <app-fld [label]="i18n.x('Lebar (cm)', 'Width (cm)')" forId="p-w" [control]="form.controls.parcel.controls.widthCm" unit="cm"><input id="p-w" class="field" type="number" min="0" inputmode="numeric" formControlName="widthCm" /></app-fld>
                  <app-fld [label]="i18n.x('Tinggi (cm)', 'Height (cm)')" forId="p-h" [control]="form.controls.parcel.controls.heightCm" unit="cm"><input id="p-h" class="field" type="number" min="0" inputmode="numeric" formControlName="heightCm" /></app-fld>
                </div>
                <p class="text-sm text-muted sm:col-span-2">{{ i18n.x('Dimensi 1 sampai 200 cm per sisi. Berat volumetrik: ', 'Each side 1 to 200 cm. Volumetric weight: ') }}<strong class="text-ink">{{ i18n.kg(volKg()) }}</strong></p>
              </div>
            }
            @case (3) { <app-order-pay [group]="form.controls.pay" [offers]="offers()" [actualKg]="actualKg()" [volKg]="volKg()" [promo]="promo()" /> }
            @case (4) {
              <app-order-review [value]="v()" [offer]="chosen()" (edit)="goTo($event)" />
              @if (submitError()) { <p class="err mt-3" role="alert">{{ i18n.x('Pesanan tidak dapat dibuat: tarif untuk layanan ini tidak tersedia. Periksa kembali langkah layanan.', 'The order could not be created: this service is not available. Check the service step.') }}</p> }
            }
          }

          <div class="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-line pt-4">
            <button type="button" class="btn-ghost" [disabled]="step() === 0" (click)="back()"><app-icon name="arrow-left" [size]="16" />{{ i18n.x('Kembali', 'Back') }}</button>
            @if (step() < 4) {
              <button type="submit" class="btn-primary">{{ i18n.x('Lanjut', 'Next') }}<app-icon name="arrow-right" [size]="16" /></button>
            } @else {
              <button type="submit" class="btn-accent"><app-icon name="check" [size]="16" />{{ i18n.x('Buat pesanan', 'Create order') }}</button>
            }
          </div>
        </form>

        <aside class="card card-pad lg:sticky lg:top-24" [attr.aria-label]="i18n.x('Ringkasan biaya', 'Price summary')">
          <h2 class="text-base">{{ i18n.x('Ringkasan', 'Summary') }}</h2>
          <p class="mt-2 flex items-center gap-2 text-sm font-bold">
            {{ hubName(v().sender.hub) }}<app-icon name="arrow-right" [size]="14" class="text-muted" />{{ hubName(v().receiver.hub) }}
          </p>
          <p class="text-xs text-muted">{{ i18n.kg(actualKg()) }} · {{ i18n.x('volumetrik ', 'volumetric ') }}{{ i18n.kg(volKg()) }}</p>
          @if (chosen()?.fee; as f) {
            <dl class="mt-4 space-y-1.5 text-sm">
              <div class="flex justify-between"><dt class="text-muted">{{ labels.service(chosen()!.service) }}: {{ i18n.x('biaya dasar', 'base fee') }}</dt><dd class="tabular-nums">{{ i18n.idr(f.base) }}</dd></div>
              <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Berat', 'Weight') }} ({{ i18n.kg(f.chargeableKg) }})</dt><dd class="tabular-nums">{{ i18n.idr(f.weight) }}</dd></div>
              @if (f.insurance) { <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Asuransi', 'Insurance') }}</dt><dd class="tabular-nums">{{ i18n.idr(f.insurance) }}</dd></div> }
              @if (f.codFee) { <div class="flex justify-between"><dt class="text-muted">{{ i18n.x('Biaya COD', 'COD fee') }}</dt><dd class="tabular-nums">{{ i18n.idr(f.codFee) }}</dd></div> }
              @if (f.discount) { <div class="flex justify-between text-ok"><dt>{{ i18n.x('Diskon', 'Discount') }}</dt><dd class="tabular-nums">−{{ i18n.idr(f.discount) }}</dd></div> }
              <div class="flex justify-between border-t border-line pt-2 text-base font-extrabold"><dt>Total</dt><dd class="tabular-nums" data-testid="total">{{ i18n.idr(f.total) }}</dd></div>
            </dl>
          } @else {
            <p class="mt-4 rounded-xl bg-sunken p-3 text-sm text-muted">{{ i18n.x('Pilih layanan di langkah 4 untuk melihat rincian harga.', 'Choose a service in step 4 to see the price breakdown.') }}</p>
          }
        </aside>
      </div>
    </div>
  `,
})
export default class OrderNew {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly kinds = PARCEL_KINDS;

  private party(): PartyGroup {
    return this.fb.group({
      name: ['', [Validators.required, Validators.minLength(3)]],
      phone: ['', [Validators.required, phoneId]],
      hub: this.fb.control<HubId | ''>('', Validators.required),
      address: ['', [Validators.required, Validators.minLength(6)]],
    });
  }

  protected readonly form = this.fb.group({
    sender: this.party(),
    receiver: this.party(),
    parcel: this.fb.group({
      kind: this.fb.control<ParcelKind>('general'),
      description: ['', [Validators.required, Validators.minLength(3)]],
      weightKg: this.fb.control<number | null>(null, [Validators.required, numberRange(0.1, 1000)]),
      lengthCm: this.fb.control<number | null>(null, [Validators.required, numberRange(1, 200)]),
      widthCm: this.fb.control<number | null>(null, [Validators.required, numberRange(1, 200)]),
      heightCm: this.fb.control<number | null>(null, [Validators.required, numberRange(1, 200)]),
    }),
    pay: this.fb.group({
      service: this.fb.control<'same-day' | 'express' | 'regular' | 'cargo' | ''>('', Validators.required),
      insured: this.fb.control(false),
      valueIdr: this.fb.control<number | null>(null, declaredValue()),
      cod: this.fb.control(false),
      codIdr: this.fb.control<number | null>(null, codAmount()),
      promo: '',
      note: '',
    }) satisfies PayGroup,
  });

  protected readonly step = signal(0);
  protected readonly submitError = signal(false);
  protected readonly v = toSignal(this.form.valueChanges.pipe(startWith(null), map(() => this.form.getRawValue() as OrderValue)), { requireSync: true });

  protected readonly stepLabels = computed(() => [this.i18n.x('Pengirim', 'Sender'), this.i18n.x('Penerima', 'Receiver'), this.i18n.x('Paket', 'Parcel'), this.i18n.x('Layanan dan bayar', 'Service and payment'), this.i18n.x('Tinjau', 'Review')]);
  protected readonly offers = computed(() => offersFor(this.store.tariffs(), this.v()));
  protected readonly chosen = computed(() => this.offers().find((o) => o.service === this.v().pay.service && !o.reason));
  protected readonly actualKg = computed(() => Number(this.v().parcel.weightKg) || 0);
  protected readonly volKg = computed(() => volumetricKg(Number(this.v().parcel.lengthCm) || 0, Number(this.v().parcel.widthCm) || 0, Number(this.v().parcel.heightCm) || 0));
  protected readonly promo = computed(() => promoState(this.v().pay.promo, this.v().pay.service));

  constructor() {
    const pay = this.form.controls.pay.controls;
    pay.cod.valueChanges.subscribe(() => pay.codIdr.updateValueAndValidity());
    pay.insured.valueChanges.subscribe(() => pay.valueIdr.updateValueAndValidity());
    // A service that stops being available (weight or route changed) is deselected.
    effect(() => {
      const svc = this.v().pay.service;
      if (svc && !this.offers().find((o) => o.service === svc && !o.reason)) untracked(() => pay.service.setValue(''));
    });
  }

  protected hubName = (h: HubId | '') => (h ? this.labels.hub(h) : '…');

  protected goTo(i: number): void {
    this.submitError.set(false);
    this.step.set(i);
    this.focusHeading();
  }

  protected back(): void {
    this.goTo(Math.max(0, this.step() - 1));
  }

  private groupOf(i: number) {
    return [this.form.controls.sender, this.form.controls.receiver, this.form.controls.parcel, this.form.controls.pay][i];
  }

  protected next(): void {
    const g = this.groupOf(this.step());
    if (g.invalid) {
      g.markAllAsTouched();
      setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('input.ng-invalid, select.ng-invalid, textarea.ng-invalid')?.focus());
      return;
    }
    this.goTo(this.step() + 1);
  }

  protected onSubmit(): void {
    if (this.step() < 4) return this.next();
    const input = this.form.valid ? toInput(this.v()) : null;
    const s = input ? this.store.createOrder(input) : null;
    if (!s) {
      this.submitError.set(true);
      this.toast.show(this.i18n.x('Pesanan gagal dibuat. Periksa data dan layanan.', 'The order could not be created. Check the data and service.'), 'bad');
      return;
    }
    this.toast.show(this.i18n.x(`Pesanan ${s.id} dibuat`, `Order ${s.id} created`));
    this.router.navigate(['/ops/pesanan', s.id]);
  }

  protected fillSample(): void {
    const o = randomOrder(new Rng(Date.now()));
    this.form.reset({ sender: { ...o.sender }, receiver: { ...o.receiver }, parcel: { kind: o.parcel.kind, description: o.parcel.description, weightKg: o.parcel.weightKg, lengthCm: o.parcel.lengthCm, widthCm: o.parcel.widthCm, heightCm: o.parcel.heightCm }, pay: { service: o.service, insured: o.parcel.insured, valueIdr: o.parcel.valueIdr || null, cod: o.codIdr > 0, codIdr: o.codIdr || null, promo: '', note: '' } });
    this.toast.show(this.i18n.x('Data contoh terisi. Periksa lalu lanjutkan.', 'Sample data filled in. Review it and continue.'), 'info');
  }

  private focusHeading(): void {
    setTimeout(() => this.host.nativeElement.querySelector<HTMLElement>('h2[tabindex="-1"]')?.focus());
  }
}
