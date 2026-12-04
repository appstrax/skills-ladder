import { CanDeactivateFn, Routes } from '@angular/router';

import type { PathTree } from './pages/path-tree/path-tree';

/** Asks before leaving a tree with unsaved ladder edits. */
const confirmUnsaved: CanDeactivateFn<PathTree> = (tree) =>
  !tree.hasUnsavedEdits() || confirm('Leave without saving? Your ladder changes will be lost.');

export const myPathRoutes: Routes = [
  {
    path: '',
    title: 'My path · Skill Ladder',
    loadComponent: () =>
      import('./pages/paths-overview/paths-overview').then((m) => m.PathsOverview),
  },
  {
    // ?course=<course id> or ?stage=<milestone id> opens the details drawer (deep-linkable).
    path: ':pathId',
    title: 'Path tree · Skill Ladder',
    canDeactivate: [confirmUnsaved],
    loadComponent: () => import('./pages/path-tree/path-tree').then((m) => m.PathTree),
  },
];
