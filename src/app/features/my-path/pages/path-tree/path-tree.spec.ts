import { TestBed } from '@angular/core/testing';
import { NavigationEnd, provideRouter, Router, Scroll } from '@angular/router';
import { Subject } from 'rxjs';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { PathTreeView } from '../../components/path-tree-view/path-tree-view';
import { PathTree } from './path-tree';

describe('PathTree drawer navigation', () => {
  let tree: PathTree;
  let navigate: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const fixture = TestBed.createComponent(PathTree);
    fixture.componentRef.setInput('pathId', DEFAULT_PATH_ID);
    tree = fixture.componentInstance;
  });

  // Opening or closing a drawer only changes the query; the learner keeps their place on the tree.
  it('opens and closes drawers without scrolling the page', () => {
    tree.openCourse('a');
    tree.openStage('s');
    tree.close();
    expect(navigate).toHaveBeenCalledTimes(3);
    for (const [, extras] of navigate.mock.calls) {
      expect(extras).toEqual(expect.objectContaining({ scroll: 'manual' }));
    }
  });
});

describe('PathTree arriving from a course', () => {
  it('scrolls to the linked course once the router has scrolled, not on later clicks', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const events = new Subject<Scroll>();
    vi.spyOn(TestBed.inject(Router), 'events', 'get').mockReturnValue(events);
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    const reveal = vi.spyOn(PathTreeView.prototype, 'reveal').mockImplementation(() => {});
    const [first, second] = TestBed.inject(CareerPathsService)
      .byId(DEFAULT_PATH_ID)!
      .rungs.flatMap((r) => r.courses);

    const fixture = TestBed.createComponent(PathTree);
    fixture.componentRef.setInput('pathId', DEFAULT_PATH_ID);
    fixture.componentRef.setInput('course', first.id);
    await fixture.whenStable();
    // The router scrolls to the top just after arriving; revealing before that would be undone.
    expect(reveal).not.toHaveBeenCalled();

    events.next(new Scroll(new NavigationEnd(1, '/', '/'), null, null));
    await fixture.whenStable();
    expect(reveal).toHaveBeenCalledExactlyOnceWith(first.id);

    fixture.componentRef.setInput('course', second.id);
    await fixture.whenStable();
    expect(reveal).toHaveBeenCalledTimes(1);
  });
});

describe('PathTree selection', () => {
  it('marks the course whose drawer is open on the tree', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    const id = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!.rungs[0].courses[0].id;

    const fixture = TestBed.createComponent(PathTree);
    fixture.componentRef.setInput('pathId', DEFAULT_PATH_ID);
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedId()).toBeNull();

    fixture.componentRef.setInput('course', id);
    await fixture.whenStable();
    expect(fixture.componentInstance.selectedId()).toBe(id);
  });
});

describe('PathTree arriving at a rung', () => {
  it('scrolls to the rung picked on the paths overview, once the router has scrolled', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const events = new Subject<Scroll>();
    vi.spyOn(TestBed.inject(Router), 'events', 'get').mockReturnValue(events);
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    const revealRung = vi.spyOn(PathTreeView.prototype, 'revealRung').mockImplementation(() => {});

    const fixture = TestBed.createComponent(PathTree);
    fixture.componentRef.setInput('pathId', DEFAULT_PATH_ID);
    // The link names the rung as learners see it: "Rung 3" is ?rung=3.
    fixture.componentRef.setInput('rung', '3');
    await fixture.whenStable();
    expect(revealRung).not.toHaveBeenCalled();

    events.next(new Scroll(new NavigationEnd(1, '/', '/'), null, null));
    await fixture.whenStable();
    expect(revealRung).toHaveBeenCalledExactlyOnceWith(2);
  });
});
