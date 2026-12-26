import { Component, input } from '@angular/core';
import { Photo, PhotoName } from './photo';

/** Photo header for public pages: title and intro over a navy-tinted photo. */
@Component({
  selector: 'app-page-banner',
  imports: [Photo],
  host: { class: 'relative isolate block overflow-hidden bg-hero text-white' },
  template: `
    <app-photo [name]="photo()" class="absolute inset-0 -z-20" [eager]="true" [position]="position()" />
    <div class="absolute inset-0 -z-10 bg-gradient-to-r from-hero/95 via-hero/70 to-hero/30 max-sm:bg-hero/80" aria-hidden="true"></div>
    <div class="page py-12 sm:py-16">
      <h1 [id]="titleId()" class="max-w-2xl text-4xl sm:text-6xl">{{ title() }}</h1>
      <p class="mt-4 max-w-xl text-lg text-white/80">{{ text() }}</p>
    </div>
  `,
})
export class PageBanner {
  readonly photo = input.required<PhotoName>();
  readonly titleId = input.required<string>();
  readonly title = input.required<string>();
  readonly text = input.required<string>();
  readonly position = input('center');
}
