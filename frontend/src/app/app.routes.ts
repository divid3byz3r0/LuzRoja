import { Routes } from '@angular/router';
import { AdCategory } from './core/services/api.types';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'women',
  },
  {
    path: 'women',
    data: { category: 'female' as AdCategory },
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: $localize`:@@route.women:Luz Roja — Women`,
  },
  {
    path: 'men',
    data: { category: 'male' as AdCategory },
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: $localize`:@@route.men:Luz Roja — Men`,
  },
  {
    path: 'trans',
    data: { category: 'trans' as AdCategory },
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: $localize`:@@route.trans:Luz Roja — Trans`,
  },
  {
    path: 'ads/:id',
    loadComponent: () => import('./public/ad-detail/ad-detail-page.component').then((m) => m.AdDetailPageComponent),
    title: $localize`:@@route.adDetail:Luz Roja — Ad`,
  },
  {
    path: 'legal/terms',
    data: { page: 'terms' },
    loadComponent: () => import('./public/legal/legal-page.component').then((m) => m.LegalPageComponent),
    title: $localize`:@@route.legalTerms:Luz Roja — Terms of Service`,
  },
  {
    path: 'legal/privacy',
    data: { page: 'privacy' },
    loadComponent: () => import('./public/legal/legal-page.component').then((m) => m.LegalPageComponent),
    title: $localize`:@@route.legalPrivacy:Luz Roja — Privacy Policy`,
  },
  {
    path: 'legal/dmca',
    data: { page: 'dmca' },
    loadComponent: () => import('./public/legal/legal-page.component').then((m) => m.LegalPageComponent),
    title: $localize`:@@route.legalDmca:Luz Roja — Copyright Policy`,
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./dashboard/dashboard-page.component').then((m) => m.DashboardPageComponent),
    title: $localize`:@@route.dashboard:Luz Roja — My Profile`,
  },
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin-page.component').then((m) => m.AdminPageComponent),
    title: $localize`:@@route.admin:Luz Roja — Admin`,
  },
  { path: '**', redirectTo: 'women' },
];
