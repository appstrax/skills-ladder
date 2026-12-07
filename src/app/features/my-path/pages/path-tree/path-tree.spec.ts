import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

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
  it('scrolls the tree to the linked course once, not on later clicks', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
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
    expect(reveal).toHaveBeenCalledExactlyOnceWith(first.id);

    fixture.componentRef.setInput('course', second.id);
    await fixture.whenStable();
    expect(reveal).toHaveBeenCalledTimes(1);
  });
});
