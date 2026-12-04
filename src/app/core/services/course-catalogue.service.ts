import { computed, inject, Injectable, signal } from '@angular/core';

import type { Catalogue, CourseInput, StoredLadder } from '@shared/catalogue';

import { SEED_CATEGORIES, SEED_COURSES, SEED_LADDERS } from '../data/career-paths.data';
import { CatalogueCourse, CourseCategory } from '../models';
import { ApiError } from './api-client';
import { CatalogueApiService } from './catalogue-api.service';

export type { CourseInput };

/** What a change resolves to: the error to show, or null when it was saved. */
export type SaveResult = string | null;

const messageOf = (error: unknown): string =>
  error instanceof ApiError ? error.message : 'Something went wrong. Try again.';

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

/**
 * The company course catalogue and the career path ladders, from the API. Every course exists
 * once; paths reference courses by id. Shows the default catalogue until the API answers, and
 * takes the API's copy after every admin change, so everyone sees the same ladders.
 */
@Injectable({ providedIn: 'root' })
export class CourseCatalogueService {
  private readonly api = inject(CatalogueApiService);

  private readonly catalogue = signal<Catalogue>({
    categories: SEED_CATEGORIES,
    courses: SEED_COURSES,
    paths: SEED_LADDERS,
  });

  /** Every course, archived ones included (paths may still use them). */
  readonly courses = computed<readonly CatalogueCourse[]>(() => this.catalogue().courses);

  /** Courses people can browse and add to paths. */
  readonly active = computed(() => this.courses().filter((c) => !c.archived));

  readonly categories = computed<readonly CourseCategory[]>(() =>
    [...this.catalogue().categories].sort((a, b) => a.name.localeCompare(b.name))
  );

  /** The ladders as stored: rungs list course ids. */
  readonly ladders = computed<readonly StoredLadder[]>(() => this.catalogue().paths);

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

  /** Loads the catalogue. Keeps what's shown if the API can't answer. */
  async load(): Promise<void> {
    try {
      const catalogue = await this.api.get();
      // Only a whole catalogue replaces what's shown.
      if ([catalogue.paths, catalogue.courses, catalogue.categories].every(Array.isArray)) {
        this.catalogue.set(catalogue);
      }
    } catch {
      // unreachable or signed out – the defaults stay until the next load
    }
  }

  /** Adds a course; resolves to it, or to the error to show. */
  async add(input: CourseInput): Promise<CatalogueCourse | string> {
    try {
      const { course, catalogue } = await this.api.addCourse(clean(input));
      this.catalogue.set(catalogue);
      return course;
    } catch (error) {
      return messageOf(error);
    }
  }

  update(id: string, input: CourseInput): Promise<SaveResult> {
    return this.save(() => this.api.updateCourse(id, clean(input)));
  }

  /** Archived courses leave the catalogue and picker but stay on paths that use them. */
  setArchived(id: string, archived: boolean): Promise<SaveResult> {
    return this.save(() => this.api.setArchived(id, archived));
  }

  /** Adds a category, or finds the one with that name; resolves to it, or to the error. */
  async addCategory(name: string): Promise<CourseCategory | string> {
    try {
      const { category, catalogue } = await this.api.addCategory(name.trim());
      this.catalogue.set(catalogue);
      return category;
    } catch (error) {
      return messageOf(error);
    }
  }

  /** Replaces a path's ladder for everyone. */
  saveLadder(ladder: StoredLadder): Promise<SaveResult> {
    return this.save(() => this.api.saveLadder(ladder));
  }

  private async save(call: () => Promise<Catalogue>): Promise<SaveResult> {
    try {
      this.catalogue.set(await call());
      return null;
    } catch (error) {
      return messageOf(error);
    }
  }
}
