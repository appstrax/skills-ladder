import { Routes } from '@angular/router';

export const storeRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/store/store').then((m) => m.Store),
  },
];
