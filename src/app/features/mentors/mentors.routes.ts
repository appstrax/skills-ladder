import { Routes } from '@angular/router';

export const mentorsRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/mentors/mentors').then((m) => m.Mentors),
  },
];
