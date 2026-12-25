import { Component, computed, effect, inject, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormArray, FormControl, FormGroup, NonNullableFormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { startWith } from 'rxjs';
import { HUBS } from '../../core/data/hubs';
import { DEFAULT_TARIFFS, SERVICES, quote, zoneBetween } from '../../core/domain/tariff';
import { HubId, ServiceId, TariffTable } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { ToastService } from '../../core/services/toast.service';
import { WorldStore } from '../../core/services/world.store';
import { Icon } from '../../shared/components/icon';

const wholeNumber = (c: AbstractControl): ValidationErrors | null => (Number.isInteger(c.value) ? null : { integer: true });
const ZONES = [0, 1, 2, 3, 4, 5];

type Row = FormGroup<{ base: FormControl<number>; perKg: FormArray<FormControl<number>> }>;

@Component({
  selector: 'app-tariff-editor',
  imports: [ReactiveFormsModule, Icon],
  host: { class: 'card block' },
  template: `
    <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
      <div>
        <h2 class="text-lg">{{ i18n.x('Tabel tarif', 'Tariff table') }}</h2>
        <p class="text-xs text-muted">{{ i18n.x('Rupiah. Nilai 0 berarti kombinasi layanan dan zona tidak tersedia. Sameday hanya berlaku di zona 0 (satu kota).', 'Rupiah. A value of 0 means that service and zone combination is unavailable. Same-day only applies in zone 0 (same city).') }}</p>
      </div>
      @if (changed()) { <span class="chip-warn"><app-icon name="pencil" [size]="12" />{{ i18n.x('Belum disimpan', 'Unsaved changes') }}</span> }
    </div>

    <form [formGroup]="form" (ngSubmit)="save()" novalidate>
      <div class="relative overflow-x-auto px-4 py-3" [formGroup]="services">
        <table class="tbl min-w-[40rem]">
          <caption class="sr-only">{{ i18n.x('Editor tarif per layanan dan zona', 'Tariff editor by service and zone') }}</caption>
          <thead>
            <tr>
              <th scope="col">{{ i18n.x('Layanan', 'Service') }}</th>
              <th scope="col" class="!text-end">{{ i18n.x('Biaya dasar', 'Base fee') }}</th>
              @for (z of zones; track z) { <th scope="col" class="!text-end">{{ i18n.x('Zona', 'Zone') }} {{ z }}<span class="block text-[10px] font-semibold normal-case tracking-normal">{{ zoneHint(z) }}</span></th> }
            </tr>
          </thead>
          <tbody>
            @for (s of serviceIds; track s) {
              <tr [formGroupName]="s">
                <th scope="row" class="!text-sm !normal-case !tracking-normal text-ink">{{ labels.service(s) }}<span class="block text-[11px] font-normal text-muted">{{ i18n.x('Dasar per paket, lalu per kg', 'Base per parcel, then per kg') }}</span></th>
                <td class="text-end"><input type="number" inputmode="numeric" min="0" step="100" class="field !min-h-9 w-20 px-1.5 text-end" formControlName="base" [attr.aria-label]="labels.service(s) + ' ' + i18n.x('biaya dasar', 'base fee')" [attr.aria-invalid]="row(s).controls.base.invalid" /></td>
                <ng-container formArrayName="perKg">
                  @for (z of zones; track z) {
                    <td class="text-end"><input type="number" inputmode="numeric" min="0" step="100" class="field !min-h-9 w-20 px-1.5 text-end" [formControlName]="z" [attr.aria-label]="labels.service(s) + ' ' + i18n.x('zona', 'zone') + ' ' + z + ' ' + i18n.x('per kg', 'per kg')" [attr.aria-invalid]="row(s).controls.perKg.at(z).invalid" /></td>
                  }
                </ng-container>
              </tr>
            }
          </tbody>
        </table>
        @if (form.invalid && form.touched) { <p class="err" role="alert">{{ i18n.x('Semua nilai harus bilangan bulat 0 atau lebih.', 'Every value must be a whole number, 0 or more.') }}</p> }
      </div>

      <div class="flex flex-wrap items-center justify-end gap-2 border-t border-line px-4 py-3">
        <button type="button" class="btn-ghost" [disabled]="isDefault()" (click)="restore()"><app-icon name="rotate-ccw" [size]="16" />{{ i18n.x('Kembalikan bawaan', 'Restore defaults') }}</button>
        <button type="button" class="btn-ghost" [disabled]="!changed()" (click)="discard()">{{ i18n.x('Buang perubahan', 'Discard changes') }}</button>
        <button type="submit" class="btn-primary" [disabled]="!changed() || form.invalid"><app-icon name="save" [size]="16" />{{ i18n.x('Simpan tarif', 'Save tariffs') }}</button>
      </div>
    </form>

    <div class="border-t border-line px-4 py-4" [formGroup]="sample">
      <h3 class="text-base">{{ i18n.x('Pratinjau langsung', 'Live preview') }}</h3>
      <p class="mt-0.5 text-xs text-muted">{{ i18n.x('Memakai nilai di tabel di atas, termasuk yang belum disimpan.', 'Uses the values above, including unsaved ones.') }}</p>
      <div class="mt-3 grid gap-3 sm:grid-cols-3">
        <div><label class="label" for="sp-from">{{ i18n.x('Asal', 'Origin') }}</label><select id="sp-from" class="field" formControlName="from">@for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }</select></div>
        <div><label class="label" for="sp-to">{{ i18n.x('Tujuan', 'Destination') }}</label><select id="sp-to" class="field" formControlName="to">@for (h of hubs; track h.id) { <option [value]="h.id">{{ h.city }}</option> }</select></div>
        <div><label class="label" for="sp-kg">{{ i18n.x('Berat (kg)', 'Weight (kg)') }}</label><input id="sp-kg" type="number" min="1" max="70" class="field" formControlName="kg" /></div>
      </div>
      <div class="relative mt-3 overflow-x-auto">
        <table class="tbl">
          <caption class="sr-only">{{ i18n.x('Pratinjau tarif contoh paket', 'Sample parcel quote preview') }}</caption>
          <thead><tr><th scope="col">{{ i18n.x('Layanan', 'Service') }}</th><th scope="col">{{ i18n.x('Zona', 'Zone') }}</th><th scope="col" class="!text-end">{{ i18n.x('Tersimpan', 'Saved') }}</th><th scope="col" class="!text-end">{{ i18n.x('Dengan perubahan', 'With edits') }}</th></tr></thead>
          <tbody>
            @for (p of preview(); track p.service) {
              <tr>
                <th scope="row" class="!text-sm !normal-case !tracking-normal text-ink">{{ labels.service(p.service) }}</th>
                <td>{{ p.zone }}</td>
                <td class="text-end tabular-nums">{{ p.saved === null ? i18n.x('Tidak tersedia', 'Unavailable') : i18n.idr(p.saved) }}</td>
                <td class="text-end font-bold tabular-nums" [attr.data-preview]="p.service">{{ p.edited === null ? i18n.x('Tidak tersedia', 'Unavailable') : i18n.idr(p.edited) }}@if (p.edited !== p.saved) { <span class="chip-warn ms-1.5">{{ i18n.x('berubah', 'changed') }}</span> }</td>
              </tr>
            }
          </tbody>
        </table>
      </div>
    </div>
  `,
})
export class TariffEditor {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly store = inject(WorldStore);
  private readonly toast = inject(ToastService);
  private readonly fb = inject(NonNullableFormBuilder);
  protected readonly zones = ZONES;
  protected readonly serviceIds = SERVICES;
  protected readonly hubs = HUBS;

  private readonly num = () => this.fb.control(0, [Validators.required, Validators.min(0), Validators.max(100_000_000), wholeNumber]);
  protected readonly services = this.fb.group(Object.fromEntries(SERVICES.map((s) => [s, this.fb.group({ base: this.num(), perKg: this.fb.array(ZONES.map(() => this.num())) })])) as Record<ServiceId, Row>);
  protected readonly form = this.fb.group({ services: this.services });
  protected readonly sample = this.fb.group({ from: this.fb.control<HubId>('JKT'), to: this.fb.control<HubId>('SUB'), kg: this.fb.control(2, [Validators.min(1), Validators.max(70)]) });

  private readonly value = toSignal(this.form.valueChanges.pipe(startWith(null)));
  private readonly sampleValue = toSignal(this.sample.valueChanges.pipe(startWith(null)));
  private readonly savedKey = computed(() => JSON.stringify(this.store.tariffs()));

  /** Current editor content as a tariff table (disabled controls included). */
  private readonly edited = computed<TariffTable>(() => {
    this.value();
    const raw = this.services.getRawValue() as Record<ServiceId, { base: number; perKg: number[] }>;
    return Object.fromEntries(SERVICES.map((s) => [s, { base: Number(raw[s].base) || 0, perKg: raw[s].perKg.map((n) => Number(n) || 0) }])) as TariffTable;
  });
  protected readonly changed = computed(() => JSON.stringify(this.edited()) !== this.savedKey());
  protected readonly isDefault = computed(() => this.savedKey() === JSON.stringify(DEFAULT_TARIFFS));

  protected readonly preview = computed(() => {
    this.sampleValue();
    const { from, to, kg } = this.sample.getRawValue();
    const input = (service: ServiceId) => ({ from, to, service, weightKg: Number(kg) || 1, lengthCm: 20, widthCm: 15, heightCm: 10, valueIdr: 0, insured: false, codIdr: 0 });
    const zone = zoneBetween(from, to);
    const saved = this.store.tariffs();
    const edited = this.edited();
    return SERVICES.map((service) => ({ service, zone, saved: quote(saved, input(service))?.total ?? null, edited: quote(edited, input(service))?.total ?? null }));
  });

  constructor() {
    effect(() => {
      this.savedKey();
      untracked(() => this.load());
    });
  }

  protected row = (s: ServiceId) => this.services.controls[s];

  protected zoneHint = (z: number) => ['≈ 0 km', '≤ 400 km', '≤ 900 km', '≤ 1.600 km', '≤ 2.400 km', '> 2.400 km'][z];

  private load(): void {
    const t = this.store.tariffs();
    for (const s of SERVICES) this.services.controls[s].reset({ base: t[s].base, perKg: [...t[s].perKg] }, { emitEvent: false });
    // Same-day is only priced for the same city, so the other zones are fixed.
    const same = this.services.controls['same-day'].controls.perKg;
    ZONES.slice(1).forEach((z) => same.at(z).disable({ emitEvent: false }));
    this.form.markAsPristine();
    this.form.markAsUntouched();
    this.form.updateValueAndValidity();
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (this.form.invalid) return;
    this.store.setTariffs(structuredClone(this.edited()));
    this.toast.show(this.i18n.x('Tarif disimpan. Pesanan baru memakai tabel ini.', 'Tariffs saved. New orders use this table.'));
  }

  protected discard(): void {
    this.load();
  }

  protected restore(): void {
    this.store.resetTariffs();
    this.toast.show(this.i18n.x('Tarif dikembalikan ke bawaan.', 'Tariffs restored to defaults.'));
  }
}
