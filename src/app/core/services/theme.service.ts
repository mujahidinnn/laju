import { DOCUMENT, Injectable, effect, inject, signal } from '@angular/core';
import { load, save } from './storage';

export type Theme = 'light' | 'dark';

@Injectable({ providedIn: 'root' })
export class ThemeService {
  private readonly document = inject(DOCUMENT);
  readonly theme = signal<Theme>(this.initial());

  constructor() {
    effect(() => {
      const t = this.theme();
      this.document.documentElement.dataset['theme'] = t;
      save('laju.theme', t);
      this.document.querySelector('meta[name="theme-color"]:not([media])')?.setAttribute('content', t === 'dark' ? '#060610' : '#ffffff');
    });
  }

  toggle(): void {
    this.theme.update((t) => (t === 'dark' ? 'light' : 'dark'));
  }

  private initial(): Theme {
    const stored = load<string | null>('laju.theme', null);
    if (stored === 'light' || stored === 'dark') return stored;
    return typeof matchMedia === 'function' && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
}
