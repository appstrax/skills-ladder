import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, describe, expect, it } from 'vitest';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CatalogueApiService } from '../../../../core/services/catalogue-api.service';
import { fakeCatalogueApi } from '../../../../core/services/catalogue-api.testing';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { AddCoursePanel } from './add-course-panel';

describe('AddCoursePanel', () => {
  let panel: AddCoursePanel;
  let paths: CareerPathsService;
  let catalogue: CourseCatalogueService;

  beforeEach(async () => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: CatalogueApiService, useValue: fakeCatalogueApi() },
      ],
    });
    paths = TestBed.inject(CareerPathsService);
    catalogue = TestBed.inject(CourseCatalogueService);
    // As the app shell does: admin changes wait for the API's copy of the catalogue.
    await catalogue.load();
    panel = TestBed.createComponent(AddCoursePanel).componentInstance;
  });

  /** A catalogue course that isn't on the second path yet. */
  function freeCourseFor(pathId: string) {
    const onPath = new Set(paths.byId(pathId)!.rungs.flatMap((r) => r.courses.map((c) => c.id)));
    return catalogue.active().find((c) => !onPath.has(c.id))!;
  }

  it('places the course on the chosen path and rung, even when its points change', async () => {
    const target = paths.paths()[1];
    const course = freeCourseFor(target.id);
    let message = '';
    panel.added.subscribe((m) => (message = m));

    panel.courseId.set(course.id);
    panel.chosenPathId.set(target.id);
    panel.rungIndex.set(1);
    panel.weight.set(course.weight === 5 ? 6 : 5);
    await panel.submit();

    const rung = paths.byId(target.id)!.rungs[1];
    expect(rung.courses.map((c) => c.id)).toContain(course.id);
    expect(catalogue.byId(course.id)!.weight).toBe(panel.weight());
    expect(message).toContain(`${target.name}, rung 2`);
  });

  it('refuses a course that is already on the path, and leaves the path alone', async () => {
    const path = paths.paths()[0];
    const onIt = path.rungs[0].courses[0];
    const before = JSON.stringify(paths.byId(path.id));

    panel.courseId.set(onIt.id);
    panel.chosenPathId.set(path.id);
    await panel.submit();

    expect(panel.error()).toMatch(/already on/);
    expect(JSON.stringify(paths.byId(path.id))).toBe(before);
  });
});
