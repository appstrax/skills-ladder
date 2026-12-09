import { Component, computed, inject, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { DEFAULT_PATH_ID } from '../../../../core/data/career-paths.data';
import { PathCourse } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { finishVerified, snapshotOf } from '../../../../core/state/session.store.testing';
import { TreeContext } from '../../models/path-tree.model';
import { CelebrationScheduler } from '../../services/celebration-scheduler';
import { rungSceneMs } from '../../utils/celebration.util';
import { PathTreeView } from './path-tree-view';

@Component({
  imports: [PathTreeView],
  template: `<app-path-tree-view
    [path]="path()"
    [context]="context()"
    [editable]="editable()"
    [selectedId]="selectedId()"
    [spotlight]="spotlight()"
    [foldable]="foldable()"
    [celebrating]="celebrating()"
    [paused]="paused()" />`,
})
class Host {
  readonly session = inject(SessionStore);
  readonly path = signal(inject(CareerPathsService).byId(DEFAULT_PATH_ID)!);
  /** Courses still waiting for their scene, on top of the session's. */
  readonly alsoCelebrating = signal<string[]>([]);
  readonly celebrating = computed(() => [
    ...this.session.pendingCelebrations(),
    ...this.alsoCelebrating(),
  ]);
  readonly paused = signal(false);
  readonly editable = signal(false);
  readonly mine = signal(true);
  readonly selectedId = signal<string | null>(null);
  readonly spotlight = signal(false);
  readonly foldable = signal(true);
  context(): TreeContext {
    return { records: this.session.courseRecords(), signedOff: [], mine: this.mine() };
  }
}

/** Finishes a rung the only real way, verified course by course, with its scenes already seen. */
function finishRung(session: InstanceType<typeof SessionStore>, ri: number): void {
  const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
  for (const c of path.rungs[ri].courses) {
    finishVerified(session, c);
    session.markCelebrated(c.id);
  }
  for (const key of session.pendingRungCelebrations()) session.markRungCelebrated(key);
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

describe('PathTreeView folding', () => {
  async function render(): Promise<{ fixture: ComponentFixture<Host>; tree: PathTreeView }> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, tree: fixture.debugElement.children[0].componentInstance };
  }

  function el(fixture: ComponentFixture<Host>): HTMLElement {
    return fixture.nativeElement;
  }

  beforeEach(() => {
    localStorage.clear();
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    finishRung(session, 0);
  });

  it('starts finished rungs folded', async () => {
    const { fixture, tree } = await render();
    const rungs = tree.tree();
    expect(rungs.some((r) => r.state === 'done')).toBe(true);
    for (const r of rungs) expect(tree.isFolded(r.index)).toBe(r.state === 'done');
    const open = rungs.filter((r) => r.state !== 'done').length;
    expect(el(fixture).querySelectorAll('.rung-courses').length).toBe(open);
  });

  // Onboarding's one rung is the page's whole content, so it never folds, even once finished.
  it('keeps every rung open, with no fold control, when rungs can’t fold', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.componentInstance.foldable.set(false);
    await fixture.whenStable();
    const tree: PathTreeView = fixture.debugElement.children[0].componentInstance;
    expect(tree.tree()[0].state).toBe('done');
    tree.fold(0);
    expect(tree.tree().every((r) => !tree.isFolded(r.index))).toBe(true);
    expect(el(fixture).querySelector('.rung-toggle')).toBeNull();
    expect(el(fixture).querySelectorAll('.rung-courses').length).toBe(tree.tree().length);
    expect(el(fixture).querySelector('.rung-box .caption')?.textContent).not.toContain('Rung 1');
  });

  it('toggles a rung and remembers it', async () => {
    const first = await render();
    const ri = first.tree.tree().find((r) => r.state !== 'done')!.index;
    first.tree.toggleRung(ri);
    expect(first.tree.isFolded(ri)).toBe(true);
    first.fixture.destroy();

    const again = await render();
    expect(again.tree.isFolded(ri)).toBe(true);
    again.tree.toggleRung(ri);
    expect(again.tree.isFolded(ri)).toBe(false);
  });

  // Folds are saved to the learner's account, so they're the same on every device.
  it('saves folds to the account, and takes folds saved on another device', async () => {
    const session = TestBed.inject(SessionStore);
    const save = vi.spyOn(session, 'saveFoldedRungs');
    const { fixture, tree } = await render();
    const open = tree.tree().find((r) => r.state !== 'done')!.index;
    tree.toggleRung(open);
    expect(save).toHaveBeenLastCalledWith(DEFAULT_PATH_ID, [0, open]);

    // Another device unfolded everything; the next reload brings that here.
    session.hydrate(snapshotOf(session, { foldedRungs: { [DEFAULT_PATH_ID]: [] } }));
    await fixture.whenStable();
    expect(tree.tree().every((r) => !tree.isFolded(r.index))).toBe(true);
  });

  it('shows every rung open while editing', async () => {
    const { fixture, tree } = await render();
    fixture.componentInstance.editable.set(true);
    await fixture.whenStable();
    for (const r of tree.tree()) expect(tree.isFolded(r.index)).toBe(false);
    expect(el(fixture).querySelectorAll('.rung-courses').length).toBe(tree.tree().length);
    expect(el(fixture).querySelector('.rung-toggle')).toBeNull();
  });

  it('says on the rung header whether it is open', async () => {
    const { fixture, tree } = await render();
    const toggles = el(fixture).querySelectorAll<HTMLButtonElement>('.rung-toggle');
    tree
      .tree()
      .forEach((r, i) =>
        expect(toggles[i].getAttribute('aria-expanded')).toBe(String(r.state !== 'done'))
      );
    toggles[0].click();
    await fixture.whenStable();
    expect(toggles[0].getAttribute('aria-expanded')).toBe(String(tree.tree()[0].state === 'done'));
  });
});

// Reduced motion makes the rung scene finish synchronously too.
describe('PathTreeView finished rungs', () => {
  let session: InstanceType<typeof SessionStore>;
  let markRungCelebrated: ReturnType<typeof vi.spyOn>;
  let ri: number;
  let key: string;

  async function render(): Promise<{ fixture: ComponentFixture<Host>; tree: PathTreeView }> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, tree: fixture.debugElement.children[0].componentInstance };
  }

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: true, media: query }));
    session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    // Finish a whole rung the way a learner does, so it waits for its scene.
    const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
    ri = path.rungs.findIndex((r) => r.courses.some((c) => !session.courseRecords()[c.id]));
    const todo = path.rungs[ri].courses.filter((c) => !session.courseRecords()[c.id]);
    todo.forEach((c) => finishVerified(session, c));
    todo.forEach((c) => session.markCelebrated(c.id));
    key = `${DEFAULT_PATH_ID}:${ri}`;
    expect(session.pendingRungCelebrations()).toEqual([key]);
    markRungCelebrated = vi.spyOn(session, 'markRungCelebrated');
  });

  afterEach(() => vi.unstubAllGlobals());

  it('keeps a rung waiting for its scene open, then plays it and folds it', async () => {
    const { fixture, tree } = await render();
    expect(tree.isFolded(ri)).toBe(false);
    tree.rungInView(ri, true);
    await fixture.whenStable();
    expect(markRungCelebrated).toHaveBeenCalledWith(key);
    expect(tree.isFolded(ri)).toBe(true);
  });

  it('waits for the rung’s course scenes', async () => {
    const { fixture, tree } = await render();
    fixture.componentInstance.alsoCelebrating.set([tree.tree()[ri].courses[0].id]);
    await fixture.whenStable();
    tree.rungInView(ri, true);
    await fixture.whenStable();
    expect(markRungCelebrated).not.toHaveBeenCalled();

    fixture.componentInstance.alsoCelebrating.set([]);
    await fixture.whenStable();
    expect(markRungCelebrated).toHaveBeenCalledWith(key);
  });

  it('drops a pending rung that is no longer finished', async () => {
    // The ladder was edited: an unfinished rung now sits where the finished one was.
    const host = TestBed.createComponent(Host);
    const path = host.componentInstance.path();
    const other = path.rungs.findIndex(
      (r, i) => i !== ri && r.courses.some((c) => !session.courseRecords()[c.id])
    );
    const rungs = [...path.rungs];
    [rungs[ri], rungs[other]] = [rungs[other], rungs[ri]];
    host.componentInstance.path.set({ ...path, rungs });
    await host.whenStable();
    const tree: PathTreeView = host.debugElement.children[0].componentInstance;

    tree.rungInView(ri, true);
    await host.whenStable();
    expect(markRungCelebrated).toHaveBeenCalledWith(key);
    expect(tree.isFolded(ri)).toBe(false);
  });

  it('never plays on a path the learner is only exploring', async () => {
    const host = TestBed.createComponent(Host);
    const other = TestBed.inject(CareerPathsService)
      .paths()
      .find((p) => p.id !== DEFAULT_PATH_ID)!;
    host.componentInstance.path.set(other);
    await host.whenStable();
    const tree: PathTreeView = host.debugElement.children[0].componentInstance;

    tree.rungInView(ri, true);
    await host.whenStable();
    expect(markRungCelebrated).not.toHaveBeenCalled();
  });
});

describe('PathTreeView rung preview', () => {
  let session: InstanceType<typeof SessionStore>;
  let markRungCelebrated: ReturnType<typeof vi.spyOn>;

  async function render(setup: (host: Host) => void = () => {}) {
    const fixture = TestBed.createComponent(Host);
    setup(fixture.componentInstance);
    await fixture.whenStable();
    const child = fixture.debugElement.children[0];
    const tree: PathTreeView = child.componentInstance;
    return { fixture, tree, scheduler: child.injector.get(CelebrationScheduler) };
  }

  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal('matchMedia', (query: string) => ({ matches: false, media: query }));
    Element.prototype.scrollIntoView = vi.fn();
    session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    markRungCelebrated = vi.spyOn(session, 'markRungCelebrated');
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('throws at every course on the learner’s rung, then folds it, leaving progress alone', async () => {
    const { fixture, tree, scheduler } = await render();
    const rung = tree.tree().find((r) => r.here)!;
    vi.useFakeTimers();
    tree.previewRung();
    fixture.detectChanges();

    expect(tree.isFolded(rung.index)).toBe(false);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
    expect(scheduler.rungPlaying().get(rung.index)?.length).toBe(rung.courses.length);

    vi.advanceTimersByTime(rungSceneMs(rung.courses.length));
    expect(tree.isFolded(rung.index)).toBe(true);
    expect(markRungCelebrated).not.toHaveBeenCalled();
  });

  it('plays with no barrels on a rung with no courses', async () => {
    const { fixture, tree, scheduler } = await render((host) => {
      const path = host.path();
      host.mine.set(false);
      host.path.set({
        ...path,
        rungs: path.rungs.map((r, i) => (i === 0 ? { ...r, courses: [] } : r)),
      });
    });
    vi.useFakeTimers();
    tree.previewRung();
    fixture.detectChanges();
    expect(scheduler.rungPlaying().get(0)).toEqual([]);

    vi.advanceTimersByTime(rungSceneMs(0));
    expect(tree.isFolded(0)).toBe(true);
  });
});

describe('PathTreeView reveal', () => {
  beforeEach(() => {
    localStorage.clear();
    // jsdom has no CSS.escape; course ids need none inside a quoted attribute selector.
    vi.stubGlobal('CSS', { escape: (s: string) => s });
    Element.prototype.scrollIntoView = vi.fn();
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    finishRung(session, 0);
  });

  it('opens a folded rung and scrolls its course into view', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const tree: PathTreeView = fixture.debugElement.children[0].componentInstance;
    const rung = tree.tree().find((r) => tree.isFolded(r.index))!;
    const id = rung.courses[0].id;

    tree.reveal(id);
    await fixture.whenStable();
    expect(tree.isFolded(rung.index)).toBe(false);
    const card = (fixture.nativeElement as HTMLElement).querySelector(`[data-course-id="${id}"]`);
    expect(Element.prototype.scrollIntoView).toHaveBeenCalledTimes(1);
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts[0]).toBe(card);
  });

  it('opens a folded rung and scrolls its header to the top', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const tree: PathTreeView = fixture.debugElement.children[0].componentInstance;
    const rung = tree.tree().find((r) => tree.isFolded(r.index))!;

    tree.revealRung(rung.index);
    await fixture.whenStable();
    expect(tree.isFolded(rung.index)).toBe(false);
    const box = (fixture.nativeElement as HTMLElement).querySelector(`[data-rung="${rung.index}"]`);
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.contexts[0]).toBe(box);
    expect(vi.mocked(Element.prototype.scrollIntoView).mock.calls[0][0]).toEqual(
      expect.objectContaining({ block: 'start' })
    );
  });

  it('does nothing for a rung the path does not have', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const tree: PathTreeView = fixture.debugElement.children[0].componentInstance;
    tree.revealRung(99);
    await fixture.whenStable();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  it('does nothing for a course that is not on the path', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const tree: PathTreeView = fixture.debugElement.children[0].componentInstance;
    expect(() => tree.reveal('nope')).not.toThrow();
    await fixture.whenStable();
    expect(Element.prototype.scrollIntoView).not.toHaveBeenCalled();
  });

  afterEach(() => vi.unstubAllGlobals());
});

describe('PathTreeView folding with scenes to come', () => {
  async function render(): Promise<{ fixture: ComponentFixture<Host>; tree: PathTreeView }> {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    return { fixture, tree: fixture.debugElement.children[0].componentInstance };
  }

  beforeEach(() => {
    localStorage.clear();
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
    finishRung(session, 0);
  });

  afterEach(() => vi.restoreAllMocks());

  // Arriving after an admin verified the rung's last course: the rung is done, but its course
  // scene (and so Kong's) has yet to play.
  it('keeps a finished rung open while one of its courses waits for its scene', async () => {
    const session = TestBed.inject(SessionStore);
    const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
    const ri = path.rungs.findIndex((r) => r.courses.some((c) => !session.courseRecords()[c.id]));
    path.rungs[ri].courses
      .filter((c) => !session.courseRecords()[c.id])
      .forEach((c) => finishVerified(session, c));

    const { tree } = await render();
    expect(tree.tree()[ri].state).toBe('done');
    expect(tree.isFolded(ri)).toBe(false);
  });

  it('keeps the learner’s folds when storage refuses to save them', async () => {
    const setItem = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (
      this: Storage,
      key: string,
      value: string
    ) {
      if (key.startsWith('skills-ladder.folded.')) throw new Error('full');
      setItem.call(this, key, value);
    });
    const session = TestBed.inject(SessionStore);
    const { fixture, tree } = await render();
    const open = tree.tree().find((r) => r.state !== 'done')!;
    tree.toggleRung(open.index);

    // A rung elsewhere finishes and queues its scene.
    const path = TestBed.inject(CareerPathsService).byId(DEFAULT_PATH_ID)!;
    // Started courses count too, so finish every course on the rung.
    const todo = path.rungs[open.index].courses;
    todo.forEach((c) => finishVerified(session, c));
    todo.forEach((c) => session.markCelebrated(c.id));
    await fixture.whenStable();
    expect(session.pendingRungCelebrations().length).toBe(1);

    const other = tree.tree().find((r) => r.index !== open.index && r.state === 'done')!;
    expect(tree.isFolded(other.index)).toBe(true);
    tree.toggleRung(other.index);
    session.markRungCelebrated(session.pendingRungCelebrations()[0]);
    await fixture.whenStable();
    expect(tree.isFolded(other.index)).toBe(false);
  });
});

describe('PathTreeView spotlight', () => {
  beforeEach(() => {
    localStorage.clear();
    const session = TestBed.inject(SessionStore);
    session.skipCompanyOnboarding();
    session.choosePath(DEFAULT_PATH_ID);
  });

  // With a drawer open, the selected course stays bright while the rest of the page dims.
  it('spotlights only the selected course, and only while its drawer is open', async () => {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const tree: PathTreeView = fixture.debugElement.children[0].componentInstance;
    const id = tree.tree().find((r) => !tree.isFolded(r.index))!.courses[0].id;
    const lit = () =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('.is-spotlit')].map(
        (el) => el.dataset['courseId']
      );

    fixture.componentInstance.selectedId.set(id);
    await fixture.whenStable();
    expect(lit()).toEqual([]);

    fixture.componentInstance.spotlight.set(true);
    await fixture.whenStable();
    expect(lit()).toEqual([id]);
  });
});
