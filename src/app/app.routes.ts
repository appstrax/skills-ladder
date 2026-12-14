import { Routes } from '@angular/router';

import { adminGuard } from './core/guards/admin.guard';
import { authGuard, guestGuard } from './core/guards/auth.guard';
import { CareerPathGuard } from './core/guards/career-path.guard';
import { AppShell } from './layout/app-shell';
import { OnboardingShell } from './layout/onboarding-shell/onboarding-shell';

export const routes: Routes = [
  {
    // The front door: guests land here and choose to sign in or sign up. Signed-in users are
    // sent on to the dashboard. It lays itself out, so it sits outside the onboarding shell.
    path: '',
    pathMatch: 'full',
    title: 'Welcome · Skill Ladder',
    canActivate: [guestGuard],
    loadComponent: () => import('./features/auth/pages/landing/landing').then((m) => m.Landing),
  },
  {
    // First run: welcome → personality test → result → character → dashboard. The path step is reached
    // later, once company onboarding unlocks career paths (and from Profile to change path).
    path: 'onboarding',
    canActivate: [authGuard],
    component: OnboardingShell,
    loadChildren: () =>
      import('./features/onboarding/onboarding.routes').then((m) => m.onboardingRoutes),
  },
  {
    // Sign in and sign up: signed-in users are sent on to the dashboard instead.
    path: '',
    canActivate: [guestGuard],
    component: OnboardingShell,
    loadChildren: () => import('./features/auth/auth.routes').then((m) => m.authRoutes),
  },
  {
    path: '',
    canActivate: [authGuard],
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
        loadChildren: () => import('./features/my-path/my-path.routes').then((m) => m.myPathRoutes),
      },
      {
        path: 'mentors',
        title: 'Mentors · Skill Ladder',
        loadChildren: () =>
          import('./features/mentors/mentors.routes').then((m) => m.mentorsRoutes),
      },
      {
        path: 'community',
        title: 'Community · Skill Ladder',
        loadChildren: () =>
          import('./features/community/community.routes').then((m) => m.communityRoutes),
      },
      {
        path: 'store',
        title: 'Store · Skill Ladder',
        loadChildren: () => import('./features/store/store.routes').then((m) => m.storeRoutes),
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
    // Admins only, and without learner onboarding: an admin can work before (or without) their
    // own climb. The API checks the role again on every admin call.
    path: 'admin',
    canActivate: [adminGuard],
    component: AppShell,
    loadChildren: () => import('./features/admin/admin.routes').then((m) => m.adminRoutes),
  },
  {
    path: '**',
    redirectTo: 'dashboard',
  },
];
