import { TestBed } from '@angular/core/testing';

import { DEFAULT_PATH_ID } from '../data/career-paths.data';
import { CareerPathsService } from '../services/career-paths.service';
import { SessionStore } from './session.store';

describe('SessionStore completion celebrations', () => {
  let store: InstanceType<typeof SessionStore>;

  /** A course the seed leaves unfinished, so finishing it is the learner's own work. */
  function unfinishedCourse() {
    const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
    return path.rungs.flatMap((r) => r.courses).find((c) => !store.courseRecords()[c.id])!;
  }

  beforeEach(() => {
    store = TestBed.inject(SessionStore);
    store.skipCompanyOnboarding();
    store.choosePath(DEFAULT_PATH_ID);
  });

  it('does not celebrate placeholder progress from choosing a path', () => {
    expect(Object.values(store.courseRecords()).some((r) => r.progress >= 100)).toBe(true);
    expect(store.pendingCelebrations()).toEqual([]);
  });

  it('queues a course the learner finishes, once', () => {
    const course = unfinishedCourse();
    store.finishCourse(course);
    store.finishCourse(course);
    expect(store.pendingCelebrations()).toEqual([course.id]);
  });

  it('forgets a course once it has been celebrated', () => {
    const course = unfinishedCourse();
    store.finishCourse(course);
    store.markCelebrated(course.id);
    expect(store.pendingCelebrations()).toEqual([]);
  });

  it('saves the queue so a reload still celebrates', () => {
    const course = unfinishedCourse();
    store.finishCourse(course);
    TestBed.tick();
    const saved = JSON.parse(localStorage.getItem('skills-ladder.session')!);
    expect(saved.pendingCelebrations).toEqual([course.id]);
  });

  it('clears the queue on log out', () => {
    store.finishCourse(unfinishedCourse());
    store.logOut();
    expect(store.pendingCelebrations()).toEqual([]);
  });
});
