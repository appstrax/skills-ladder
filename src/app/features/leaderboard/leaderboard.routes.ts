import { Routes } from '@angular/router';

export const leaderboardRoutes: Routes = [
  {
    path: '',
    loadComponent: () => import('./pages/leaderboard/leaderboard').then((m) => m.Leaderboard),
  },
];
