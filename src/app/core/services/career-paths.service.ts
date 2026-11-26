import { Injectable } from '@angular/core';

import { CAREER_PATHS } from '../data/career-paths.data';
import { CareerPath, Course } from '../models';
import { coursesForPath } from '../utils/path-progress.util';

/**
 * Read access to career paths and their courses.
 * Placeholder: serves static data. Replace internals with ApiService calls later.
 */
@Injectable({ providedIn: 'root' })
export class CareerPathsService {
  readonly paths: readonly CareerPath[] = CAREER_PATHS;

  byId(id: string | null | undefined): CareerPath | null {
    return this.paths.find((p) => p.id === id) ?? null;
  }

  coursesFor(pathId: string, isMine: boolean): Course[] {
    const path = this.byId(pathId);
    return path ? coursesForPath(path, isMine) : [];
  }
}
