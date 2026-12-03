import { NgTemplateOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  input,
  linkedSignal,
  output,
} from '@angular/core';

import { CareerPath } from '../../../../core/models';
import {
  MAX_WEIGHT,
  MIN_WEIGHT,
  tierFor,
  validWeight,
  xpFor,
} from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import {
  addCourse,
  findCourse,
  moveCourse,
  removeCourse,
  removeMilestone,
  setCourseWeight,
  swapCourse,
  updateMilestone,
} from '../../utils/ladder-edit.util';

/** What the admin panel is editing. */
export type PanelTarget =
  | { kind: 'course'; id: string }
  | { kind: 'add'; rungIndex: number }
  | { kind: 'stage'; id: string };

/** A course admins can pick when adding or swapping. */
export interface CatalogueCourse {
  title: string;
  weight: number;
}

/** Side panel for admins: edit a course or career stage, or add a course to a rung. */
@Component({
  selector: 'app-ladder-panel',
  imports: [NgTemplateOutlet, Icon],
  templateUrl: './ladder-panel.html',
  styleUrl: './ladder-panel.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LadderPanel {
  readonly path = input.required<CareerPath>();
  readonly target = input.required<PanelTarget>();
  readonly catalogue = input<CatalogueCourse[]>([]);

  /** The edited ladder. */
  readonly changed = output<CareerPath>();
  readonly closed = output<void>();

  readonly minWeight = MIN_WEIGHT;
  readonly maxWeight = MAX_WEIGHT;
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
  readonly title = linkedSignal({ source: this.target, computation: () => '' });
  readonly weight = linkedSignal({ source: this.target, computation: () => 3 });
  readonly error = linkedSignal({ source: this.target, computation: () => '' });

  /** Escape closes the panel, unless it would throw away a course being typed in. */
  onEscape(): void {
    if (!this.title()) this.closed.emit();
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

  /** Picking a catalogue course fills in its points too. */
  setTitle(title: string): void {
    this.title.set(title);
    const known = this.catalogue().find((c) => c.title === title);
    if (known) this.weight.set(known.weight);
    this.error.set('');
  }

  setWeight(field: HTMLInputElement): void {
    const c = this.course();
    const weight = field.valueAsNumber;
    if (!c) return;
    if (!validWeight(weight)) {
      field.value = String(c.weight);
      this.error.set(`Points must be a whole number from ${MIN_WEIGHT} to ${MAX_WEIGHT}.`);
      return;
    }
    this.error.set('');
    this.changed.emit(setCourseWeight(this.path(), c.id, weight));
  }

  /** Adds a course to the rung, or swaps the open course for a new one. */
  submit(): void {
    const draft = { title: this.title().trim(), weight: this.weight() };
    if (!draft.title) {
      this.error.set('Give the course a title.');
      return;
    }
    if (!validWeight(draft.weight)) {
      this.error.set(`Points must be from ${MIN_WEIGHT} to ${MAX_WEIGHT}.`);
      return;
    }
    const t = this.target();
    if (t.kind === 'add') this.changed.emit(addCourse(this.path(), t.rungIndex, draft));
    if (t.kind === 'course') this.changed.emit(swapCourse(this.path(), t.id, draft));
    this.closed.emit();
  }

  removeCourse(): void {
    const c = this.course();
    if (!c) return;
    this.changed.emit(removeCourse(this.path(), c.id));
    this.closed.emit();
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
