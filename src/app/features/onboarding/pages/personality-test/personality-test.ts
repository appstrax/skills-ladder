import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import type { PersonalityQuestion } from '@shared/learner-api';

import { ApiError } from '../../../../core/services/api-client';
import { PersonalityApiService } from '../../../../core/services/personality-api.service';
import { SessionStore } from '../../../../core/state/session.store';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

const SCALE = [
  { value: 1, label: 'Strongly left' },
  { value: 2, label: 'Somewhat left' },
  { value: 3, label: 'Neutral' },
  { value: 4, label: 'Somewhat right' },
  { value: 5, label: 'Strongly right' },
];

@Component({
  selector: 'app-personality-test',
  imports: [StepIndicator],
  templateUrl: './personality-test.html',
  styleUrl: './personality-test.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalityTest implements OnInit {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  private readonly api = inject(PersonalityApiService);

  readonly scale = SCALE;
  readonly questions = signal<PersonalityQuestion[]>([]);
  readonly loading = signal(true);
  readonly scoring = signal(false);
  readonly error = signal<string | null>(null);
  readonly index = signal(0);
  /** Chosen 1 to 5 value per question id. */
  readonly answers = signal<Record<string, number>>({});
  readonly question = computed(() => this.questions()[this.index()]);

  ngOnInit(): void {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set(null);
    try {
      this.questions.set(await this.api.questions());
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'The test could not be loaded.');
    }
    this.loading.set(false);
  }

  async answer(value: number): Promise<void> {
    const q = this.question();
    if (!q || this.scoring()) return;
    const answers = { ...this.answers(), [String(q.id)]: value };
    this.answers.set(answers);

    if (this.index() < this.questions().length - 1) {
      this.index.update((i) => i + 1);
      return;
    }
    this.scoring.set(true);
    this.error.set(null);
    try {
      this.session.savePersonality(await this.api.calculate(answers));
      this.router.navigateByUrl('/onboarding/character');
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'The test could not be scored.');
      this.scoring.set(false);
    }
  }

  /** Steps back one question; the earlier answer stays selected and can be changed. */
  previous(): void {
    if (this.index() > 0 && !this.scoring()) this.index.update((i) => i - 1);
  }

  /** Leaves the test for the previous onboarding step. */
  back(): void {
    this.router.navigateByUrl('/onboarding/welcome');
  }

  skip(): void {
    this.session.savePersonality(null);
    this.router.navigateByUrl('/onboarding/character');
  }
}
