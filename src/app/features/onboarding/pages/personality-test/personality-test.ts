import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  OnInit,
  signal,
} from '@angular/core';
import { Router } from '@angular/router';

import type { PersonalityQuestion } from '@shared/learner-api';

import { ApiError } from '../../../../core/services/api-client';
import { ReadableTextService } from '../../../../core/services/readable-text.service';
import { PersonalityApiService } from '../../../../core/services/personality-api.service';
import { ThemeService } from '../../../../core/theme/theme.service';
import { SessionStore } from '../../../../core/state/session.store';
import { ReadableSwitch } from '../../../../shared/components/readable-switch/readable-switch';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

const SCALE = [
  { value: 1, label: 'Strongly left', size: 64 },
  { value: 2, label: 'Somewhat left', size: 52 },
  { value: 3, label: 'Neutral', size: 44 },
  { value: 4, label: 'Somewhat right', size: 52 },
  { value: 5, label: 'Strongly right', size: 64 },
];

@Component({
  selector: 'app-personality-test',
  imports: [ReadableSwitch, StepIndicator],
  templateUrl: './personality-test.html',
  styleUrl: './personality-test.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalityTest implements OnInit {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  private readonly api = inject(PersonalityApiService);

  readonly scale = SCALE;
  protected readonly text = inject(ReadableTextService);
  readonly questions = signal<PersonalityQuestion[]>([]);
  readonly loading = signal(true);
  readonly scoring = signal(false);
  readonly error = signal<string | null>(null);
  readonly index = signal(0);
  /** Chosen value (1 to 5) per question id. */
  readonly answers = signal<Record<string, number>>({});
  readonly question = computed(() => this.questions()[this.index()]);

  readonly progress = computed(() =>
    this.questions().length ? Math.round((this.index() / this.questions().length) * 100) : 0
  );

  constructor() {
    // Onboarding's game screens use the pixel theme, whatever theme the learner picked.
    const release = inject(ThemeService).force('retro');
    inject(DestroyRef).onDestroy(release);
    // Retaking is part of first-run onboarding. Someone with a character changes it from Profile.
    effect(() => {
      if (this.session.loaded() && this.session.onboarded() && this.session.characterId()) {
        this.router.navigateByUrl('/profile');
      }
    });
  }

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
      this.router.navigateByUrl('/onboarding/result');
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
}
