import { Component, ElementRef, OnInit, computed, inject, input, output, signal } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { FAIL_REASONS } from '../../core/domain/status';
import { FailReason, GeoTag, ProofOfDelivery, Shipment } from '../../core/models/types';
import { I18nService } from '../../core/services/i18n.service';
import { Labels, RELATIONS } from '../../core/services/labels';
import { Icon } from '../../shared/components/icon';
import { SignaturePad } from '../../shared/components/signature-pad';
import { PhotoField } from './photo-field';

export type Pod = Omit<ProofOfDelivery, 'at'>;

/** Proof of delivery and failed-delivery forms. All input lives here, so the one-second world tick never touches it. */
@Component({
  selector: 'app-pod-form',
  imports: [ReactiveFormsModule, SignaturePad, Icon, PhotoField],
  template: `
    <div class="mt-4 grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1" role="group" [attr.aria-label]="i18n.x('Hasil pengantaran', 'Delivery outcome')">
      <button type="button" class="btn min-h-11" [class]="mode() === 'deliver' ? 'bg-surface text-ink shadow-card' : 'text-muted'" [attr.aria-pressed]="mode() === 'deliver'" (click)="mode.set('deliver')">{{ i18n.x('Berhasil diantar', 'Delivered') }}</button>
      <button type="button" class="btn min-h-11" [class]="mode() === 'fail' ? 'bg-surface text-bad shadow-card' : 'text-muted'" [attr.aria-pressed]="mode() === 'fail'" (click)="mode.set('fail')">{{ i18n.x('Gagal antar', 'Delivery failed') }}</button>
    </div>

    @if (mode() === 'deliver') {
      <form id="pod-form" class="mt-4 space-y-4" [formGroup]="f" (ngSubmit)="submit()" novalidate>
        @if (shipment().codIdr > 0) {
          <p class="flex items-center gap-3 rounded-xl bg-accent-soft px-4 py-3 text-accent-ink"><app-icon name="banknote" [size]="22" /><span class="text-sm font-bold">{{ i18n.x('Tagih tunai ', 'Collect cash ') }}<span class="text-lg font-bold">{{ i18n.idr(shipment().codIdr) }}</span></span></p>
        }
        <div>
          <label class="label" for="pod-name">{{ i18n.x('Nama penerima', 'Recipient name') }}</label>
          <input id="pod-name" class="field" formControlName="recipient" autocomplete="off" [attr.aria-invalid]="bad('recipient')" aria-describedby="pod-name-err" />
          <p id="pod-name-err" class="err" aria-live="polite">@if (bad('recipient')) { {{ i18n.x('Isi nama penerima.', 'Enter the recipient’s name.') }} }</p>
        </div>
        <div>
          <label class="label" for="pod-rel">{{ i18n.x('Hubungan dengan penerima', 'Relation to recipient') }}</label>
          <select id="pod-rel" class="field" formControlName="relation">
            @for (r of relations; track r) { <option [value]="r">{{ labels.relation(r) }}</option> }
          </select>
        </div>
        <div role="group" aria-labelledby="pod-sig-l">
          <p id="pod-sig-l" class="label">{{ i18n.x('Tanda tangan penerima', 'Recipient signature') }}</p>
          <app-signature-pad [value]="f.controls.signature.value" (valueChange)="f.controls.signature.setValue($event)" [label]="i18n.x('Area tanda tangan', 'Signature area')" />
          <p class="err" aria-live="polite">@if (bad('signature')) { {{ i18n.x('Tanda tangan wajib diisi.', 'A signature is required.') }} }</p>
        </div>
        <div><app-photo-field fieldId="pod-photo" [geotag]="true" [fallback]="here()" [seed]="shipment().id" [label]="i18n.x('Foto bukti (opsional)', 'Photo proof (optional)')" [(photo)]="photo" [(geo)]="geo" /></div>
        @if (shipment().codIdr > 0) {
          <div>
            <label class="flex min-h-11 items-start gap-3 rounded-xl border border-line p-3">
              <input type="checkbox" class="mt-0.5 h-5 w-5 accent-[rgb(var(--brand))]" formControlName="codOk" aria-describedby="pod-cod-err" />
              <span class="text-sm font-semibold">{{ i18n.x('Uang tunai ' + i18n.idr(shipment().codIdr) + ' sudah saya terima penuh', 'I received the full cash amount of ' + i18n.idr(shipment().codIdr)) }}</span>
            </label>
            <p id="pod-cod-err" class="err" aria-live="polite">@if (bad('codOk')) { {{ i18n.x('Konfirmasi uang COD sudah diterima.', 'Confirm the COD cash was received.') }} }</p>
          </div>
        }
      </form>
    } @else {
      <form id="pod-form" class="mt-4 space-y-4" [formGroup]="fail" (ngSubmit)="submit()" novalidate>
        <div>
          <label class="label" for="fail-reason">{{ i18n.x('Alasan gagal', 'Reason') }}</label>
          <select id="fail-reason" class="field" formControlName="reason">
            @for (r of reasons(); track r) { <option [value]="r">{{ labels.failReason(r) }}</option> }
          </select>
        </div>
        <div>
          <label class="label" for="fail-note">{{ i18n.x('Catatan (opsional)', 'Note (optional)') }}</label>
          <textarea id="fail-note" class="field" rows="3" maxlength="200" formControlName="note"></textarea>
        </div>
        <p class="rounded-xl bg-warn-soft px-3 py-2 text-sm text-warn">{{ i18n.x('Paket kembali ke hub dan operator menjadwalkan ulang. Setelah 3 percobaan, paket dikembalikan ke pengirim.', 'The parcel goes back to the hub and the operator reschedules it. After 3 attempts it is returned to the sender.') }}</p>
      </form>
    }

    <div class="fixed inset-x-0 bottom-[calc(3.5rem+env(safe-area-inset-bottom))] z-30 mx-auto max-w-md border-t border-line bg-surface/95 px-4 py-3 backdrop-blur">
      <button type="submit" form="pod-form" [class]="mode() === 'deliver' ? 'btn-accent w-full' : 'btn-danger w-full'" [disabled]="busy()">
        <app-icon [name]="mode() === 'deliver' ? 'circle-check' : 'circle-x'" [size]="18" />{{ mode() === 'deliver' ? i18n.x('Konfirmasi pengantaran', 'Confirm delivery') : i18n.x('Laporkan gagal antar', 'Report failed delivery') }}
      </button>
    </div>
  `,
})
export class PodForm implements OnInit {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly shipment = input.required<Shipment>();
  readonly busy = input(false);
  readonly delivered = output<Pod>();
  readonly failed = output<{ reason: FailReason; note?: string }>();

  protected readonly relations = RELATIONS;
  protected readonly mode = signal<'deliver' | 'fail'>('deliver');
  protected readonly submitted = signal(false);
  protected readonly photo = signal('');
  protected readonly geo = signal<GeoTag | undefined>(undefined);
  protected readonly here = computed(() => this.shipment().receiver);
  protected readonly reasons = computed(() => (Object.keys(FAIL_REASONS) as FailReason[]).filter((r) => r !== 'no-cod-cash' || this.shipment().codIdr > 0));

  private readonly fb = inject(FormBuilder).nonNullable;
  protected readonly f = this.fb.group({
    recipient: ['', [Validators.required, Validators.maxLength(60), (c: { value: string }) => (c.value.trim() ? null : { required: true })]],
    relation: ['self', Validators.required],
    signature: ['', Validators.required],
    codOk: [false],
  });
  protected readonly fail = this.fb.group({ reason: ['absent' as FailReason], note: [''] });

  ngOnInit(): void {
    const s = this.shipment();
    this.f.controls.recipient.setValue(s.receiver.name);
    if (s.codIdr > 0) this.f.controls.codOk.addValidators(Validators.requiredTrue);
    this.f.controls.codOk.updateValueAndValidity();
  }

  protected bad(name: 'recipient' | 'signature' | 'codOk'): boolean | null {
    const c = this.f.controls[name];
    return c.invalid && (c.touched || this.submitted()) ? true : null;
  }

  protected submit(): void {
    if (this.busy()) return;
    if (this.mode() === 'fail') {
      const v = this.fail.getRawValue();
      this.failed.emit({ reason: v.reason, note: v.note.trim() || undefined });
      return;
    }
    this.submitted.set(true);
    this.f.markAllAsTouched();
    if (this.f.invalid) {
      queueMicrotask(() => this.host.nativeElement.querySelector<HTMLElement>('[aria-invalid="true"], .err:not(:empty)')?.scrollIntoView({ block: 'center' }));
      return;
    }
    const v = this.f.getRawValue();
    this.delivered.emit({ recipient: v.recipient.trim(), relation: v.relation, signature: v.signature, photo: this.photo() || undefined, geo: this.photo() ? this.geo() : undefined });
  }
}
