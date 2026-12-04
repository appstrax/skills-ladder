import { inject, Injectable } from '@angular/core';

import type {
  Catalogue,
  CatalogueCourse,
  CourseCategory,
  CourseInput,
  StoredLadder,
} from '@shared/catalogue';

import { ApiClient } from './api-client';

/** The course catalogue and ladders on the API. Admin changes answer with the whole catalogue. */
@Injectable({ providedIn: 'root' })
export class CatalogueApiService {
  private readonly api = inject(ApiClient);

  get(): Promise<Catalogue> {
    return this.api.get<Catalogue>('/api/catalogue');
  }

  saveLadder(ladder: StoredLadder): Promise<Catalogue> {
    return this.api.send<Catalogue>(
      'PUT',
      `/api/admin/paths/${encodeURIComponent(ladder.id)}`,
      ladder
    );
  }

  addCourse(input: CourseInput): Promise<{ course: CatalogueCourse; catalogue: Catalogue }> {
    return this.api.send('POST', '/api/admin/courses', input);
  }

  updateCourse(id: string, input: CourseInput): Promise<Catalogue> {
    return this.api.send<Catalogue>('PUT', `/api/admin/courses/${encodeURIComponent(id)}`, input);
  }

  setArchived(id: string, archived: boolean): Promise<Catalogue> {
    const url = `/api/admin/courses/${encodeURIComponent(id)}/archive`;
    return this.api.send<Catalogue>('POST', url, { archived });
  }

  addCategory(name: string): Promise<{ category: CourseCategory; catalogue: Catalogue }> {
    return this.api.send('POST', '/api/admin/categories', { name });
  }
}
