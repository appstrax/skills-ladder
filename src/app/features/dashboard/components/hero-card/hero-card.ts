import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';

import type { CharacterLook } from '@shared/character-look';

import { Character, Course } from '../../../../core/models';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { DkSprite } from '../../../../shared/components/dk-sprite/dk-sprite';
import { ProgressBar } from '../../../../shared/components/progress-bar/progress-bar';

/** The player header: who you are, where you are on your path, and what to do next. */
@Component({
  selector: 'app-hero-card',
  imports: [RouterLink, CharacterSprite, ProgressBar, DkSprite],
  templateUrl: './hero-card.html',
  styleUrl: './hero-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class HeroCard {
  readonly firstName = input.required<string>();
  readonly pathName = input.required<string>();
  /** For example "Rung 2 of 6 · Threat modelling". */
  readonly rungLabel = input.required<string>();
  readonly course = input<Course | null>(null);
  readonly character = input<Character | null>(null);
  readonly look = input<CharacterLook | null>(null);
  readonly level = input.required<number>();
  readonly levelXp = input.required<number>();
  readonly levelXpTarget = input.required<number>();

  readonly levelPercent = computed(() =>
    this.levelXpTarget() > 0 ? Math.round((this.levelXp() / this.levelXpTarget()) * 100) : 0
  );
}
