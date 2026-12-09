import { computed, inject, Injectable, signal } from '@angular/core';

import type {
  Catalogue,
  CourseInput,
  OnboardingCourse,
  OnboardingCourseInput,
  StoredLadder,
} from '@shared/catalogue';
import { COMPANY_COURSE_XP } from '@shared/learner-api';

import {
  SEED_CATEGORIES,
  SEED_COURSES,
  SEED_LADDERS,
  SEED_ONBOARDING,
} from '../data/career-paths.data';
import { CatalogueCourse, CompanyCourse, CourseCategory } from '../models';
import { ApiError } from './api-client';
import { CatalogueApiService } from './catalogue-api.service';

export type { CourseInput, OnboardingCourseInput };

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

function cleanOnboarding(input: OnboardingCourseInput): OnboardingCourseInput {
  return {
    ...input,
    title: input.title.trim(),
    summary: input.summary.trim(),
    steps: input.steps.map((s) => ({
      ...s,
      title: s.title.trim(),
      instructions: s.instructions.trim(),
      expected: s.expected.trim(),
    })),
  };
}

/** Shown for an admin change made before the catalogue has come from the API. */
const NOT_LOADED = 'The catalogue hasn’t loaded yet. Refresh the page and try again.';

/**
 * The company course catalogue and the career path ladders, from the API. Every course exists
 * once; paths reference courses by id. Shows the default catalogue until the API answers, and
 * takes the API's copy after every admin change, so everyone sees the same ladders.
 *
 * Admin changes wait for the API's copy: one built on the defaults would overwrite every change
 * admins have made. Replies are numbered when sent, and one older than the copy shown is
 * dropped, so a slow reload can't bring back a ladder from before a save.
 */
@Injectable({ providedIn: 'root' })
export class CourseCatalogueService {
  private readonly api = inject(CatalogueApiService);

  private readonly catalogue = signal<Catalogue>({
    categories: SEED_CATEGORIES,
    courses: SEED_COURSES,
    paths: SEED_LADDERS,
    onboarding: SEED_ONBOARDING,
  });
  /** The API's copy has been shown at least once. */
  private readonly loaded = signal(false);
  private sent = 0;
  private shown = 0;

  /** Every course, archived ones included (paths may still use them). */
  readonly courses = computed<readonly CatalogueCourse[]>(() => this.catalogue().courses);

  /** Courses people can browse and add to paths. */
  readonly active = computed(() => this.courses().filter((c) => !c.archived));

  readonly categories = computed<readonly CourseCategory[]>(() =>
    [...this.catalogue().categories].sort((a, b) => a.name.localeCompare(b.name))
  );

  /** The ladders as stored: rungs list course ids. */
  readonly ladders = computed<readonly StoredLadder[]>(() => this.catalogue().paths);

  /** Company onboarding courses in order, archived ones included. */
  readonly onboarding = computed<readonly OnboardingCourse[]>(() => this.catalogue().onboarding);

  /** The onboarding courses learners do now, in order, each with its XP. */
  readonly companyCourses = computed<readonly CompanyCourse[]>(() =>
    this.onboarding()
      .filter((c) => !c.archived)
      .map(({ archived: _archived, ...c }) => ({ ...c, xp: COMPANY_COURSE_XP }))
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

  /** Loads the catalogue. Keeps what's shown if the API can't answer. */
  async load(): Promise<void> {
    try {
      // Only a whole catalogue replaces what's shown.
      await this.numbered(
        () => this.api.get(),
        (c) => c,
        (c) => [c.paths, c.courses, c.categories, c.onboarding].every(Array.isArray)
      );
    } catch {
      // unreachable or signed out – what's shown stays until the next load
    }
  }

  /** Adds a course; resolves to it, or to the error to show. */
  async add(input: CourseInput): Promise<CatalogueCourse | string> {
    if (!this.loaded()) return NOT_LOADED;
    try {
      const { course } = await this.numbered(
        () => this.api.addCourse(clean(input)),
        (r) => r.catalogue
      );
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
    if (!this.loaded()) return NOT_LOADED;
    try {
      const { category } = await this.numbered(
        () => this.api.addCategory(name.trim()),
        (r) => r.catalogue
      );
      return category;
    } catch (error) {
      return messageOf(error);
    }
  }

  /** Adds an onboarding course at the end; resolves to it, or to the error to show. */
  async addOnboarding(input: OnboardingCourseInput): Promise<OnboardingCourse | string> {
    if (!this.loaded()) return NOT_LOADED;
    try {
      const { course } = await this.numbered(
        () => this.api.addOnboarding(cleanOnboarding(input)),
        (r) => r.catalogue
      );
      return course;
    } catch (error) {
      return messageOf(error);
    }
  }

  updateOnboarding(id: string, input: OnboardingCourseInput): Promise<SaveResult> {
    return this.save(() => this.api.updateOnboarding(id, cleanOnboarding(input)));
  }

  /** Archived onboarding courses leave onboarding; learners keep what they earned. */
  setOnboardingArchived(id: string, archived: boolean): Promise<SaveResult> {
    return this.save(() => this.api.setOnboardingArchived(id, archived));
  }

  /** Replaces a path's ladder for everyone. */
  saveLadder(ladder: StoredLadder): Promise<SaveResult> {
    return this.save(() => this.api.saveLadder(ladder));
  }

  private async save(call: () => Promise<Catalogue>): Promise<SaveResult> {
    if (!this.loaded()) return NOT_LOADED;
    try {
      await this.numbered(call, (c) => c);
      return null;
    } catch (error) {
      // Refused as out of date: take the newer copy, so the next change starts from it.
      if (error instanceof ApiError && error.status === 409) void this.load();
      return messageOf(error);
    }
  }

  /** Sends a call and shows the catalogue its reply carries, unless a newer one is shown. */
  private async numbered<T>(
    call: () => Promise<T>,
    catalogueOf: (reply: T) => Catalogue,
    usable: (c: Catalogue) => boolean = () => true
  ): Promise<T> {
    const n = ++this.sent;
    const reply = await call();
    const catalogue = catalogueOf(reply);
    if (n > this.shown && usable(catalogue)) {
      this.shown = n;
      this.catalogue.set(catalogue);
      this.loaded.set(true);
    }
    return reply;
  }
}
