import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  input,
  linkedSignal,
  output,
  signal,
} from '@angular/core';

import { CatalogueCourse } from '../../../../core/models';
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
  protected readonly catalogue = inject(CourseCatalogueService);

  /** The course to edit; null to add a new one. */
  readonly course = input<CatalogueCourse | null>(null);

  /** Id of the course that was added or saved. */
  readonly saved = output<string>();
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
  readonly value = linkedSignal(() => this.startingValue());
  readonly newCategory = signal('');
  readonly errors = signal<string[]>([]);

  readonly addingCategory = computed(() => this.value().categoryId === NEW_CATEGORY);

  /** The values the form opened with, to tell whether anything has been typed. */
  private readonly initial = computed(() => JSON.stringify(this.startingValue()));

  /** Escape closes the form, unless it would throw away what's been typed. */
  onEscape(): void {
    if (JSON.stringify(this.value()) === this.initial() && !this.newCategory()) {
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

  submit(): void {
    const v = this.value();
    const errors = this.validate(v);
    this.errors.set(errors);
    if (errors.length) return;
    const categoryId = this.addingCategory()
      ? this.catalogue.addCategory(this.newCategory()).id
      : v.categoryId;
    const input = { ...v, categoryId };
    const existing = this.course();
    if (existing) {
      this.catalogue.update(existing.id, input);
      this.saved.emit(existing.id);
    } else {
      this.saved.emit(this.catalogue.add(input).id);
    }
  }
}
