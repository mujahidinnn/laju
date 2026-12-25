import { Component, computed, inject, input, output } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { Icon } from '../../shared/components/icon';
import { Offer, OrderValue } from './order-form-model';

@Component({
  selector: 'app-order-review',
  imports: [Icon],
  template: `
    <div class="space-y-4">
      @for (b of blocks(); track b.step) {
        <section class="rounded-2xl border border-line p-4" [attr.aria-labelledby]="'rv-' + b.step">
          <div class="mb-2 flex items-center justify-between gap-2">
            <h3 [id]="'rv-' + b.step" class="text-base">{{ b.title }}</h3>
            <button type="button" class="btn-ghost btn-sm" (click)="edit.emit(b.step)" [attr.aria-label]="i18n.x('Ubah ', 'Edit ') + b.title"><app-icon name="pencil" [size]="13" />{{ i18n.x('Ubah', 'Edit') }}</button>
          </div>
          <dl class="grid gap-x-6 gap-y-1.5 text-sm sm:grid-cols-2">
            @for (r of b.rows; track r[0]) { <div><dt class="text-xs text-muted">{{ r[0] }}</dt><dd class="font-semibold">{{ r[1] }}</dd></div> }
          </dl>
        </section>
      }
    </div>
  `,
})
export class OrderReview {
  protected readonly i18n = inject(I18nService);
  private readonly labels = inject(Labels);
  readonly value = input.required<OrderValue>();
  readonly offer = input<Offer>();
  readonly edit = output<number>();

  protected readonly blocks = computed(() => {
    const v = this.value();
    const x = this.i18n.x.bind(this.i18n);
    const hub = (h: string) => (h ? this.labels.hub(h as never) : '-');
    const party = (p: OrderValue['sender']): [string, string][] => [[x('Nama', 'Name'), p.name], [x('Ponsel', 'Mobile'), p.phone], [x('Kota', 'City'), hub(p.hub)], [x('Alamat', 'Address'), p.address]];
    const d = v.parcel;
    const dims = `${d.lengthCm} × ${d.widthCm} × ${d.heightCm} cm`;
    const f = this.offer()?.fee;
    return [
      { step: 0, title: x('Pengirim', 'Sender'), rows: party(v.sender) },
      { step: 1, title: x('Penerima', 'Receiver'), rows: party(v.receiver) },
      { step: 2, title: x('Paket', 'Parcel'), rows: [[x('Jenis', 'Type'), this.labels.parcelKind(d.kind)], [x('Isi paket', 'Contents'), d.description], [x('Berat', 'Weight'), this.i18n.kg(Number(d.weightKg))], [x('Dimensi', 'Dimensions'), dims]] as [string, string][] },
      {
        step: 3,
        title: x('Layanan dan pembayaran', 'Service and payment'),
        rows: [
          [x('Layanan', 'Service'), v.pay.service ? this.labels.service(v.pay.service) : '-'],
          [x('Berat tertagih', 'Chargeable weight'), f ? this.i18n.kg(f.chargeableKg) : '-'],
          [x('Asuransi', 'Insurance'), v.pay.insured ? x('Ya, nilai ', 'Yes, value ') + this.i18n.idr(Number(v.pay.valueIdr)) : x('Tidak', 'No')],
          ['COD', v.pay.cod ? this.i18n.idr(Number(v.pay.codIdr)) : x('Tidak', 'No')],
          [x('Promo', 'Promo'), v.pay.promo.trim() && f && f.discount > 0 ? `${v.pay.promo.trim().toUpperCase()} (−${this.i18n.idr(f.discount)})` : '-'],
          [x('Total biaya', 'Total fee'), f ? this.i18n.idr(f.total) : '-'],
          ...(v.pay.note.trim() ? [[x('Catatan', 'Note'), v.pay.note.trim()] as [string, string]] : []),
        ] as [string, string][],
      },
    ];
  });
}
