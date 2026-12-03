import { Routes } from '@angular/router';

import { AdminGuard } from './core/guards/admin.guard';
import { CareerPathGuard } from './core/guards/career-path.guard';
import { OnboardingGuard } from './core/guards/onboarding.guard';
import { AppShell } from './layout/app-shell';
import { OnboardingShell } from './layout/onboarding-shell/onboarding-shell';

export const routes: Routes = [
  {
    // First run: welcome → personality test → character → ready. The path step is reached
    // later, once company onboarding unlocks career paths (and from Profile to change path).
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
        path: 'company-onboarding',
        loadChildren: () =>
          import('./features/company-onboarding/company-onboarding.routes').then(
            (m) => m.companyOnboardingRoutes
          ),
      },
      {
        path: 'my-path',
        canActivate: [CareerPathGuard],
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
        path: 'admin',
        canActivate: [AdminGuard],
        loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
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
