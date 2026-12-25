import { Component, input } from '@angular/core';

@Component({
  selector: 'app-logo',
  template: `
    <svg [attr.width]="size()" [attr.height]="size()" viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="rgb(var(--brand))" />
      <path d="M10 7v17h8" fill="none" stroke="rgb(var(--on-brand))" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <path d="M16 11h8M18.5 16h5.5" stroke="rgb(var(--accent))" stroke-width="2.6" stroke-linecap="round" />
    </svg>
  `,
  host: { class: 'inline-flex' },
})
export class Logo {
  readonly size = input(32);
}
