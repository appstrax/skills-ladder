import { Routes } from '@angular/router';

export const communityRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/community/community').then((m) => m.Community),
  },
];
