import { Routes } from '@angular/router';
import { roleGuard } from './core/guards/role.guard';
import pages from '../seo-pages.json';
import { RouteSeo } from './core/services/seo';
import { CourierShell } from './features/courier/courier-shell';
import { OpsShell } from './features/ops/ops-shell';
import { PublicShell } from './features/public/public-shell';

const seo = (s: RouteSeo) => ({ seo: s });
/** Titles and descriptions of indexable pages live in seo-pages.json so the postbuild script can reuse them. */
const page = (path: keyof typeof pages): RouteSeo => ({
  title: [pages[path].title.id, pages[path].title.en],
  description: [pages[path].description.id, pages[path].description.en],
});
const priv = (id: string, en: string) => seo({ title: [id, en], noindex: true });

export const routes: Routes = [
  {
    path: '',
    component: PublicShell,
    children: [
      {
        path: '',
        loadComponent: () => import('./features/public/home'),
        data: seo(page('/')),
      },
      {
        path: 'lacak',
        loadComponent: () => import('./features/public/tracking'),
        data: seo(page('/lacak')),
      },
      { path: 'lacak/:resi', loadComponent: () => import('./features/public/tracking'), data: priv('Lacak paket', 'Track a parcel') },
      {
        path: 'tarif',
        loadComponent: () => import('./features/public/rates'),
        data: seo(page('/tarif')),
      },
      {
        path: 'jangkauan',
        loadComponent: () => import('./features/public/coverage'),
        data: seo(page('/jangkauan')),
      },
      { path: 'masuk', loadComponent: () => import('./features/public/login'), data: priv('Masuk demo', 'Demo sign-in') },
    ],
  },
  {
    path: 'ops',
    component: OpsShell,
    canActivate: [roleGuard('ops')],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
      { path: 'dashboard', loadComponent: () => import('./features/ops/dashboard'), data: priv('Dashboard operator', 'Operator dashboard') },
      { path: 'pesanan', loadComponent: () => import('./features/ops/orders'), data: priv('Pesanan', 'Orders') },
      { path: 'pesanan/baru', loadComponent: () => import('./features/ops/order-new'), data: priv('Pesanan baru', 'New order') },
      { path: 'pesanan/:resi', loadComponent: () => import('./features/ops/order-detail'), data: priv('Detail pesanan', 'Order detail') },
      { path: 'dispatch', loadComponent: () => import('./features/ops/dispatch'), data: priv('Dispatch', 'Dispatch') },
      { path: 'peta', loadComponent: () => import('./features/ops/live-map'), data: priv('Peta langsung', 'Live map') },
      { path: 'linehaul', loadComponent: () => import('./features/ops/linehaul'), data: priv('Linehaul', 'Linehaul') },
      { path: 'kurir', loadComponent: () => import('./features/ops/couriers'), data: priv('Kurir', 'Couriers') },
      { path: 'armada', loadComponent: () => import('./features/ops/fleet'), data: priv('Armada', 'Fleet') },
      { path: 'cod', loadComponent: () => import('./features/ops/cod'), data: priv('COD dan setoran', 'COD and deposits') },
      { path: 'laporan', loadComponent: () => import('./features/ops/reports'), data: priv('Laporan', 'Reports') },
      { path: 'pengaturan', loadComponent: () => import('./features/ops/settings'), data: priv('Pengaturan', 'Settings') },
    ],
  },
  {
    path: 'kurir',
    component: CourierShell,
    canActivate: [roleGuard('courier')],
    children: [
      { path: '', pathMatch: 'full', redirectTo: 'tugas' },
      { path: 'tugas', loadComponent: () => import('./features/courier/tasks'), data: priv('Tugas hari ini', 'Today’s tasks') },
      { path: 'tugas/:resi', loadComponent: () => import('./features/courier/task-detail'), data: priv('Detail tugas', 'Task detail') },
      { path: 'ringkasan', loadComponent: () => import('./features/courier/summary'), data: priv('Ringkasan', 'Summary') },
      { path: 'profil', loadComponent: () => import('./features/courier/profile'), data: priv('Profil kurir', 'Courier profile') },
    ],
  },
  {
    path: '**',
    component: PublicShell,
    children: [{ path: '**', loadComponent: () => import('./features/public/not-found'), data: { ...priv('Halaman tidak ditemukan', 'Page not found'), notFound: true } }],
  },
];
