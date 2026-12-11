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

import {
  MAX_ONBOARDING_MINUTES,
  MAX_ONBOARDING_STEPS,
  ONBOARDING_ICONS,
  STEP_PROOF_KINDS,
  type OnboardingCourse,
  type OnboardingCourseInput,
  type OnboardingStepInput,
} from '@shared/catalogue';

import { CourseCatalogueService } from '../../../../core/services/course-catalogue.service';
import { Icon } from '../../../../shared/components/icon/icon';
import { PROOF_LABEL } from '../../../company-onboarding/utils/onboarding-tree.util';
import { lockScrollWhile } from '../../../../core/utils/scroll-lock.util';

const BLANK_STEP: OnboardingStepInput = {
  title: '',
  instructions: '',
  expected: '',
  proof: 'screenshot',
};

const BLANK: OnboardingCourseInput = {
  title: '',
  icon: 'book',
  summary: '',
  minutes: 20,
  steps: [{ ...BLANK_STEP }],
};

/**
 * Side panel where admins add a company onboarding course or edit one: its steps, what good proof
 * of each looks like, and the kind of proof the learner sends.
 */
@Component({
  selector: 'app-onboarding-course-form',
  imports: [Icon],
  templateUrl: './onboarding-course-form.html',
  styleUrl: './onboarding-course-form.scss',
  host: { '(document:keydown.escape)': 'onEscape()' },
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class OnboardingCourseForm {
  constructor() {
    lockScrollWhile();
  }

  private readonly catalogue = inject(CourseCatalogueService);

  /** The course to edit; null to add a new one. */
  readonly course = input<OnboardingCourse | null>(null);

  /** Id of the course that was added or saved. */
  readonly saved = output<string>();
  readonly closed = output<void>();

  readonly icons = ONBOARDING_ICONS;
  readonly proofKinds = STEP_PROOF_KINDS;
  readonly proofLabel = PROOF_LABEL;
  readonly maxMinutes = MAX_ONBOARDING_MINUTES;
  readonly maxSteps = MAX_ONBOARDING_STEPS;

  private readonly startingValue = computed<OnboardingCourseInput>(() => {
    const c = this.course();
    if (!c) return structuredClone(BLANK);
    const { id: _id, archived: _archived, ...input } = c;
    return structuredClone(input);
  });
  // Only another course resets the form: a catalogue reload brings a fresh copy of the same one,
  // which mustn't throw away what's been typed.
  readonly value = linkedSignal<string | null, OnboardingCourseInput>({
    source: () => this.course()?.id ?? null,
    computation: () => untracked(() => this.startingValue()),
  });
  readonly errors = signal<string[]>([]);
  /** Waiting for the API to save. */
  readonly saving = signal(false);

  private readonly initial = computed(() => JSON.stringify(this.startingValue()));

  /** Escape closes the form, unless it would throw away what's been typed. */
  onEscape(): void {
    if (JSON.stringify(this.value()) === this.initial()) this.closed.emit();
  }

  set<K extends keyof OnboardingCourseInput>(key: K, value: OnboardingCourseInput[K]): void {
    this.value.update((v) => ({ ...v, [key]: value }));
  }

  setStep<K extends keyof OnboardingStepInput>(
    index: number,
    key: K,
    value: OnboardingStepInput[K]
  ): void {
    this.set(
      'steps',
      this.value().steps.map((s, i) => (i === index ? { ...s, [key]: value } : s))
    );
  }

  addStep(): void {
    if (this.value().steps.length < MAX_ONBOARDING_STEPS) {
      this.set('steps', [...this.value().steps, { ...BLANK_STEP }]);
    }
  }

  removeStep(index: number): void {
    this.set(
      'steps',
      this.value().steps.filter((_, i) => i !== index)
    );
  }

  moveStep(index: number, by: -1 | 1): void {
    const steps = [...this.value().steps];
    const to = index + by;
    if (to < 0 || to >= steps.length) return;
    [steps[index], steps[to]] = [steps[to], steps[index]];
    this.set('steps', steps);
  }

  private validate(v: OnboardingCourseInput): string[] {
    const errors: string[] = [];
    if (!v.title.trim()) errors.push('Give the course a title.');
    if (!Number.isInteger(v.minutes) || v.minutes < 1 || v.minutes > MAX_ONBOARDING_MINUTES) {
      errors.push(`Minutes must be a whole number from 1 to ${MAX_ONBOARDING_MINUTES}.`);
    }
    if (!v.steps.length) errors.push('Add at least one step.');
    v.steps.forEach((s, i) => {
      if (!s.title.trim()) errors.push(`Give step ${i + 1} a title.`);
      if (!s.expected.trim()) errors.push(`Say what step ${i + 1}’s proof should show.`);
    });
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
      const existing = this.course();
      if (existing) {
        const failed = await this.catalogue.updateOnboarding(existing.id, v);
        if (failed) return this.errors.set([failed]);
        this.saved.emit(existing.id);
      } else {
        const course = await this.catalogue.addOnboarding(v);
        if (typeof course === 'string') return this.errors.set([course]);
        this.saved.emit(course.id);
      }
    } finally {
      this.saving.set(false);
    }
  }
}
