import {
  CdkDrag,
  CdkDragDrop,
  CdkDragRelease,
  CdkDropList,
  CdkDropListGroup,
} from '@angular/cdk/drag-drop';
import { NgTemplateOutlet } from '@angular/common';
import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  Injector,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';

import { CareerPath, ProgressState } from '../../../../core/models';
import { SessionStore } from '../../../../core/state/session.store';
import { AHEAD_LABEL, PROGRESS_LABEL } from '../../../../core/utils/path-progress.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { InView } from '../../../../shared/directives/in-view';
import { Celebration } from '../../models/celebration.model';
import { TreeContext, TreeCourseNode, TreeRung } from '../../models/path-tree.model';
import { CelebrationScheduler } from '../../services/celebration-scheduler';
import {
  cardLook,
  prefersReducedMotion,
  previewTargetId,
  rungKey,
} from '../../utils/celebration.util';
import { glideOffsets, Point } from '../../utils/glide.util';
import { buildTree } from '../../utils/path-tree.util';
import { initialFolded } from '../../utils/rung-fold.util';
import { CompletionCelebration } from '../completion-celebration/completion-celebration';
import { NodeDot } from '../node-dot/node-dot';
import { BarrelTarget, barrelTarget, RungCelebration } from '../rung-celebration/rung-celebration';

/** A course dragged to a new place: the rung it landed on and its index there. */
export interface CourseDrop {
  id: string;
  toRung: number;
  toIndex: number;
}

/** How long cards take to glide into their new places after a drag. */
const GLIDE_MS = 260;

/**
 * A path drawn as a tree: rungs on the trunk, one branch per course. In edit mode (admins)
 * courses can be dragged within and between rungs, gliding into place on drop, and each rung gets
 * an add slot. A newly finished course plays a retro scene the first time its card is on screen.
 * Rungs fold away to their header; finished ones start folded. A rung the learner has just
 * finished gets Kong's barrel scene once its header is on screen, then folds.
 */
/** A course card's caption and status tag, set by the page showing the tree. */
export interface CardNote {
  meta: string;
  /** A status tag, e.g. "Waiting for review"; `back` marks one that needs the learner. */
  tag?: { label: string; tone: 'wait' | 'back' };
}

@Component({
  selector: 'app-path-tree-view',
  imports: [
    NgTemplateOutlet,
    CdkDropListGroup,
    CdkDropList,
    CdkDrag,
    Icon,
    InView,
    NodeDot,
    CompletionCelebration,
    RungCelebration,
  ],
  providers: [CelebrationScheduler],
  templateUrl: './path-tree-view.html',
  styleUrl: './path-tree-view.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PathTreeView {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  protected readonly scheduler = inject(CelebrationScheduler);
  private readonly session = inject(SessionStore);

  readonly path = input.required<CareerPath>();
  readonly context = input.required<TreeContext>();
  readonly editable = input(false);
  /** Course or stage id to highlight while it's open in a panel. */
  readonly selectedId = input<string | null>(null);
  /** Its drawer is open: the selected card stays bright and dims the rest of the page itself. */
  readonly spotlight = input(false);
  /** Finished courses still waiting for their scene. */
  readonly celebrating = input<readonly string[]>([]);
  /** Something covers the tree (e.g. the course drawer), so scenes would play unseen. */
  readonly paused = input(false);
  /**
   * Rungs fold away to their header. Off for a page that is a single rung (onboarding): it
   * stays open, and its header drops the rung's place on the ladder.
   */
  readonly foldable = input(true);
  /** A course card's own caption and status tag, in place of its tier (e.g. onboarding's). */
  readonly cardNotes = input<Readonly<Record<string, CardNote>>>({});

  readonly courseSelected = output<string>();
  readonly stageSelected = output<string>();
  readonly courseDropped = output<CourseDrop>();
  readonly addCourse = output<number>();
  readonly moveRung = output<{ rungIndex: number; by: number }>();

  readonly labels = PROGRESS_LABEL;
  readonly aheadLabel = AHEAD_LABEL;

  readonly tree = computed(() => buildTree(this.path(), this.context()));

  /** Indexes of this path's rungs waiting for their finished-rung scene. */
  private readonly pendingRungs = computed(() => {
    const prefix = `${this.path().id}:`;
    return this.session
      .pendingRungCelebrations()
      .filter((k) => k.startsWith(prefix))
      .map((k) => Number(k.slice(prefix.length)));
  });
  /**
   * The learner's saved folds for this path, as a key: a computed, so an equal copy from a reload
   * doesn't reseed the folds, while a fold saved on another device does.
   */
  private readonly savedFolds = computed(() => {
    const saved = this.session.foldedRungs()[this.path().id];
    return `${this.path().id}:${saved ? saved.join(',') : 'none'}`;
  });
  /** Folded rung indexes as the learner left them, on any device; reseeded for another path. */
  private readonly folded = linkedSignal({
    source: this.savedFolds,
    computation: () =>
      untracked(() =>
        initialFolded(this.tree(), this.session.foldedRungs()[this.path().id] ?? null, [])
      ),
  });
  /** Rungs held open so their scenes can be seen: Kong's, or a course's still to play. */
  private readonly heldOpen = computed(() => {
    const celebrating = new Set(this.celebrating());
    const held = new Set(this.pendingRungs());
    for (const r of this.tree())
      if (r.courses.some((c) => celebrating.has(c.id))) held.add(r.index);
    return held;
  });

  /** Rung headers reported at least half on screen. */
  private readonly visibleRungs = signal<ReadonlySet<number>>(new Set());

  /** Course cards reported at least half on screen. */
  private readonly visible = signal<ReadonlySet<string>>(new Set());
  /** Visible cards still in the tree; a card removed while on screen never reports leaving. */
  private readonly onScreen = computed(() => {
    const ids = new Set(this.tree().flatMap((r) => r.courses.map((c) => c.id)));
    return [...this.visible()].filter((id) => ids.has(id));
  });
  /** Where the cards were when a dragged course was let go; used by the drop that follows. */
  private releasedAt: Map<string, Point> | null = null;
  /** An admin preview waiting for its card to scroll into view. */
  private readonly previewing = signal<{ id: string; kind: Celebration } | null>(null);

  constructor() {
    // The scheduler reads and writes session state; untracked keeps those reads from re-running
    // these effects before the celebrating input has caught up.
    effect(() => {
      if (this.editable() || this.paused()) return;
      const pending = this.celebrating();
      const ready = this.onScreen().filter((id) => pending.includes(id));
      untracked(() => ready.forEach((id) => this.scheduler.celebrate(id)));
    });
    // A finished rung waits until its header is on screen and its courses' scenes are over.
    effect(() => {
      if (this.editable() || this.paused()) return;
      const rungs = this.tree();
      const busy = new Set([...this.celebrating(), ...this.scheduler.playing().keys()]);
      const ready = this.pendingRungs().filter(
        (ri) => this.visibleRungs().has(ri) && !rungs[ri]?.courses.some((c) => busy.has(c.id))
      );
      untracked(() => ready.forEach((ri) => this.playRung(ri)));
    });
    effect(() => {
      const request = this.previewing();
      if (request && this.onScreen().includes(request.id)) {
        untracked(() => {
          this.previewing.set(null);
          this.scheduler.preview(request.id, request.kind);
        });
      }
    });
  }

  /** The line under a rung's name; the rung header template's context is untyped. */
  rungCaption(r: TreeRung): string {
    const n = r.courses.length;
    if (!this.foldable()) return `${this.labels[r.state]} · ${n} ${n === 1 ? 'course' : 'courses'}`;
    return [
      `Rung ${r.index + 1}`,
      this.labels[r.state],
      ...(r.here ? ['You are here'] : []),
      ...(this.isFolded(r.index) ? [`${n} ${n === 1 ? 'course' : 'courses'}`] : []),
    ].join(' · ');
  }

  /** Editing shows every rung, so courses can be dragged between them. */
  isFolded(rungIndex: number): boolean {
    return (
      this.foldable() &&
      !this.editable() &&
      this.folded().has(rungIndex) &&
      !this.heldOpen().has(rungIndex)
    );
  }

  toggleRung(rungIndex: number): void {
    const next = new Set(this.folded());
    if (!next.delete(rungIndex)) next.add(rungIndex);
    this.setFolded(next);
  }

  fold(rungIndex: number): void {
    if (!this.foldable()) return;
    this.setFolded(new Set(this.folded()).add(rungIndex));
  }

  private setFolded(folded: Set<number>): void {
    this.folded.set(folded);
    this.session.saveFoldedRungs(this.path().id, [...folded]);
  }

  look(c: TreeCourseNode): ProgressState {
    const phase = this.scheduler.playing().get(c.id)?.phase ?? null;
    return cardLook(c.state, phase, this.celebrating().includes(c.id));
  }

  cardInView(id: string, inView: boolean): void {
    this.visible.update((v) => {
      const next = new Set(v);
      if (inView) next.add(id);
      else next.delete(id);
      return next;
    });
  }

  rungInView(rungIndex: number, inView: boolean): void {
    this.visibleRungs.update((v) => {
      const next = new Set(v);
      if (inView) next.add(rungIndex);
      else next.delete(rungIndex);
      return next;
    });
  }

  /** Kong's scene over a rung waiting for it, then the rung folds. */
  private playRung(rungIndex: number): void {
    const key = rungKey(this.path().id, rungIndex);
    const rung = this.tree()[rungIndex];
    // The ladder changed since the rung was finished: nothing left to celebrate there.
    if (rung?.state !== 'done') {
      this.session.markRungCelebrated(key);
      return;
    }
    const done = rung.courses.filter((c) => c.state === 'done').map((c) => c.id);
    this.scheduler.celebrateRung(rungIndex, this.barrels(rungIndex, done), () => {
      this.fold(rungIndex);
      this.session.markRungCelebrated(key);
    });
  }

  /** Opens the course's rung if it's folded and scrolls the course to the middle of the screen. */
  reveal(courseId: string): void {
    const rung = this.tree().find((r) => r.courses.some((c) => c.id === courseId));
    if (rung)
      this.openAndScroll(rung.index, `[data-course-id="${CSS.escape(courseId)}"]`, 'center');
  }

  /** Opens a rung if it's folded and scrolls its header to the top, below the top bar. */
  revealRung(rungIndex: number): void {
    if (this.tree()[rungIndex])
      this.openAndScroll(rungIndex, `[data-rung="${rungIndex}"]`, 'start');
  }

  private openAndScroll(rungIndex: number, selector: string, block: ScrollLogicalPosition): void {
    if (this.isFolded(rungIndex)) this.toggleRung(rungIndex);
    afterNextRender(
      () =>
        this.host.nativeElement
          .querySelector(selector)
          ?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block }),
      { injector: this.injector }
    );
  }

  /**
   * Plays Kong's scene on the learner's rung (or the first) for admins to check: a barrel for
   * every course, finished or not, then the rung folds. Progress is left alone.
   */
  previewRung(): void {
    const rung = this.tree().find((r) => r.here) ?? this.tree()[0];
    if (!rung) return;
    const next = new Set(this.folded());
    next.delete(rung.index);
    this.setFolded(next);
    // Unfolding changes the layout, so measure once it has rendered.
    afterNextRender(
      () => {
        this.host.nativeElement.querySelector(`[data-rung="${rung.index}"]`)?.scrollIntoView({
          behavior: prefersReducedMotion() ? 'auto' : 'smooth',
          block: 'start',
        });
        const ids = rung.courses.map((c) => c.id);
        this.scheduler.celebrateRung(rung.index, this.barrels(rung.index, ids), () =>
          this.fold(rung.index)
        );
      },
      { injector: this.injector }
    );
  }

  /** Where each course's barrel lands, from the top centre of the rung's header. */
  private barrels(rungIndex: number, courseIds: readonly string[]): BarrelTarget[] {
    const box = this.host.nativeElement.querySelector(`[data-rung="${rungIndex}"]`);
    if (!box) return [];
    const { left, width, top } = box.getBoundingClientRect();
    const cards = this.cards();
    return courseIds.flatMap((id) => {
      const card = cards.get(id)?.getBoundingClientRect();
      return card
        ? [
            barrelTarget(
              { x: left + width / 2, y: top },
              { x: card.left + card.width / 2, y: card.top + card.height / 2 }
            ),
          ]
        : [];
    });
  }

  /** Plays a scene on the next course (or the first unfinished one) without changing progress. */
  preview(kind: Celebration): void {
    const id = previewTargetId(this.tree().flatMap((r) => r.courses));
    if (!id) return;
    this.host.nativeElement
      .querySelector(`[data-course-id="${CSS.escape(id)}"]`)
      ?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'center' });
    this.previewing.set({ id, kind });
  }

  /**
   * Notes where every card sits as the course is let go: the dragged one at its placeholder,
   * the others where the drop list has shifted them. By the drop event the dragged card is back
   * in its old slot, so this is the last moment its new spot is on screen.
   */
  released(event: CdkDragRelease<string>): void {
    const positions = this.cardPositions();
    const placeholder = event.source
      .getPlaceholderElement()
      .querySelector<HTMLElement>('app-completion-celebration');
    if (placeholder) positions.set(event.source.data, topLeft(placeholder));
    this.releasedAt = positions;
  }

  dropped(event: CdkDragDrop<number, number, string>): void {
    // Courses alternate sides by position, so a drop can send many cards across the trunk.
    // Glide each from where it was let go to its new place once the new layout renders.
    const before = this.releasedAt ?? this.cardPositions();
    this.releasedAt = null;
    this.courseDropped.emit({
      id: event.item.data,
      toRung: event.container.data,
      toIndex: event.currentIndex,
    });
    if (prefersReducedMotion()) return;
    afterNextRender(() => this.glide(before), { injector: this.injector });
  }

  /** Course cards by id, leaving out the drag placeholder's copy. */
  private cards(): Map<string, HTMLElement> {
    const cards = new Map<string, HTMLElement>();
    this.host.nativeElement
      .querySelectorAll<HTMLElement>('app-completion-celebration')
      .forEach((el) => {
        if (el.closest('.cdk-drag-placeholder')) return;
        const id = el.querySelector<HTMLElement>('[data-course-id]')?.dataset['courseId'];
        if (id) cards.set(id, el);
      });
    return cards;
  }

  private cardPositions(): Map<string, Point> {
    const positions = new Map<string, Point>();
    this.cards().forEach((el, id) => positions.set(id, topLeft(el)));
    return positions;
  }

  private glide(before: ReadonlyMap<string, Point>): void {
    const cards = this.cards();
    for (const [id, { dx, dy }] of glideOffsets(before, this.cardPositions())) {
      cards
        .get(id)
        ?.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
          duration: GLIDE_MS,
          easing: 'cubic-bezier(0.16, 1, 0.3, 1)',
        });
    }
  }
}

function topLeft(el: Element): Point {
  const { left, top } = el.getBoundingClientRect();
  return { x: left, y: top };
}
