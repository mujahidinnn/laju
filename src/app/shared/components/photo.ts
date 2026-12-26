import { Component, computed, input } from '@angular/core';

export type PhotoName = 'truck-road' | 'handoff' | 'warehouse-yellow' | 'port-aerial' | 'container-ship' | 'warehouse-aisle' | 'van-parcels' | 'truck-mountain' | 'plane-apron' | 'cranes-red' | 'forklift-woman';

/** Sources narrower than 1600 px only have the two smaller sizes. */
const SMALL: PhotoName[] = ['plane-apron', 'cranes-red', 'forklift-woman'];

/** A decorative or captioned photo from public/photos (Unsplash, see README), in three widths. */
@Component({
  selector: 'app-photo',
  host: { class: 'block overflow-hidden' },
  template: `<img [src]="src()" [attr.srcset]="srcset()" [sizes]="sizes()" [alt]="alt()" [attr.loading]="eager() ? 'eager' : 'lazy'" [attr.fetchpriority]="eager() ? 'high' : null" decoding="async" class="h-full w-full object-cover" [style.object-position]="position()" />`,
})
export class Photo {
  readonly name = input.required<PhotoName>();
  readonly alt = input('');
  readonly sizes = input('100vw');
  readonly eager = input(false);
  readonly position = input('center');
  protected readonly src = computed(() => `/photos/${this.name()}-960.webp`);
  protected readonly srcset = computed(() => (SMALL.includes(this.name()) ? [480, 960] : [480, 960, 1600]).map((w) => `/photos/${this.name()}-${w}.webp ${w}w`).join(', '));
}
