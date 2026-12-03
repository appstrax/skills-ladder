import { computed, Injectable, signal } from '@angular/core';

import { CAREER_PATHS } from '../data/career-paths.data';
import { CareerPath, Course } from '../models';
import { CourseRecords, coursesForPath, rungCourses } from '../utils/path-progress.util';
import { validWeight } from '../utils/tier.util';

const STORAGE_KEY = 'skills-ladder.ladders';

const isText = (v: unknown): v is string => typeof v === 'string';
const isWhole = (v: unknown): v is number => Number.isInteger(v);

/** Shape check, so a stale or hand-edited saved ladder is ignored rather than breaking the app. */
function isLadder(value: unknown, id: string): value is CareerPath {
  const p = value as CareerPath | null;
  return (
    !!p &&
    p.id === id &&
    isText(p.name) &&
    isText(p.short) &&
    isText(p.icon) &&
    isText(p.blurb) &&
    Array.isArray(p.roles) &&
    p.roles.every(isText) &&
    Array.isArray(p.people) &&
    p.people.every(Array.isArray) &&
    Array.isArray(p.milestones) &&
    p.milestones.every(
      (m) =>
        isText(m?.id) &&
        isText(m.title) &&
        isWhole(m.xp) &&
        isWhole(m.afterRung) &&
        m.afterRung >= 0 &&
        m.afterRung < p.rungs?.length
    ) &&
    Array.isArray(p.rungs) &&
    p.rungs.every(
      (r) =>
        isText(r?.name) &&
        isText(r.tagline) &&
        Array.isArray(r.modules) &&
        r.modules.every(
          (m) =>
            isText(m?.title) &&
            isText(m.description) &&
            Array.isArray(m.courses) &&
            m.courses.every((c) => isText(c?.id) && isText(c.title) && validWeight(c.weight))
        )
    )
  );
}

/** Course and milestone ids must be unique: progress and the editor both key on them. */
function hasUniqueIds(p: CareerPath): boolean {
  const ids = [...p.rungs.flatMap(rungCourses), ...p.milestones].map((x) => x.id);
  return new Set(ids).size === ids.length;
}

/** Ladders saved from the admin editor, by path id. Anything malformed is ignored. */
function readSaved(): Record<string, CareerPath> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return {};
    return Object.fromEntries(
      Object.entries(saved).filter(([id, path]) => isLadder(path, id) && hasUniqueIds(path))
    ) as Record<string, CareerPath>;
  } catch {
    return {};
  }
}

/**
 * Career paths and their courses.
 * Placeholder: serves static data, with admin edits kept in this browser's storage. Replace
 * internals with ApiService calls once the ladder lives in the database.
 */
@Injectable({ providedIn: 'root' })
export class CareerPathsService {
  private readonly saved = signal(readSaved());

  readonly paths = computed<readonly CareerPath[]>(() =>
    CAREER_PATHS.map((p) => this.saved()[p.id] ?? p)
  );

  byId(id: string | null | undefined): CareerPath | null {
    return this.paths().find((p) => p.id === id) ?? null;
  }

  coursesFor(pathId: string, records: CourseRecords): Course[] {
    const path = this.byId(pathId);
    return path ? coursesForPath(path, records) : [];
  }

  /** Replaces a path's ladder, as edited by an admin. */
  save(path: CareerPath): void {
    const saved = { ...this.saved(), [path.id]: structuredClone(path) };
    this.saved.set(saved);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // storage unavailable (private mode) – edits last until reload
    }
  }
}
