import { Routes } from '@angular/router';

export const authRoutes: Routes = [
  {
    path: 'signup',
    title: 'Sign up · Skill Ladder',
    loadComponent: () => import('./pages/signup/signup').then((m) => m.Signup),
  },
  {
    path: 'signin',
    title: 'Sign in · Skill Ladder',
    loadComponent: () => import('./pages/signin/signin').then((m) => m.Signin),
  },
];
