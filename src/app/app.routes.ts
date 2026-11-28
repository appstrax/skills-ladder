import { Routes } from '@angular/router';

import { OnboardingGuard } from './core/guards/onboarding.guard';
import { AppShell } from './layout/app-shell';
import { OnboardingShell } from './layout/onboarding-shell/onboarding-shell';

export const routes: Routes = [
  {
    // First run: welcome → choose path → ready. Also reachable from Profile to change path.
    path: 'onboarding',
    component: OnboardingShell,
    loadChildren: () =>
      import('./features/onboarding/onboarding.routes').then((m) => m.onboardingRoutes),
  },
  {
    path: '',
    canActivate: [OnboardingGuard],
    component: AppShell,
    children: [
      {
        path: '',
        pathMatch: 'full',
        redirectTo: 'dashboard',
      },
      {
        path: 'dashboard',
        title: 'Dashboard · Skill Ladder',
        loadChildren: () =>
          import('./features/dashboard/dashboard.routes').then((m) => m.dashboardRoutes),
      },
      {
        path: 'courses',
        loadChildren: () =>
          import('./features/courses/courses.routes').then((m) => m.coursesRoutes),
      },
      {
        path: 'my-path',
        loadChildren: () =>
          import('./features/my-path/my-path.routes').then((m) => m.myPathRoutes),
      },
      {
        path: 'leaderboard',
        title: 'Leaderboard · Skill Ladder',
        loadChildren: () =>
          import('./features/leaderboard/leaderboard.routes').then((m) => m.leaderboardRoutes),
      },
      {
        path: 'challenge',
        loadChildren: () =>
          import('./features/challenge/challenge.routes').then((m) => m.challengeRoutes),
      },
      {
        path: 'profile',
        title: 'Profile · Skill Ladder',
        loadChildren: () =>
          import('./features/profile/profile.routes').then((m) => m.profileRoutes),
      },
    ],
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
