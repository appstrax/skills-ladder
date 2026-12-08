import { TestBed } from '@angular/core/testing';

import { DEFAULT_PATH_ID, SEED_COURSES } from '../../../../core/data/career-paths.data';
import { CatalogueCourse, CareerPath } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { CourseForm, Placement } from './course-form';

describe('CourseForm placing a new course on a path', () => {
  const made: CatalogueCourse = { ...SEED_COURSES[0], id: 'course-new', title: 'Writing runbooks' };
  let save: ReturnType<typeof vi.spyOn>;

  function render() {
    const fixture = TestBed.createComponent(CourseForm);
    fixture.componentRef.setInput('placeable', true);
    const form = fixture.componentInstance;
    const placed: Placement[] = [];
    const saved: string[] = [];
    form.placed.subscribe((p) => placed.push(p));
    form.saved.subscribe((id) => saved.push(id));
    const { id: _id, archived: _archived, ...input } = made;
    form.value.set(input);
    return { form, placed, saved };
  }

  beforeEach(() => {
    vi.spyOn(TestBed.inject(CourseCatalogueService), 'add').mockResolvedValue(made);
    save = vi.spyOn(TestBed.inject(CareerPathsService), 'save').mockResolvedValue(null);
  });

  it('adds the course to the chosen rung', async () => {
    const { form, placed, saved } = render();
    form.placePathId.set(DEFAULT_PATH_ID);
    form.placeRung.set(2);
    await form.submit();

    const ladder = save.mock.calls[0][0] as CareerPath;
    expect(ladder.id).toBe(DEFAULT_PATH_ID);
    expect(ladder.rungs[2].courses.at(-1)?.id).toBe('course-new');
    expect(placed).toEqual([
      {
        ok: true,
        message: 'Added Writing runbooks to Platform Engineering, rung 3 (Intermediate)',
      },
    ]);
    expect(saved).toEqual(['course-new']);
  });

  // The course exists by then; sending the form again would make a second copy.
  it('still closes with the course added when the path refuses it, and says so', async () => {
    save.mockResolvedValue('Someone changed this path since you opened it.');
    const { form, placed, saved } = render();
    form.placePathId.set(DEFAULT_PATH_ID);
    await form.submit();
    expect(placed[0].ok).toBe(false);
    expect(placed[0].message).toContain('but not to Platform Engineering');
    expect(saved).toEqual(['course-new']);
  });

  it('leaves the course off every path when none is chosen', async () => {
    const { form, placed, saved } = render();
    await form.submit();
    expect(save).not.toHaveBeenCalled();
    expect(placed).toEqual([]);
    expect(saved).toEqual(['course-new']);
  });

  it('starts each newly chosen path on its first rung', () => {
    const { form } = render();
    form.placePathId.set(DEFAULT_PATH_ID);
    form.placeRung.set(3);
    form.placePathId.set('security');
    expect(form.placeRung()).toBe(0);
  });
});
