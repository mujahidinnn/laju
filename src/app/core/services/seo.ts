import { Injectable, signal } from '@angular/core';

/** Lets a page replace the route's static title, e.g. the tracking page adds the resi number. */
@Injectable({ providedIn: 'root' })
export class PageTitle {
  readonly override = signal<string | null>(null);
}

export interface RouteSeo {
  title: [id: string, en: string];
  description?: [id: string, en: string];
  noindex?: boolean;
}
