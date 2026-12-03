import { CanDeactivateFn, Routes } from '@angular/router';

import type { LadderEditor } from './pages/ladder-editor/ladder-editor';

/** Asks before leaving the editor with unsaved changes. */
const confirmUnsaved: CanDeactivateFn<LadderEditor> = (editor) =>
  !editor.dirty() || confirm('Leave the editor? Your unsaved ladder changes will be lost.');

export const adminRoutes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    redirectTo: 'paths',
  },
  {
    path: 'paths',
    title: 'Ladders · Skill Ladder',
    loadComponent: () => import('./pages/admin-paths/admin-paths').then((m) => m.AdminPaths),
  },
  {
    path: 'paths/:pathId',
    title: 'Ladder editor · Skill Ladder',
    canDeactivate: [confirmUnsaved],
    loadComponent: () => import('./pages/ladder-editor/ladder-editor').then((m) => m.LadderEditor),
  },
];
