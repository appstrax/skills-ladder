import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';

import { PERSONALITY_QUIZ } from '../../../../core/data/personality-quiz.data';
import { SessionStore } from '../../../../core/state/session.store';
import { scorePersonality } from '../../../../core/utils/personality.util';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

@Component({
  selector: 'app-personality-test',
  imports: [StepIndicator],
  templateUrl: './personality-test.html',
  styleUrl: './personality-test.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalityTest {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);

  readonly questions = PERSONALITY_QUIZ;
  readonly index = signal(0);
  /** Chosen option index per question. */
  readonly answers = signal<number[]>([]);
  readonly question = computed(() => this.questions[this.index()]);

  answer(option: number): void {
    const answers = [...this.answers()];
    answers[this.index()] = option;
    this.answers.set(answers);

    if (this.index() < this.questions.length - 1) {
      this.index.update((i) => i + 1);
      return;
    }
    this.session.savePersonality(scorePersonality(this.questions, answers));
    this.router.navigateByUrl('/onboarding/character');
  }

  back(): void {
    if (this.index() === 0) {
      this.router.navigateByUrl('/onboarding/welcome');
    } else {
      this.index.update((i) => i - 1);
    }
  }

  skip(): void {
    this.session.savePersonality(null);
    this.router.navigateByUrl('/onboarding/character');
  }
}
