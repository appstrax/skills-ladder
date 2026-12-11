import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { Courses } from './courses';

describe('Courses', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  function render(path?: string) {
    const fixture = TestBed.createComponent(Courses);
    if (path) fixture.componentRef.setInput('path', path);
    return fixture.componentInstance;
  }

  const ordered = (list: { weight: number; title: string }[]) =>
    list.every(
      (c, i) =>
        i === 0 ||
        list[i - 1].weight < c.weight ||
        (list[i - 1].weight === c.weight && list[i - 1].title.localeCompare(c.title) <= 0)
    );

  // Easiest first, whether showing the whole catalogue or one path.
  it('lists courses by difficulty, then by title', () => {
    const all = render().courses();
    expect(all.length).toBe(25);
    expect(ordered(all)).toBe(true);
    expect(all[0].weight).toBe(1);
    expect(all.at(-1)!.weight).toBe(9);

    const onePath = render(DEFAULT_PATH_ID).courses();
    expect(onePath.length).toBe(5);
    expect(ordered(onePath)).toBe(true);
  });

  // Every course sits together; the path filter narrows to a path or to the standalone ones.
  it('filters by path, or to the courses on no path', () => {
    const page = render();
    const everything = page.courses();
    const fixture = TestBed.createComponent(Courses);
    fixture.componentRef.setInput('standalone', '1');
    const none = fixture.componentInstance.courses();
    const onPath = everything.filter((c) => c.pathId !== null);
    expect(none.every((c) => c.pathId === null)).toBe(true);
    expect(onPath.length + none.length).toBe(everything.length);

    const one = render(DEFAULT_PATH_ID).courses();
    expect(one.every((c) => c.pathId === DEFAULT_PATH_ID)).toBe(true);
  });

  it('filters by an XP group', () => {
    const page = render();
    const fixture = TestBed.createComponent(Courses);
    fixture.componentRef.setInput('xp', '300-500');
    const picked = fixture.componentInstance.courses();
    expect(picked.length).toBeGreaterThan(0);
    expect(picked.length).toBeLessThan(page.courses().length);
    expect(picked.every((c) => c.xp >= 300 && c.xp <= 500)).toBe(true);
  });
});
