import { Component, inject } from '@angular/core';
import { I18nService, LANGS } from '../../core/services/i18n.service';
import { ThemeService } from '../../core/services/theme.service';
import { Icon } from './icon';

@Component({
  selector: 'app-lang-switch',
  host: { class: 'inline-flex overflow-hidden rounded-xl border border-line', role: 'group', '[attr.aria-label]': 'i18n.x("Bahasa", "Language")' },
  template: `
    @for (l of langs; track l.code) {
      <button type="button" class="min-h-9 px-2.5 text-xs font-extrabold" [class]="i18n.lang() === l.code ? 'bg-brand text-brand-on' : 'bg-surface text-ink hover:bg-sunken'" [attr.aria-pressed]="i18n.lang() === l.code" [attr.lang]="l.code" [attr.aria-label]="l.label + ' · ' + l.native" (click)="i18n.setLang(l.code)">{{ l.label }}</button>
    }
  `,
})
export class LangSwitch {
  protected readonly i18n = inject(I18nService);
  protected readonly langs = LANGS;
}

@Component({
  selector: 'app-theme-toggle',
  imports: [Icon],
  template: `<button type="button" class="btn-ghost btn-sm min-h-9 min-w-9 px-2" [attr.aria-label]="theme.theme() === 'dark' ? i18n.x('Beralih ke tema terang', 'Switch to light theme') : i18n.x('Beralih ke tema gelap', 'Switch to dark theme')" (click)="theme.toggle()"><app-icon [name]="theme.theme() === 'dark' ? 'sun' : 'moon'" [size]="16" /></button>`,
})
export class ThemeToggle {
  protected readonly theme = inject(ThemeService);
  protected readonly i18n = inject(I18nService);
}
