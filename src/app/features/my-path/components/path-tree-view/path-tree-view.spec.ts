import { Component, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { PathCourse } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { finishVerified } from '../../../../core/state/session.store.testing';
import { TreeContext } from '../../models/path-tree.model';
import { PathTreeView } from './path-tree-view';

@Component({
  imports: [PathTreeView],
  template: `<app-path-tree-view
    [path]="path"
    [context]="context()"
    [celebrating]="session.pendingCelebrations()"
    [paused]="paused()" />`,
})
class Host {
  readonly session = inject(SessionStore);
  readonly path = inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
  readonly paused = signal(false);
  context(): TreeContext {
    return { records: this.session.courseRecords(), signedOff: [], mine: true };
  }
}

// Reduced motion makes a celebration finish synchronously, so these tests need no timers.
describe('PathTreeView celebrations', () => {
  let session: InstanceType<typeof SessionStore>;
  let course: PathCourse;
  let markCelebrated: ReturnType<typeof vi.spyOn>;

  async function render(): Promise<{ fixture: ComponentFixture<Host>; tree: PathTreeView }> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, tree: fixture.debugElement.children[0].componentInstance };
  }

  beforeEach(() => {
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }));
    session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
    course = path.rungs.flatMap((r) => r.courses).find((c) => !session.courseRecords()[c.id])!;
    finishVerified(session, course);
    markCelebrated = vi.spyOn(session, 'markCelebrated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('marks a finished course celebrated once when reduced motion skips its scene', async () => {
    const { fixture, tree } = await render();
    tree.cardInView(course.id, true);
    await fixture.whenStable();

    expect(markCelebrated).toHaveBeenCalledTimes(1);
    expect(session.pendingCelebrations()).toEqual([]);
  });

  it('waits while the tree is covered, then celebrates once it is uncovered', async () => {
    const { fixture, tree } = await render();
    fixture.componentInstance.paused.set(true);
    await fixture.whenStable();
    tree.cardInView(course.id, true);
    await fixture.whenStable();
    expect(markCelebrated).not.toHaveBeenCalled();

    fixture.componentInstance.paused.set(false);
    await fixture.whenStable();
    expect(markCelebrated).toHaveBeenCalledWith(course.id);
  });

  it('does not celebrate a card that has left the screen', async () => {
    const { fixture, tree } = await render();
    fixture.componentInstance.paused.set(true);
    await fixture.whenStable();
    tree.cardInView(course.id, true);
    tree.cardInView(course.id, false);
    fixture.componentInstance.paused.set(false);
    await fixture.whenStable();
    expect(markCelebrated).not.toHaveBeenCalled();
  });
});
