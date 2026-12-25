import { Component, input } from '@angular/core';

@Component({
  selector: 'app-logo',
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" fill="#f5d90a" />
      <path d="M10 7v17h8" fill="none" stroke="#101418" stroke-width="3.2" stroke-linecap="square" stroke-linejoin="miter" />
      <path d="M16 11h8M18.5 16h5.5" stroke="#101418" stroke-width="2.6" stroke-linecap="butt" />
    </svg>
  `,
  host: { class: 'inline-flex' },
})
export class Logo {
  readonly size = input(32);
}
