import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  linkedSignal,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink, Scroll } from '@angular/router';
import { filter, map, take } from 'rxjs';

import { CareerPath } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { forLearner, pathPercent } from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { LadderPanel, PanelTarget } from '../../components/ladder-panel/ladder-panel';
import { NodeDrawer } from '../../components/node-drawer/node-drawer';
import { CourseDrop, PathTreeView } from '../../components/path-tree-view/path-tree-view';
import { TreeLock } from '../../components/tree-lock/tree-lock';
import { Celebration } from '../../models/celebration.model';
import { DrawerAction, TreeContext } from '../../models/path-tree.model';
import { CELEBRATION_LABEL, CELEBRATIONS, pickCelebration } from '../../utils/celebration.util';
import {
  addMilestone,
  findCourse,
  ladderErrors,
  moveCourse,
  moveRung,
} from '../../utils/ladder-edit.util';
import { courseDetail, stageDetail } from '../../utils/path-tree.util';

/**
 * One path as a branching tree, one course per branch. Selection lives in the URL so it can be
 * shared and back-navigated. Admins can switch to edit mode and change the ladder in place.
 */
@Component({
  selector: 'app-path-tree',
  imports: [
    NgTemplateOutlet,
    RouterLink,
    Icon,
    ProgressBar,
    LadderPanel,
    NodeDrawer,
    PathTreeView,
    TreeLock,
  ],
  templateUrl: './path-tree.html',
  styleUrl: './path-tree.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathTree {
  private readonly router = inject(Router);
  private readonly paths = inject(CareerPathsService);
  private readonly toast = inject(ToastService);
  protected readonly session = inject(SessionStore);

  readonly pathId = input.required<string>();
  /** ?course=<course id> */
  readonly course = input<string>();
  /** ?stage=<milestone id> */
  readonly stage = input<string>();
  /** ?rung=<number>, counting from 1 as learners do: scrolls to that rung on arrival. */
  readonly rung = input<string>();
  /** ?module=<rung>-<group>: older links, before each branch was one course. */
  readonly module = input<string>();
  /** ?edit=1 opens the ladder editor, as linked from the admin pages. */
  readonly edit = input<string>();

  /** The saved ladder, as admins edit it. */
  readonly path = computed(() => this.paths.byId(this.pathId()));
  /** The ladder as the learner sees it: archived courses only if they finished them. */
  readonly learnerPath = computed(() => {
    const p = this.path();
    return p ? forLearner(p, this.session.courseRecords()) : null;
  });
  readonly isMine = computed(() => this.pathId() === this.session.myPathId());
  readonly context = computed<TreeContext>(() => ({
    records: this.session.courseRecords(),
    signedOff: this.session.signedOff(),
    stageRequests: this.session.stageRequests(),
    mine: this.isMine(),
  }));
  readonly pct = computed(() =>
    this.learnerPath() ? pathPercent(this.learnerPath()!, this.session.courseRecords()) : 0
  );
  readonly stageTitle = computed(() => this.session.currentStage()?.title ?? null);

  readonly detail = computed(() => {
    const p = this.learnerPath();
    if (!p || this.editing() || this.session.treeLocked()) return null;
    // Older ?module= links open the first course of that group.
    const courseId =
      this.course() ?? (this.module() ? `${p.id}.${this.module()!.replace('-', '.')}.0` : null);
    if (courseId) {
      return courseDetail(p, this.context(), courseId, this.session.enrolmentRequests());
    }
    const stage = this.stage();
    if (stage) {
      // Older links used the rung index the stage follows.
      const legacy = /^\d+$/.test(stage)
        ? p.milestones.find((m) => m.afterRung === Number(stage))?.id
        : undefined;
      return stageDetail(p, this.context(), legacy ?? stage);
    }
    return null;
  });

  private readonly treeView = viewChild(PathTreeView);
  /** The tree has been scrolled to the course or rung the page was opened with. */
  private revealed = false;
  /** The router has done its scroll for the arrival; anything scrolled before it is undone. */
  private readonly routerScrolled = toSignal(
    this.router.events.pipe(
      filter((e) => e instanceof Scroll),
      take(1),
      map(() => true)
    ),
    { initialValue: false }
  );
  /** Admin preview of the finished-course scenes; null kind picks one at random. */
  readonly previewOptions: readonly { label: string; kind: Celebration | null }[] = [
    { label: 'Random', kind: null },
    ...CELEBRATIONS.map((kind) => ({ label: CELEBRATION_LABEL[kind], kind })),
  ];

  readonly otherPaths = computed(() => this.paths.paths().filter((p) => p.id !== this.pathId()));

  // Editing (admins only)

  /** Edit mode and any open panel end when the page moves to another path. */
  readonly editing = linkedSignal({ source: this.pathId, computation: () => false });
  /** Waiting for the API to save the ladder. */
  readonly saving = signal(false);
  /** Unsaved edits; starts again from the saved ladder whenever that changes. */
  // Only another path resets it: a catalogue reload (e.g. on window focus) brings a fresh copy
  // of the same ladder, which mustn't throw away what the admin has changed.
  readonly draft = linkedSignal<string, CareerPath | null>({
    source: this.pathId,
    computation: () => untracked(() => this.path()),
  });
  readonly shown = computed(() => (this.editing() ? this.draft() : this.learnerPath()));
  readonly dirty = computed(
    () => this.editing() && JSON.stringify(this.draft()) !== JSON.stringify(this.path())
  );
  readonly errors = computed(() =>
    this.editing() && this.draft() ? ladderErrors(this.draft()!) : []
  );
  readonly panel = linkedSignal<string, PanelTarget | null>({
    source: this.pathId,
    computation: () => null,
  });
  /** The course or stage open in a panel (editing) or the drawer, marked on the tree. */
  readonly selectedId = computed(() => {
    if (!this.editing()) return this.detail() ? (this.course() ?? this.stage() ?? null) : null;
    const t = this.panel();
    return t && (t.kind === 'course' || t.kind === 'stage') ? t.id : null;
  });

  constructor() {
    // Arriving from a course page or a rung on the paths overview: show that place on the tree.
    // Later clicks keep their place.
    effect(() => {
      const view = this.treeView();
      const id = this.course();
      const rung = Number(this.rung());
      if (this.revealed || !view || this.editing() || !this.routerScrolled()) return;
      if (id) untracked(() => view.reveal(id));
      else if (Number.isInteger(rung) && rung >= 1) untracked(() => view.revealRung(rung - 1));
      else return;
      this.revealed = true;
    });
    // Lets the navbar warn before switching role away from unsaved edits.
    effect(() => this.paths.unsavedEdits.set(this.dirty()));
    inject(DestroyRef).onDestroy(() => this.paths.unsavedEdits.set(false));
    // Arriving from the admin pages: open the editor, then drop ?edit so a reload or Back
    // doesn't reopen it.
    effect(() => {
      if (!this.edit() || !this.path()) return;
      untracked(() => {
        if (this.session.canAdmin()) {
          this.session.useAdminView();
          this.startEditing();
        }
        this.router.navigate([], { queryParams: { edit: null }, replaceUrl: true });
      });
    });
    // Edit mode is for admins only.
    effect(() => {
      if (!this.session.isAdmin() && this.editing()) this.stopEditing();
    });
  }

  /** Whether leaving the page would lose ladder edits (checked by the route guard). */
  hasUnsavedEdits(): boolean {
    return this.dirty();
  }

  openCourse(id: string): void {
    if (this.editing()) this.panel.set({ kind: 'course', id });
    else this.router.navigate([], { queryParams: { course: id, stage: null }, scroll: 'manual' });
  }

  openStage(id: string): void {
    if (this.editing()) this.panel.set({ kind: 'stage', id });
    else this.router.navigate([], { queryParams: { stage: id, course: null }, scroll: 'manual' });
  }

  close(): void {
    // Drawers only change the query, so the tree stays where the learner left it.
    this.router.navigate([], {
      queryParams: { course: null, stage: null, module: null },
      scroll: 'manual',
    });
  }

  onAction(action: DrawerAction): void {
    if (action.course === 'start' && action.courseId) return this.startCourse(action.courseId);
    if (action.course === 'pending' && action.courseId) {
      return void this.cancelEnrolment(action.courseId);
    }
    if (action.stage === 'request' && action.stageId) {
      return void this.requestSignoff(action.stageId);
    }
    if (action.toast) this.toast.show(action.toast, 'info');
    this.close();
  }

  /** Starts a free course from the drawer, which stays open on Continue course. */
  private startCourse(id: string): void {
    const p = this.learnerPath();
    const course = p ? findCourse(p, id)?.course : null;
    if (!course || this.session.treeLocked()) return;
    this.session.startCourse(course);
    this.toast.show(`Started ${course.title}`);
  }

  /** Waiting for the API to withdraw a request, or to take a sign-off request. */
  readonly sending = signal(false);

  /** Asks for a stage's sign-off; the drawer stays open on Sign-off requested. */
  private async requestSignoff(stageId: string): Promise<void> {
    if (this.sending()) return;
    this.sending.set(true);
    const failed = await this.session.requestSignoff(stageId);
    this.sending.set(false);
    this.toast.show(failed ?? 'Sign-off requested', failed ? 'info' : 'success');
  }

  private async cancelEnrolment(courseId: string): Promise<void> {
    if (this.sending()) return;
    this.sending.set(true);
    const failed = await this.session.cancelEnrolment(courseId);
    this.sending.set(false);
    this.toast.show(failed ?? 'Enrolment request cancelled', 'info');
  }

  previewCelebration(kind: Celebration | null): void {
    this.treeView()?.preview(kind ?? pickCelebration());
  }

  previewRungCelebration(): void {
    this.treeView()?.previewRung();
  }

  makeMine(): void {
    const p = this.path();
    if (!p || this.session.treeLocked()) return;
    this.session.choosePath(p.id);
    this.toast.show(`You're now climbing ${p.name}`);
  }

  startEditing(): void {
    if (!this.session.isAdmin()) return;
    this.close();
    this.draft.set(this.path());
    this.editing.set(true);
  }

  private stopEditing(): void {
    this.panel.set(null);
    this.editing.set(false);
    this.draft.set(this.path());
  }

  cancel(): void {
    if (this.dirty() && !confirm('Discard your unsaved ladder changes?')) return;
    this.stopEditing();
  }

  async save(): Promise<void> {
    const draft = this.draft();
    if (!draft || this.errors().length || this.saving()) return;
    this.saving.set(true);
    const failed = await this.paths.save(draft);
    this.saving.set(false);
    // A refused save keeps the editor open with the changes, so nothing is lost.
    if (failed) return this.toast.show(failed, 'info');
    this.stopEditing();
    this.toast.show('Ladder saved. Employees see the changes now.');
  }

  update(path: CareerPath): void {
    this.draft.set(path);
  }

  dropCourse(drop: CourseDrop): void {
    const draft = this.draft();
    if (draft) this.draft.set(moveCourse(draft, drop.id, drop.toRung, drop.toIndex));
  }

  moveRung(rungIndex: number, by: number): void {
    const draft = this.draft();
    if (!draft) return;
    this.panel.set(null);
    this.draft.set(moveRung(draft, rungIndex, by));
  }

  addStage(): void {
    const draft = this.draft();
    if (!draft) return;
    const next = addMilestone(draft);
    this.draft.set(next);
    this.panel.set({ kind: 'stage', id: next.milestones.at(-1)!.id });
  }
}
