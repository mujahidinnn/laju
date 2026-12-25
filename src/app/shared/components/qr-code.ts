import { Component, computed, input } from '@angular/core';
import { qrPath } from '../qr';

@Component({
  selector: 'app-qr',
  host: { class: 'inline-block rounded-lg bg-white p-2', role: 'img', '[attr.aria-label]': 'label()' },
  template: `<svg [attr.viewBox]="qr().box" [style.width.px]="size()" [style.height.px]="size()" shape-rendering="crispEdges" aria-hidden="true"><path [attr.d]="qr().d" fill="#000" /></svg>`,
})
export class QrCode {
  readonly text = input.required<string>();
  readonly size = input(120);
  readonly label = input('QR');
  protected readonly qr = computed(() => qrPath(this.text()));
}
