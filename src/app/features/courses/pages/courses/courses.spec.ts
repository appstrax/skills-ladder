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
});
