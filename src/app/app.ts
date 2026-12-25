import { DOCUMENT, Location } from '@angular/common';
import { Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { Meta, Title } from '@angular/platform-browser';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter, map } from 'rxjs';
import { I18nService } from './core/services/i18n.service';
import { stripLang } from './core/services/lang-url';
import { PageTitle, RouteSeo } from './core/services/seo';
import { PwaBanner } from './shared/components/pwa-banner';
import { Toasts } from './shared/components/toasts';

const SITE = 'https://laju.mujahidin.my.id';
const DEFAULT_DESC: [string, string] = [
  'Demo platform logistik pengiriman paket antarkota. Prototipe portofolio, semua data fiktif.',
  'Intercity parcel logistics platform demo. Portfolio prototype, all data fictional.',
];
/** Only these paths are listed in the sitemap and hreflang set. */
const INDEXABLE = new Set(['/', '/lacak', '/tarif', '/jangkauan']);

@Component({
  selector: 'app-root',
  imports: [RouterOutlet, Toasts, PwaBanner],
  template: `
    <p class="sr-only" role="status" aria-live="polite" aria-atomic="true">{{ announce() }}</p>
    <router-outlet />
    <app-toasts />
    <app-pwa-banner />
  `,
})
export class App {
  protected readonly announce = signal('');

  constructor() {
    const router = inject(Router);
    const i18n = inject(I18nService);
    const title = inject(Title);
    const meta = inject(Meta);
    const doc = inject(DOCUMENT);
    const location = inject(Location);
    const pageTitle = inject(PageTitle);

    const nav = toSignal(
      router.events.pipe(
        filter((e) => e instanceof NavigationEnd),
        map((e) => {
          let r = router.routerState.snapshot.root;
          while (r.firstChild) r = r.firstChild;
          return { url: stripLang((e as NavigationEnd).urlAfterRedirects).split(/[?#]/)[0], seo: r.data['seo'] as RouteSeo | undefined, notFound: !!r.data['notFound'] };
        }),
      ),
      { initialValue: { url: '/', seo: undefined as RouteSeo | undefined, notFound: false } },
    );
    const heading = computed(() => {
      const base = nav().seo ? i18n.x(...nav().seo!.title) : 'Laju';
      return pageTitle.override() ?? base;
    });
    const full = computed(() => (nav().url === '/' ? `${heading()} | Laju` : `${heading()} | Laju`));

    effect(() => {
      title.setTitle(full());
      this.announce.set(full());
    });

    effect(() => {
      const { url, seo } = nav();
      const lang = i18n.lang();
      const text = seo?.description ? i18n.x(...seo.description) : i18n.x(...DEFAULT_DESC);
      const canonicalPath = url === '/' ? '/' : url;
      const canonical = `${SITE}/${lang}${canonicalPath}`;
      const image = `${SITE}/og-image-${lang}.png`;
      const noindex = !!seo?.noindex || !INDEXABLE.has(url);
      const set = (name: string, content: string, attr: 'name' | 'property' = 'name') => meta.updateTag({ [attr]: name, content });
      set('description', text);
      set('robots', noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large');
      set('og:title', full(), 'property');
      set('og:description', text, 'property');
      set('og:url', canonical, 'property');
      set('og:image', image, 'property');
      set('og:locale', lang === 'id' ? 'id_ID' : 'en_US', 'property');
      set('twitter:title', full());
      set('twitter:description', text);
      set('twitter:image', image);
      doc.querySelector('link[rel="canonical"]')?.setAttribute('href', canonical);
      for (const l of ['id', 'en', 'x-default']) {
        const href = `${SITE}/${l === 'x-default' ? 'id' : l}${canonicalPath}`;
        let link = doc.querySelector(`link[rel="alternate"][hreflang="${l}"]`);
        if (!link) {
          link = doc.createElement('link');
          link.setAttribute('rel', 'alternate');
          link.setAttribute('hreflang', l);
          doc.head.appendChild(link);
        }
        link.setAttribute('href', href);
      }
    });

    // Keep the language prefix in the address bar in step with the language switch.
    effect(() => {
      const lang = i18n.lang();
      if (router.navigated && !location.path().startsWith(`/${lang}`)) untracked(() => location.go(router.url));
    });

    // A page-specific title only lasts until the next navigation.
    router.events.pipe(filter((e) => e instanceof NavigationEnd)).subscribe(() => pageTitle.override.set(null));
  }
}
