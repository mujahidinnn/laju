import { Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { I18nService } from '../../core/services/i18n.service';
import { EmptyState } from '../../shared/components/empty-state';

@Component({
  selector: 'app-not-found',
  imports: [EmptyState, RouterLink],
  template: `
    <section class="page py-16">
      <app-empty icon="package-x" [title]="i18n.x('Halaman tidak ditemukan', 'Page not found')" [hint]="i18n.x('Alamat yang kamu tuju tidak ada, seperti paket tanpa resi.', 'The address you followed does not exist, like a parcel without a tracking number.')">
        <a routerLink="/" class="btn-primary mt-3">{{ i18n.x('Ke beranda', 'Back to home') }}</a>
      </app-empty>
    </section>
  `,
})
export default class NotFound {
  protected readonly i18n = inject(I18nService);
}
