import { Component, input } from '@angular/core';

@Component({
  selector: 'app-signature',
  host: { class: 'block rounded-xl border border-line bg-white' },
  template: `<svg viewBox="0 0 300 120" class="block h-auto w-full" role="img" [attr.aria-label]="label()"><path [attr.d]="path()" fill="none" stroke="#0f1b2d" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" /></svg>`,
})
export class SignatureView {
  readonly path = input.required<string>();
  readonly label = input('Signature');
}
