import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  signal,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPath } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { pathCourses, sortedMilestones } from '../../../../core/utils/path-progress.util';
import { xpFor } from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { PathTreeView } from '../../../my-path/components/path-tree-view/path-tree-view';
import { TreeContext } from '../../../my-path/models/path-tree.model';
import {
  addCourse,
  addMilestone,
  CourseAt,
  CourseDraft,
  ladderErrors,
  MAX_WEIGHT,
  MIN_WEIGHT,
  moveCourse,
  moveCourseToModule,
  moveModule,
  moveModuleToRung,
  moveRung,
  removeCourse,
  removeMilestone,
  setCourseWeight,
  swapCourse,
  updateMilestone,
  validWeight,
} from '../../utils/ladder-edit.util';

/** Inline form for adding a course to a module, or swapping one in for another. */
interface CourseForm extends CourseDraft {
  mode: 'add' | 'swap';
  ri: number;
  mi: number;
  /** Course being swapped out; -1 when adding. */
  ci: number;
  error: string;
}

/**
 * Admin editor for one path's ladder. Edits stay in a draft, previewed in the same tree
 * employees see, until saved.
 */
@Component({
  selector: 'app-ladder-editor',
  imports: [NgTemplateOutlet, RouterLink, Icon, PathTreeView],
  templateUrl: './ladder-editor.html',
  styleUrl: './ladder-editor.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LadderEditor {
  private readonly paths = inject(CareerPathsService);
  private readonly session = inject(SessionStore);
  private readonly toast = inject(ToastService);

  readonly pathId = input.required<string>();

  readonly saved = computed(() => this.paths.byId(this.pathId()));
  /** Unsaved edits; starts again from the saved ladder whenever that changes. */
  readonly draft = linkedSignal<CareerPath | null>(() => this.saved());

  readonly dirty = computed(() => JSON.stringify(this.draft()) !== JSON.stringify(this.saved()));
  readonly errors = computed(() => (this.draft() ? ladderErrors(this.draft()!) : []));
  readonly milestones = computed(() => (this.draft() ? sortedMilestones(this.draft()!) : []));

  readonly context = computed<TreeContext>(() => ({
    records: this.session.courseRecords(),
    signedOff: this.session.signedOff(),
    mine: this.pathId() === this.session.pathId(),
  }));

  /** Every module, for the "move course to" picker. */
  readonly moduleTargets = computed(() =>
    (this.draft()?.rungs ?? []).flatMap((r, ri) =>
      r.modules.map((m, mi) => ({ ri, mi, label: `Rung ${ri + 1} · ${m.title}` }))
    )
  );

  /** Courses on every path, suggested when adding or swapping. */
  readonly catalogue = computed(() => {
    const byTitle = new Map<string, number>();
    this.paths
      .paths()
      .flatMap(pathCourses)
      .forEach((c) => byTitle.set(c.title, c.weight));
    return [...byTitle].map(([title, weight]) => ({ title, weight }));
  });

  readonly form = signal<CourseForm | null>(null);
  /** Key of the item waiting for a remove confirmation: `course:<id>` or `stage:<id>`. */
  readonly confirming = signal<string | null>(null);

  readonly minWeight = MIN_WEIGHT;
  readonly maxWeight = MAX_WEIGHT;
  readonly xpFor = xpFor;

  private apply(change: (path: CareerPath) => CareerPath): void {
    const path = this.draft();
    if (path) this.draft.set(change(path));
  }

  /** Moves shift positions, so an open form or confirmation could point at the wrong item. */
  private reorder(change: (path: CareerPath) => CareerPath): void {
    this.form.set(null);
    this.confirming.set(null);
    this.apply(change);
  }

  // Rungs and modules

  moveRung(ri: number, by: number): void {
    this.reorder((p) => moveRung(p, ri, by));
  }

  moveModule(ri: number, mi: number, by: number): void {
    this.reorder((p) => moveModule(p, ri, mi, by));
  }

  moveModuleToRung(ri: number, mi: number, select: HTMLSelectElement): void {
    const value = select.value;
    select.value = '';
    // '' is the "Move to rung…" placeholder.
    if (value !== '') this.reorder((p) => moveModuleToRung(p, ri, mi, Number(value)));
  }

  // Courses

  moveCourse(at: CourseAt, by: number): void {
    this.reorder((p) => moveCourse(p, at, by));
  }

  moveCourseToModule(at: CourseAt, select: HTMLSelectElement): void {
    const value = select.value;
    select.value = '';
    // '' is the "Move to…" placeholder.
    if (value === '') return;
    const [ri, mi] = value.split('-').map(Number);
    this.reorder((p) => moveCourseToModule(p, at, { ri, mi }));
  }

  setWeight(at: CourseAt, field: HTMLInputElement, current: number): void {
    const weight = field.valueAsNumber;
    if (!validWeight(weight)) {
      field.value = String(current);
      this.toast.show(`Points must be a whole number from ${MIN_WEIGHT} to ${MAX_WEIGHT}`, 'info');
      return;
    }
    this.apply((p) => setCourseWeight(p, at, weight));
  }

  openAdd(ri: number, mi: number): void {
    this.confirming.set(null);
    this.form.set({ mode: 'add', ri, mi, ci: -1, title: '', weight: 3, error: '' });
  }

  openSwap(at: CourseAt): void {
    this.confirming.set(null);
    this.form.set({ mode: 'swap', ...at, title: '', weight: 3, error: '' });
  }

  /** Picking a catalogue course fills in its points too. */
  setFormTitle(title: string): void {
    const known = this.catalogue().find((c) => c.title === title);
    this.form.update((f) => f && { ...f, title, weight: known?.weight ?? f.weight, error: '' });
  }

  setFormWeight(weight: number): void {
    this.form.update((f) => f && { ...f, weight, error: '' });
  }

  submitForm(): void {
    const f = this.form();
    if (!f) return;
    if (!f.title.trim()) {
      this.form.set({ ...f, error: 'Give the course a title.' });
      return;
    }
    if (!validWeight(f.weight)) {
      this.form.set({ ...f, error: `Points must be from ${MIN_WEIGHT} to ${MAX_WEIGHT}.` });
      return;
    }
    const draft = { title: f.title, weight: f.weight };
    this.apply((p) =>
      f.mode === 'add' ? addCourse(p, f.ri, f.mi, draft) : swapCourse(p, f, draft)
    );
    this.form.set(null);
  }

  cancelForm(): void {
    this.form.set(null);
  }

  // Removing asks first

  askRemove(key: string): void {
    this.form.set(null);
    this.confirming.set(key);
  }

  cancelRemove(): void {
    this.confirming.set(null);
  }

  removeCourse(at: CourseAt): void {
    this.apply((p) => removeCourse(p, at));
    this.confirming.set(null);
  }

  // Milestones

  addMilestone(): void {
    this.apply((p) => addMilestone(p));
  }

  renameMilestone(id: string, title: string): void {
    this.apply((p) => updateMilestone(p, id, { title }));
  }

  setMilestoneRung(id: string, afterRung: number): void {
    this.apply((p) => updateMilestone(p, id, { afterRung }));
  }

  setMilestoneXp(id: string, field: HTMLInputElement, current: number): void {
    const xp = field.valueAsNumber;
    if (!Number.isInteger(xp) || xp < 0) {
      field.value = String(current);
      this.toast.show('XP must be a whole number, 0 or more', 'info');
      return;
    }
    this.apply((p) => updateMilestone(p, id, { xp }));
  }

  removeMilestone(id: string): void {
    this.apply((p) => removeMilestone(p, id));
    this.confirming.set(null);
  }

  // Saving

  save(): void {
    const path = this.draft();
    if (!path || this.errors().length) return;
    this.paths.save(path);
    this.form.set(null);
    this.confirming.set(null);
    this.toast.show('Ladder saved. Employees see the changes now.');
  }

  discard(): void {
    this.draft.set(this.saved());
    this.form.set(null);
    this.confirming.set(null);
  }
}
