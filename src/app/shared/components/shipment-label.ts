import { Component, inject, input } from '@angular/core';
import { I18nService } from '../../core/services/i18n.service';
import { Labels } from '../../core/services/labels';
import { Shipment } from '../../core/models/types';
import { Logo } from './logo';
import { QrCode } from './qr-code';

/** A6-style shipping label for printing. */
@Component({
  selector: 'app-label',
  imports: [Logo, QrCode],
  host: { class: 'block w-full max-w-md break-inside-avoid rounded-xl border-2 border-black bg-white p-4 text-black' },
  template: `
    <div class="flex items-start justify-between gap-3 border-b-2 border-black pb-3">
      <div class="flex items-center gap-2"><app-logo [size]="28" /><span class="text-xl font-extrabold">Laju</span></div>
      <div class="text-end">
        <p class="text-xs font-bold uppercase">{{ labels.service(s().service) }}</p>
        <p class="mono text-lg font-extrabold">{{ s().id }}</p>
      </div>
    </div>
    <div class="grid grid-cols-[1fr_auto] gap-3 py-3">
      <div class="space-y-2 text-sm">
        <div><p class="text-[10px] font-bold uppercase text-slate-600">{{ i18n.x('Penerima', 'To') }}</p><p class="font-extrabold">{{ s().receiver.name }} · {{ s().receiver.phone }}</p><p>{{ s().receiver.address }}, {{ labels.hub(s().receiver.hub) }}</p></div>
        <div><p class="text-[10px] font-bold uppercase text-slate-600">{{ i18n.x('Pengirim', 'From') }}</p><p class="font-semibold">{{ s().sender.name }} · {{ s().sender.phone }}</p><p>{{ s().sender.address }}, {{ labels.hub(s().sender.hub) }}</p></div>
      </div>
      <app-qr [text]="s().id" [size]="96" label="QR" />
    </div>
    <div class="flex flex-wrap items-center justify-between gap-2 border-t-2 border-black pt-3 text-sm font-bold">
      <span>{{ i18n.kg(s().fee.chargeableKg) }} · {{ s().parcel.description }}</span>
      @if (s().codIdr > 0) { <span class="rounded bg-black px-2 py-0.5 text-white">COD {{ i18n.idr(s().codIdr) }}</span> }
    </div>
  `,
})
export class ShipmentLabel {
  protected readonly i18n = inject(I18nService);
  protected readonly labels = inject(Labels);
  readonly s = input.required<Shipment>({ alias: 'shipment' });
}
