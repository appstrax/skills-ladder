import { computed, inject, Injectable, signal } from '@angular/core';

import { CareerPath, Course, StoredLadder } from '../models';
import { CourseRecords, coursesForPath, forLearner, toCourse } from '../utils/path-progress.util';
import { CourseCatalogueService, SaveResult } from './course-catalogue.service';

/** Where a course sits on a path. */
export interface Placement {
  path: CareerPath;
  rungIndex: number;
}

/**
 * Career paths. Each ladder lists catalogue course ids, resolved here into full courses, so a
 * course edited in the catalogue changes on every path that uses it.
 * The ladders come from the API through the catalogue, so an admin's edit reaches everyone.
 */
@Injectable({ providedIn: 'root' })
export class CareerPathsService {
  private readonly catalogue = inject(CourseCatalogueService);
  /** An admin is editing a ladder and hasn't saved yet. */
  readonly unsavedEdits = signal(false);

  readonly paths = computed<readonly CareerPath[]>(() =>
    this.catalogue.ladders().map((l) => ({
      ...l,
      rungs: l.rungs.map((r) => ({
        name: r.name,
        tagline: r.tagline,
        // A course missing from the catalogue is skipped rather than breaking the tree.
        courses: r.courseIds.flatMap((id) => this.catalogue.byId(id) ?? []),
      })),
    }))
  );

  byId(id: string | null | undefined): CareerPath | null {
    return this.paths().find((p) => p.id === id) ?? null;
  }

  /** A path's courses as the learner sees them (archived ones only if they finished them). */
  coursesFor(pathId: string, records: CourseRecords): Course[] {
    const path = this.byId(pathId);
    if (!path) return [];
    return coursesForPath(forLearner(path, records), records, (id) =>
      this.catalogue.categoryName(id)
    );
  }

  /** Every place each course sits, in path order. */
  private readonly placements = computed(() => {
    const map = new Map<string, Placement[]>();
    for (const path of this.paths()) {
      path.rungs.forEach((r, rungIndex) =>
        r.courses.forEach((c) => map.set(c.id, [...(map.get(c.id) ?? []), { path, rungIndex }]))
      );
    }
    return map;
  });

  /** Where a course sits: on the preferred path if it's there, else the first path with it. */
  placement(courseId: string, preferPathId?: string | null): Placement | null {
    const all = this.placements().get(courseId) ?? [];
    return all.find((p) => p.path.id === preferPathId) ?? all[0] ?? null;
  }

  /** One catalogue course with the learner's progress, placed on the preferred path if there. */
  course(courseId: string, records: CourseRecords, preferPathId?: string | null): Course | null {
    const course = this.catalogue.byId(courseId);
    if (!course) return null;
    return toCourse(
      course,
      records,
      this.catalogue.categoryName(course.categoryId),
      this.placement(courseId, preferPathId)
    );
  }

  /** Replaces a path's ladder for everyone, as edited by an admin. */
  save(path: CareerPath): Promise<SaveResult> {
    const ladder: StoredLadder = {
      ...structuredClone(path),
      rungs: path.rungs.map((r) => ({
        name: r.name,
        tagline: r.tagline,
        courseIds: r.courses.map((c) => c.id),
      })),
    };
    return this.catalogue.saveLadder(ladder);
  }
}
