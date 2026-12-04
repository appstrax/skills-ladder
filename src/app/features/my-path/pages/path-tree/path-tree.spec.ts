import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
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
