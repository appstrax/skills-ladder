import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CHARACTERS } from '../../../../core/data/characters.data';
import {
  furtherReadingUrl,
  PERSONALITY_PROFILES,
} from '../../../../core/data/personality-profiles.data';
import { ReadableTextService } from '../../../../core/services/readable-text.service';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { ThemeService } from '../../../../core/theme/theme.service';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { ReadableSwitch } from '../../../../shared/components/readable-switch/readable-switch';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

@Component({
  selector: 'app-personality-summary',
  imports: [CharacterSprite, ReadableSwitch, RouterLink, StepIndicator],
  templateUrl: './personality-summary.html',
  styleUrl: './personality-summary.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class PersonalitySummary {
  private readonly router = inject(Router);
  private readonly paths = inject(CareerPathsService);
  protected readonly session = inject(SessionStore);
  protected readonly text = inject(ReadableTextService);

  readonly types = CHARACTERS;
  /** Whether the list of all sixteen types is open, for picking one by hand. */
  readonly choosing = signal(false);

  readonly character = computed(
    () => CHARACTERS.find((c) => c.code === this.session.personality()?.code) ?? null
  );
  /** The type the answers nearly pointed to, when one scale was close. */
  readonly nearMiss = computed(() => {
    const close = this.session.personality()?.closeCode;
    const c = close ? CHARACTERS.find((x) => x.code === close) : null;
    return c && c.code !== this.character()?.code ? c : null;
  });
  readonly profile = computed(() => PERSONALITY_PROFILES[this.character()?.code ?? ''] ?? null);
  readonly readMoreUrl = computed(() => furtherReadingUrl(this.character()?.code ?? ''));
  readonly suits = computed(() =>
    (this.character()?.suits ?? []).map((id) => this.paths.byId(id)?.name ?? id)
  );

  constructor() {
    const release = inject(ThemeService).force('retro');
    inject(DestroyRef).onDestroy(release);
    effect(() => {
      if (!this.session.loaded()) return;
      // They already have a character: a changed type would wipe it, and Profile changes looks.
      if (this.session.onboarded() && this.session.characterId()) {
        this.router.navigateByUrl('/profile');
      }
      // Nothing to summarise until the test is done.
      else if (!this.character()) this.router.navigateByUrl('/onboarding/test');
    });
  }

  /** Takes a type by hand in place of the test's result. */
  pick(code: string): void {
    this.session.savePersonality({ code, closeCode: null });
    this.choosing.set(false);
  }
}
