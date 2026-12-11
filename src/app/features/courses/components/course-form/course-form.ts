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

import { CareerPath, CatalogueCourse } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import {
  CourseCatalogueService,
  CourseInput,
} from '../../../../core/services/course-catalogue.service';
import {
  MAX_WEIGHT,
  MIN_WEIGHT,
  tierFor,
  validWeight,
  xpFor,
} from '../../../../core/utils/tier.util';
import { Icon } from '../../../../shared/components/icon/icon';
import { addCourse } from '../../../my-path/utils/ladder-edit.util';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';

const NEW_CATEGORY = '__new';

const BLANK: CourseInput = {
  title: '',
  categoryId: '',
  weight: 3,
  provider: '',
  link: '',
  description: '',
  price: 0,
  hours: '',
  lessons: 8,
  certificate: false,
};

/** What happened when a new course was also put on a path. */
export interface Placement {
  ok: boolean;
  message: string;
}

/** Side panel where admins add a catalogue course or edit one. */
@Component({
  selector: 'app-course-form',
  imports: [Icon],
  templateUrl: './course-form.html',
  styleUrl: './course-form.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class CourseForm {
  constructor() {
    lockScrollWhile();
  }

  protected readonly catalogue = inject(CourseCatalogueService);
  private readonly paths = inject(CareerPathsService);

  /** The course to edit; null to add a new one. */
  readonly course = input<CatalogueCourse | null>(null);

  /** A new course can also go straight onto a path's rung (optional). */
  readonly placeable = input(false);

  /** Id of the course that was added or saved. */
  readonly saved = output<string>();
  /** Sent before `saved` when a new course was also put on a path, or failed to be. */
  readonly placed = output<Placement>();
  readonly closed = output<void>();

  readonly newCategoryValue = NEW_CATEGORY;
  readonly minWeight = MIN_WEIGHT;
  readonly maxWeight = MAX_WEIGHT;
  readonly xpFor = xpFor;
  readonly tierFor = tierFor;

  /** The form's values, starting from the course being edited. */
  private readonly startingValue = computed<CourseInput>(() => {
    const c = this.course();
    if (!c) return { ...BLANK };
    const { id: _id, archived: _archived, ...input } = c;
    return input;
  });
  // Only another course resets the form: a catalogue reload (e.g. on window focus) brings a fresh
  // copy of the same course, which mustn't throw away what's been typed.
  readonly value = linkedSignal<string | null, CourseInput>({
    source: () => this.course()?.id ?? null,
    computation: () => untracked(() => this.startingValue()),
  });
  readonly newCategory = signal('');
  readonly errors = signal<string[]>([]);
  /** Waiting for the API to save. */
  readonly saving = signal(false);

  readonly addingCategory = computed(() => this.value().categoryId === NEW_CATEGORY);

  readonly allPaths = this.paths.paths;
  /** Path to put a new course on; empty leaves it in the catalogue only. */
  readonly placePathId = signal('');
  readonly placePath = computed(() => this.paths.byId(this.placePathId()) ?? null);
  /** Rung on that path; another path starts on its first rung. */
  readonly placeRung = linkedSignal({ source: this.placePathId, computation: () => 0 });

  /** The values the form opened with, to tell whether anything has been typed. */
  private readonly initial = computed(() => JSON.stringify(this.startingValue()));

  /** Escape closes the form, unless it would throw away what's been typed. */
  onEscape(): void {
    if (
      JSON.stringify(this.value()) === this.initial() &&
      !this.newCategory() &&
      !this.placePathId()
    ) {
      this.closed.emit();
    }
  }

  set<K extends keyof CourseInput>(key: K, value: CourseInput[K]): void {
    this.value.update((v) => ({ ...v, [key]: value }));
  }

  private validate(v: CourseInput): string[] {
    const errors: string[] = [];
    if (!v.title.trim()) errors.push('Give the course a title.');
    if (!v.categoryId || (v.categoryId === NEW_CATEGORY && !this.newCategory().trim())) {
      errors.push('Choose a category, or name a new one.');
    }
    if (!validWeight(v.weight)) {
      errors.push(`Points must be a whole number from ${MIN_WEIGHT} to ${MAX_WEIGHT}.`);
    }
    if (!Number.isFinite(v.price) || v.price < 0) errors.push('Price must be 0 or more.');
    if (!v.hours.trim()) errors.push('Say how long the course takes, e.g. 3h 30m.');
    if (!Number.isInteger(v.lessons) || v.lessons < 1) errors.push('Lessons must be 1 or more.');
    if (v.link.trim() && !/^https?:\/\/\S+$/i.test(v.link.trim())) {
      errors.push('The link must start with http:// or https://.');
    }
    return errors;
  }

  async submit(): Promise<void> {
    if (this.saving()) return;
    const v = this.value();
    const errors = this.validate(v);
    this.errors.set(errors);
    if (errors.length) return;
    this.saving.set(true);
    try {
      let categoryId = v.categoryId;
      if (this.addingCategory()) {
        const category = await this.catalogue.addCategory(this.newCategory());
        if (typeof category === 'string') return this.errors.set([category]);
        categoryId = category.id;
      }
      const input = { ...v, categoryId };
      const existing = this.course();
      if (existing) {
        const failed = await this.catalogue.update(existing.id, input);
        if (failed) return this.errors.set([failed]);
        this.saved.emit(existing.id);
      } else {
        // Read the placement first: adding to the catalogue recomputes the paths.
        const path = this.placePath();
        const rungIndex = this.placeRung();
        const course = await this.catalogue.add(input);
        if (typeof course === 'string') return this.errors.set([course]);
        // The course exists now, so a refused placement is reported, not retried from here:
        // sending the form again would add a second copy.
        if (path) this.placed.emit(await this.place(path, rungIndex, course));
        this.saved.emit(course.id);
      }
    } finally {
      this.saving.set(false);
    }
  }

  private async place(
    path: CareerPath,
    rungIndex: number,
    course: CatalogueCourse
  ): Promise<Placement> {
    const rung = path.rungs[rungIndex];
    const failed = rung
      ? await this.paths.save(addCourse(path, rungIndex, course))
      : 'No such rung.';
    return failed
      ? {
          ok: false,
          message: `Added ${course.title} to the catalogue, but not to ${path.name}: ${failed} Add it from Admin, Paths and courses.`,
        }
      : {
          ok: true,
          message: `Added ${course.title} to ${path.name}, rung ${rungIndex + 1} (${rung.name})`,
        };
  }
}
