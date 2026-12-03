import { computed, Injectable, signal } from '@angular/core';

import { SEED_CATEGORIES, SEED_COURSES, slug } from '../data/career-paths.data';
import { CatalogueCourse, CourseCategory } from '../models';
import { validWeight } from '../utils/tier.util';

const STORAGE_KEY = 'skills-ladder.catalogue';

/** Admin changes on top of the seeded catalogue: edited or added courses, added categories. */
interface CatalogueEdits {
  courses: Record<string, CatalogueCourse>;
  categories: CourseCategory[];
}

const isText = (v: unknown): v is string => typeof v === 'string';

function isCourse(c: CatalogueCourse | null, id: string): boolean {
  return (
    !!c &&
    c.id === id &&
    isText(c.title) &&
    isText(c.categoryId) &&
    validWeight(c.weight) &&
    isText(c.provider) &&
    isText(c.link) &&
    isText(c.description) &&
    Number.isFinite(c.price) &&
    isText(c.hours) &&
    Number.isInteger(c.lessons) &&
    typeof c.certificate === 'boolean' &&
    typeof c.archived === 'boolean'
  );
}

/** Saved edits; anything malformed is ignored rather than breaking the catalogue. */
function readEdits(): CatalogueEdits {
  try {
    const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as Partial<CatalogueEdits>;
    const courses = raw.courses && typeof raw.courses === 'object' ? raw.courses : {};
    return {
      courses: Object.fromEntries(Object.entries(courses).filter(([id, c]) => isCourse(c, id))),
      categories: Array.isArray(raw.categories)
        ? raw.categories.filter((c) => isText(c?.id) && isText(c.name))
        : [],
    };
  } catch {
    return { courses: {}, categories: [] };
  }
}

/** Form input for a new or edited course; the id and archived flag are managed here. */
export type CourseInput = Omit<CatalogueCourse, 'id' | 'archived'>;

/**
 * The company course catalogue. Every course exists here once; paths reference courses by id.
 * Placeholder: seeded from static data, with admin edits kept in this browser's storage.
 * Replace internals with ApiService calls once courses live in the database.
 */
@Injectable({ providedIn: 'root' })
export class CourseCatalogueService {
  private readonly edits = signal(readEdits());

  /** Every course, archived ones included (paths may still use them). */
  readonly courses = computed<readonly CatalogueCourse[]>(() => {
    const edited = this.edits().courses;
    const seedIds = new Set(SEED_COURSES.map((c) => c.id));
    return [
      ...SEED_COURSES.map((c) => edited[c.id] ?? c),
      ...Object.values(edited).filter((c) => !seedIds.has(c.id)),
    ];
  });

  /** Courses people can browse and add to paths. */
  readonly active = computed(() => this.courses().filter((c) => !c.archived));

  readonly categories = computed<readonly CourseCategory[]>(() =>
    [...SEED_CATEGORIES, ...this.edits().categories].sort((a, b) => a.name.localeCompare(b.name))
  );

  private readonly byIdMap = computed(() => new Map(this.courses().map((c) => [c.id, c])));
  private readonly categoryMap = computed(
    () => new Map(this.categories().map((c) => [c.id, c.name]))
  );

  byId(id: string | null | undefined): CatalogueCourse | null {
    return (id && this.byIdMap().get(id)) || null;
  }

  categoryName(id: string): string {
    return this.categoryMap().get(id) ?? 'Uncategorised';
  }

  /** Adds a course and returns it. */
  add(input: CourseInput): CatalogueCourse {
    const suffix = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    const course: CatalogueCourse = { ...clean(input), id: `course-${suffix}`, archived: false };
    this.saveCourse(course);
    return course;
  }

  update(id: string, input: CourseInput): void {
    const existing = this.byId(id);
    if (existing) this.saveCourse({ ...existing, ...clean(input) });
  }

  /**
   * Adds courses that existed only on a ladder (saved before the catalogue), keeping their ids
   * so learners' progress still matches. Courses already in the catalogue are left alone.
   */
  importLegacy(courses: { id: string; title: string; weight: number }[]): void {
    const missing = courses.filter((c) => !this.byId(c.id));
    if (!missing.length) return;
    const categoryId = this.addCategory('Imported from ladders').id;
    const added = Object.fromEntries(
      missing.map((c): [string, CatalogueCourse] => [
        c.id,
        {
          id: c.id,
          title: c.title,
          categoryId,
          weight: validWeight(c.weight) ? c.weight : 3,
          provider: '',
          link: '',
          description: '',
          price: 0,
          hours: '1h',
          lessons: 1,
          certificate: false,
          archived: false,
        },
      ])
    );
    this.persist({ ...this.edits(), courses: { ...this.edits().courses, ...added } });
  }

  /** Archived courses leave the catalogue and picker but stay on paths that use them. */
  setArchived(id: string, archived: boolean): void {
    const existing = this.byId(id);
    if (existing) this.saveCourse({ ...existing, archived });
  }

  /** Adds a category, or returns the existing one with the same name. */
  addCategory(name: string): CourseCategory {
    const trimmed = name.trim();
    const existing = this.categories().find((c) => c.name.toLowerCase() === trimmed.toLowerCase());
    if (existing) return existing;
    // A readable id when the name gives one that's free; otherwise a generated one.
    const base = slug(trimmed);
    const taken = (id: string) => this.categories().some((c) => c.id === id);
    const id = base && !taken(base) ? base : `category-${Date.now().toString(36)}`;
    const category = { id, name: trimmed };
    this.persist({ ...this.edits(), categories: [...this.edits().categories, category] });
    return category;
  }

  private saveCourse(course: CatalogueCourse): void {
    this.persist({ ...this.edits(), courses: { ...this.edits().courses, [course.id]: course } });
  }

  private persist(edits: CatalogueEdits): void {
    this.edits.set(edits);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(edits));
    } catch {
      // storage unavailable (private mode) – edits last until reload
    }
  }
}

function clean(input: CourseInput): CourseInput {
  return {
    ...input,
    title: input.title.trim(),
    provider: input.provider.trim(),
    link: input.link.trim(),
    description: input.description.trim(),
    hours: input.hours.trim(),
  };
}
