import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
} from '@angular/core';
import { RouterLink } from '@angular/router';

import { CareerPath, CatalogueCourse } from '../../../../core/models';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { pathCourses } from '../../../../core/utils/path-progress.util';
import { tierFor, xpFor } from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  addCourse,
  findCourse,
  moveCourse,
  removeCourse,
  removeMilestone,
  setCategories,
  swapCourse,
  updateMilestone,
} from '../../utils/ladder-edit.util';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';

/** What the admin panel is editing. */
export type PanelTarget =
  | { kind: 'course'; id: string }
  | { kind: 'add'; rungIndex: number }
  | { kind: 'stage'; id: string }
  | { kind: 'categories' };

/** Catalogue courses under one category, for the picker. */
interface PickerGroup {
  category: string;
  courses: CatalogueCourse[];
}

/**
 * Side panel for admins: add a catalogue course to a rung, change a course's place, swap or
 * remove it, edit a career stage, or choose the categories the path draws on.
 */
@Component({
  selector: 'app-ladder-panel',
  imports: [NgTemplateOutlet, RouterLink, Icon],
  templateUrl: './ladder-panel.html',
  styleUrl: './ladder-panel.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LadderPanel {
  constructor() {
    lockScrollWhile();
  }

  protected readonly catalogue = inject(CourseCatalogueService);

  readonly path = input.required<CareerPath>();
  readonly target = input.required<PanelTarget>();

  /** The edited ladder. */
  readonly changed = output<CareerPath>();
  readonly closed = output<void>();

  readonly xpFor = xpFor;
  readonly tierFor = tierFor;

  /** The open course and where it sits. */
  readonly at = computed(() => {
    const t = this.target();
    return t.kind === 'course' ? findCourse(this.path(), t.id) : null;
  });
  readonly course = computed(() => this.at()?.course ?? null);
  readonly rungSize = computed(() => {
    const at = this.at();
    return at ? this.path().rungs[at.ri].courses.length : 0;
  });
  readonly milestone = computed(() => {
    const t = this.target();
    return t.kind === 'stage' ? (this.path().milestones.find((m) => m.id === t.id) ?? null) : null;
  });
  readonly addRung = computed(() => {
    const t = this.target();
    return t.kind === 'add' ? (this.path().rungs[t.rungIndex] ?? null) : null;
  });

  // Panel state starts afresh whenever it opens on something else.
  readonly swapping = linkedSignal({ source: this.target, computation: () => false });
  readonly confirmingRemove = linkedSignal({ source: this.target, computation: () => false });
  readonly query = linkedSignal({ source: this.target, computation: () => '' });
  readonly error = linkedSignal({ source: this.target, computation: () => '' });

  /**
   * Catalogue courses that can go on this path: not archived, not on it already, matching the
   * search. The path's own categories come first.
   */
  readonly picker = computed(() => {
    const onPath = new Set(pathCourses(this.path()).map((c) => c.id));
    const q = this.query().trim().toLowerCase();
    const mine = new Set(this.path().categoryIds);
    const groups = new Map<string, CatalogueCourse[]>();
    for (const c of this.catalogue.active()) {
      if (onPath.has(c.id)) continue;
      const category = this.catalogue.categoryName(c.categoryId);
      if (q && !c.title.toLowerCase().includes(q) && !category.toLowerCase().includes(q)) continue;
      groups.set(c.categoryId, [...(groups.get(c.categoryId) ?? []), c]);
    }
    const toGroups = (ids: string[]): PickerGroup[] =>
      ids
        .map((id) => ({ category: this.catalogue.categoryName(id), courses: groups.get(id)! }))
        .sort((a, b) => a.category.localeCompare(b.category));
    const ids = [...groups.keys()];
    return {
      mine: toGroups(ids.filter((id) => mine.has(id))),
      others: toGroups(ids.filter((id) => !mine.has(id))),
      empty: !ids.length,
    };
  });

  /** Escape closes the panel, unless it would throw away a search being typed in. */
  onEscape(): void {
    if (!this.query()) this.closed.emit();
  }

  /** Adds the picked course to the rung, or swaps it in for the open course. */
  pick(course: CatalogueCourse): void {
    const t = this.target();
    if (t.kind === 'add') this.changed.emit(addCourse(this.path(), t.rungIndex, course));
    if (t.kind === 'course') this.changed.emit(swapCourse(this.path(), t.id, course));
    this.closed.emit();
  }

  /** Keyboard alternative to dragging: shifts the course within its rung. */
  shift(by: number): void {
    const at = this.at();
    if (at) this.changed.emit(moveCourse(this.path(), at.course.id, at.ri, at.ci + by));
  }

  /** Keyboard alternative to dragging: moves the course to the end of another rung. */
  moveToRung(select: HTMLSelectElement): void {
    const at = this.at();
    const value = select.value;
    select.value = '';
    // '' is the "Move to rung…" placeholder.
    if (!at || value === '') return;
    const to = Number(value);
    this.changed.emit(
      moveCourse(this.path(), at.course.id, to, this.path().rungs[to].courses.length)
    );
  }

  removeCourse(): void {
    const c = this.course();
    if (!c) return;
    this.changed.emit(removeCourse(this.path(), c.id));
    this.closed.emit();
  }

  toggleCategory(id: string, on: boolean): void {
    const ids = this.path().categoryIds.filter((x) => x !== id);
    this.changed.emit(setCategories(this.path(), on ? [...ids, id] : ids));
  }

  renameStage(title: string): void {
    const m = this.milestone();
    if (m) this.changed.emit(updateMilestone(this.path(), m.id, { title }));
  }

  setStageRung(afterRung: number): void {
    const m = this.milestone();
    if (m) this.changed.emit(updateMilestone(this.path(), m.id, { afterRung }));
  }

  setStageXp(field: HTMLInputElement): void {
    const m = this.milestone();
    const xp = field.valueAsNumber;
    if (!m) return;
    if (!Number.isInteger(xp) || xp < 0) {
      field.value = String(m.xp);
      this.error.set('XP must be a whole number, 0 or more.');
      return;
    }
    this.error.set('');
    this.changed.emit(updateMilestone(this.path(), m.id, { xp }));
  }

  removeStage(): void {
    const m = this.milestone();
    if (!m) return;
    this.changed.emit(removeMilestone(this.path(), m.id));
    this.closed.emit();
  }
}
