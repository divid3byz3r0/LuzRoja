import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    loadComponent: () => import('./public/listings/listings-page.component').then((m) => m.ListingsPageComponent),
    title: 'Luz Roja — Listings',
  },
  {
    path: 'dashboard',
    loadComponent: () => import('./dashboard/dashboard-page.component').then((m) => m.DashboardPageComponent),
    title: 'Luz Roja — Dashboard',
  },
  {
    path: 'admin',
    loadComponent: () => import('./admin/admin-page.component').then((m) => m.AdminPageComponent),
    title: 'Luz Roja — Admin',
  },
  { path: '**', redirectTo: '' },
];
