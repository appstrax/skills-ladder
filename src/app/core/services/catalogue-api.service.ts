import { inject, Injectable } from '@angular/core';

import type {
  Catalogue,
  CatalogueCourse,
  CourseCategory,
  CourseInput,
  OnboardingCourse,
  OnboardingCourseInput,
  StoredLadder,
} from '@shared/catalogue';

import { ApiClient } from './api-client';

/** The course catalogue and ladders on the API. Admin changes answer with the whole catalogue. */
@Injectable({ providedIn: 'root' })
export class CatalogueApiService {
  private readonly api = inject(ApiClient);

  get(): Promise<Catalogue> {
    return this.api.getJson<Catalogue>('/api/catalogue');
  }

  saveLadder(ladder: StoredLadder): Promise<Catalogue> {
    return this.api.sendJson<Catalogue>(
      'PUT',
      `/api/admin/paths/${encodeURIComponent(ladder.id)}`,
      ladder
    );
  }

  addCourse(input: CourseInput): Promise<{ course: CatalogueCourse; catalogue: Catalogue }> {
    return this.api.sendJson('POST', '/api/admin/courses', input);
  }

  updateCourse(id: string, input: CourseInput): Promise<Catalogue> {
    return this.api.sendJson<Catalogue>(
      'PUT',
      `/api/admin/courses/${encodeURIComponent(id)}`,
      input
    );
  }

  setArchived(id: string, archived: boolean): Promise<Catalogue> {
    const url = `/api/admin/courses/${encodeURIComponent(id)}/archive`;
    return this.api.sendJson<Catalogue>('POST', url, { archived });
  }

  addCategory(name: string): Promise<{ category: CourseCategory; catalogue: Catalogue }> {
    return this.api.sendJson('POST', '/api/admin/categories', { name });
  }

  addOnboarding(
    input: OnboardingCourseInput
  ): Promise<{ course: OnboardingCourse; catalogue: Catalogue }> {
    return this.api.sendJson('POST', '/api/admin/onboarding-courses', input);
  }

  updateOnboarding(id: string, input: OnboardingCourseInput): Promise<Catalogue> {
    const url = `/api/admin/onboarding-courses/${encodeURIComponent(id)}`;
    return this.api.sendJson<Catalogue>('PUT', url, input);
  }

  setOnboardingArchived(id: string, archived: boolean): Promise<Catalogue> {
    const url = `/api/admin/onboarding-courses/${encodeURIComponent(id)}/archive`;
    return this.api.sendJson<Catalogue>('POST', url, { archived });
  }
}
