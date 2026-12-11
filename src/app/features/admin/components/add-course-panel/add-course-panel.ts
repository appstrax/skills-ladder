import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
} from '@angular/core';

import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import {
  MAX_WEIGHT,
  MIN_WEIGHT,
  tierFor,
  validWeight,
  xpFor,
} from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { CourseForm } from '../../../courses/components/course-form/course-form';
import { addCourse } from '../../../my-path/utils/ladder-edit.util';
import { placementError } from '../../utils/admin-review.util';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';

/** How many search matches the list shows at once; searching narrows it further. */
const LIST_LIMIT = 40;

/**
 * Side panel for adding a course to a career path in one go: pick a catalogue course or create
 * one, then choose the path, the rung and its points.
 */
@Component({
  selector: 'app-add-course-panel',
  imports: [Icon, CourseForm],
  templateUrl: './add-course-panel.html',
  styleUrl: './add-course-panel.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AddCoursePanel {
  constructor() {
    lockScrollWhile();
  }

  private readonly paths = inject(CareerPathsService);
  protected readonly catalogue = inject(CourseCatalogueService);

  /** Path to start on; null lets the admin choose. */
  readonly pathId = input<string | null>(null);
  /** Rung to start on, on that path. */
  readonly rung = input(0);

  /** What was added, for a toast. */
  readonly added = output<string>();
  readonly closed = output<void>();

  readonly minWeight = MIN_WEIGHT;
  readonly maxWeight = MAX_WEIGHT;
  readonly xpFor = xpFor;
  readonly tierFor = tierFor;

  readonly allPaths = this.paths.paths;
  readonly query = signal('');
  readonly courseId = signal<string | null>(null);
  readonly creating = signal(false);
  // Resets only when the panel is pointed at another path, not when the path list recomputes
  // (saving a course's new points recomputes it).
  readonly chosenPathId = linkedSignal({
    source: this.pathId,
    computation: (id) => id ?? untracked(this.allPaths)[0]?.id ?? '',
  });
  /** Starts on the given rung of the given path; another path starts on its first rung. */
  readonly rungIndex = linkedSignal<string, number>({
    source: this.chosenPathId,
    computation: (_id, previous) => (previous === undefined ? untracked(this.rung) : 0),
  });
  readonly course = computed(() => this.catalogue.byId(this.courseId()));
  /** Starts at the chosen course's points; changing it changes the course everywhere. */
  readonly weight = linkedSignal(() => this.course()?.weight ?? 3);
  readonly error = signal('');
  readonly saving = signal(false);

  readonly path = computed(() => this.paths.byId(this.chosenPathId()));

  /** Active catalogue courses matching the search, leaving out those already on the path. */
  readonly matches = computed(() => {
    const q = this.query().trim().toLowerCase();
    const onPath = new Set(this.path()?.rungs.flatMap((r) => r.courses.map((c) => c.id)) ?? []);
    const found = this.catalogue
      .active()
      .filter((c) => !onPath.has(c.id))
      .filter(
        (c) =>
          !q ||
          c.title.toLowerCase().includes(q) ||
          this.catalogue.categoryName(c.categoryId).toLowerCase().includes(q)
      );
    return { shown: found.slice(0, LIST_LIMIT), more: Math.max(0, found.length - LIST_LIMIT) };
  });

  onEscape(): void {
    if (!this.creating()) this.closed.emit();
  }

  /** A course made in the form is picked straight away. */
  created(id: string): void {
    this.creating.set(false);
    this.courseId.set(id);
    this.query.set('');
    this.error.set('');
  }

  async submit(): Promise<void> {
    if (this.saving()) return;
    // Read every choice first: updating the catalogue below recomputes the paths.
    const path = this.path();
    const course = this.course();
    const rungIndex = this.rungIndex();
    const weight = this.weight();
    const error =
      placementError(path, rungIndex, course?.id ?? null) ??
      (validWeight(weight)
        ? null
        : `Points must be a whole number from ${MIN_WEIGHT} to ${MAX_WEIGHT}.`);
    if (error || !path || !course) {
      this.error.set(error ?? '');
      return;
    }
    this.saving.set(true);
    try {
      if (weight !== course.weight) {
        const { id: _id, archived: _archived, ...input } = course;
        const failed = await this.catalogue.update(course.id, { ...input, weight });
        if (failed) return this.error.set(failed);
      }
      const failed = await this.paths.save(addCourse(path, rungIndex, { ...course, weight }));
      if (failed) return this.error.set(failed);
      const rung = path.rungs[rungIndex];
      this.added.emit(
        `Added ${course.title} to ${path.name}, rung ${rungIndex + 1} (${rung.name})`
      );
    } finally {
      this.saving.set(false);
    }
  }
}
