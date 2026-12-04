import { computed, inject, Injectable, signal } from '@angular/core';

import { SEED_LADDERS } from '../data/career-paths.data';
import { CareerPath, Course, StoredLadder } from '../models';
import { CourseRecords, coursesForPath, forLearner, toCourse } from '../utils/path-progress.util';
import { CourseCatalogueService } from './course-catalogue.service';

const STORAGE_KEY = 'skills-ladder.ladders';

const isText = (v: unknown): v is string => typeof v === 'string';
const isWhole = (v: unknown): v is number => Number.isInteger(v);

type LegacyCourse = { id: string; title: string; weight: number };
type SavedRung = StoredLadder['rungs'][number] & { courses?: LegacyCourse[] };

/** Ladders saved before paths referenced the catalogue kept whole courses on each rung. */
function migrate(ladder: StoredLadder): StoredLadder {
  const seed = SEED_LADDERS.find((l) => l.id === ladder.id);
  return {
    ...ladder,
    categoryIds: Array.isArray(ladder.categoryIds) ? ladder.categoryIds : (seed?.categoryIds ?? []),
    rungs: ladder.rungs.map((r: SavedRung) => ({
      name: r?.name,
      tagline: r?.tagline,
      courseIds: Array.isArray(r?.courseIds)
        ? r.courseIds
        : Array.isArray(r?.courses)
          ? r.courses.map((c) => c?.id)
          : [],
    })),
  };
}

/** Shape check, so a stale or hand-edited saved ladder is ignored rather than breaking the app. */
function isLadder(p: StoredLadder, id: string): boolean {
  const ids = [...p.rungs.flatMap((r) => r.courseIds), ...p.milestones.map((m) => m?.id)];
  return (
    p.id === id &&
    isText(p.name) &&
    isText(p.short) &&
    isText(p.icon) &&
    isText(p.blurb) &&
    Array.isArray(p.roles) &&
    p.roles.every(isText) &&
    Array.isArray(p.people) &&
    p.people.every(Array.isArray) &&
    p.categoryIds.every(isText) &&
    p.rungs.every((r) => isText(r.name) && isText(r.tagline) && r.courseIds.every(isText)) &&
    p.milestones.every(
      (m) =>
        isText(m?.id) &&
        isText(m.title) &&
        isWhole(m.xp) &&
        isWhole(m.afterRung) &&
        m.afterRung >= 0 &&
        m.afterRung < p.rungs.length
    ) &&
    // Progress and the editor key on these ids.
    new Set(ids).size === ids.length
  );
}

/** Courses an older saved ladder carried itself, for the catalogue to take in. */
function legacyCourses(ladder: StoredLadder): LegacyCourse[] {
  return ladder.rungs.flatMap((r: SavedRung) =>
    Array.isArray(r?.courses)
      ? r.courses.filter((c) => isText(c?.id) && isText(c.title) && isWhole(c.weight))
      : []
  );
}

/** Saved ladders by path id, plus legacy courses to import. Malformed ladders are ignored. */
function readSaved(): { ladders: Record<string, StoredLadder>; legacy: LegacyCourse[] } {
  const ladders: Record<string, StoredLadder> = {};
  const legacy: LegacyCourse[] = [];
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return { ladders, legacy };
    for (const [id, value] of Object.entries(saved)) {
      const p = value as StoredLadder | null;
      if (!p || !Array.isArray(p.rungs) || !Array.isArray(p.milestones)) continue;
      const ladder = migrate(p);
      if (!isLadder(ladder, id)) continue;
      ladders[id] = ladder;
      legacy.push(...legacyCourses(p));
    }
  } catch {
    // unreadable storage – fall back to the seed ladders
  }
  return { ladders, legacy };
}

/** Where a course sits on a path. */
export interface Placement {
  path: CareerPath;
  rungIndex: number;
}

/**
 * Career paths. Each ladder lists catalogue course ids, resolved here into full courses, so a
 * course edited in the catalogue changes on every path that uses it.
 * Placeholder: serves static data, with admin edits kept in this browser's storage. Replace
 * internals with ApiService calls once the ladder lives in the database.
 */
@Injectable({ providedIn: 'root' })
export class CareerPathsService {
  private readonly catalogue = inject(CourseCatalogueService);
  private readonly saved = signal<Record<string, StoredLadder>>({});

  constructor() {
    const { ladders, legacy } = readSaved();
    // Courses added on a ladder before the catalogue existed join it, keeping their ids.
    this.catalogue.importLegacy(legacy);
    this.saved.set(ladders);
  }

  /** An admin is editing a ladder and hasn't saved yet. */
  readonly unsavedEdits = signal(false);

  readonly paths = computed<readonly CareerPath[]>(() =>
    SEED_LADDERS.map((l) => this.saved()[l.id] ?? l).map((l) => ({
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

  /** Replaces a path's ladder, as edited by an admin on the path tree. */
  save(path: CareerPath): void {
    const ladder: StoredLadder = {
      ...structuredClone(path),
      rungs: path.rungs.map((r) => ({
        name: r.name,
        tagline: r.tagline,
        courseIds: r.courses.map((c) => c.id),
      })),
    };
    const saved = { ...this.saved(), [path.id]: ladder };
    this.saved.set(saved);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // storage unavailable (private mode) – edits last until reload
    }
  }
}
