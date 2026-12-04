import type { Catalogue, CourseInput, StoredLadder } from '@shared/catalogue';

import { SEED_CATEGORIES, SEED_COURSES, SEED_LADDERS } from '../data/career-paths.data';
import { CatalogueApiService } from './catalogue-api.service';

/**
 * Test helper: the catalogue API in memory, starting from the defaults and answering like the
 * real one with the whole catalogue after each change.
 */
export function fakeCatalogueApi(): CatalogueApiService {
  let catalogue: Catalogue = structuredClone({
    categories: SEED_CATEGORIES,
    courses: SEED_COURSES,
    paths: SEED_LADDERS,
  });
  const answer = () => structuredClone(catalogue);
  const fake: Pick<CatalogueApiService, keyof CatalogueApiService> = {
    get: async () => answer(),
    saveLadder: async (ladder: StoredLadder) => {
      catalogue.paths = catalogue.paths.map((p) => (p.id === ladder.id ? ladder : p));
      return answer();
    },
    addCourse: async (input: CourseInput) => {
      const course = { ...input, id: `course-${catalogue.courses.length}`, archived: false };
      catalogue = { ...catalogue, courses: [...catalogue.courses, course] };
      return { course, catalogue: answer() };
    },
    updateCourse: async (id: string, input: CourseInput) => {
      catalogue.courses = catalogue.courses.map((c) => (c.id === id ? { ...c, ...input } : c));
      return answer();
    },
    setArchived: async (id: string, archived: boolean) => {
      catalogue.courses = catalogue.courses.map((c) => (c.id === id ? { ...c, archived } : c));
      return answer();
    },
    addCategory: async (name: string) => {
      const category = { id: name.toLowerCase().replace(/\W+/g, '-'), name };
      catalogue.categories = [...catalogue.categories, category];
      return { category, catalogue: answer() };
    },
  };
  return fake as CatalogueApiService;
}
