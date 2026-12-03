import { Routes } from '@angular/router';

export const myPathRoutes: Routes = [
  {
    path: '',
    title: 'My path · Skill Ladder',
    loadComponent: () =>
      import('./pages/paths-overview/paths-overview').then((m) => m.PathsOverview),
  },
  {
    // ?module=<rung>-<module> or ?stage=<milestone id> opens the details drawer (deep-linkable).
    path: ':pathId',
    title: 'Path tree · Skill Ladder',
    loadComponent: () => import('./pages/path-tree/path-tree').then((m) => m.PathTree),
  },
];
