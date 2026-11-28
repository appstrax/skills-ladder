import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import { CHARACTERS } from '../../../../core/data/characters.data';
import { Character } from '../../../../core/models';
import { CareerPathsService } from '../../../../core/services/career-paths.service';
import { SessionStore } from '../../../../core/state/session.store';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

type Match = 'best' | 'close' | null;

interface CharacterOption {
  character: Character;
  match: Match;
  suitsMyPath: boolean;
  /** Names of the paths this character suits. */
  suits: { id: string; name: string }[];
}

@Component({
  selector: 'app-choose-character',
  imports: [RouterLink, CharacterSprite, StepIndicator],
  templateUrl: './choose-character.html',
  styleUrl: './choose-character.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChooseCharacter {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly paths = inject(CareerPathsService);
  protected readonly session = inject(SessionStore);

  /** `?change=1` when coming from Profile to switch character after onboarding. */
  readonly change = input<string>();
  readonly isChange = computed(() => !!this.change() && this.session.onboarded());

  readonly bestMatch = computed(() => this.byCode(this.session.personality()?.code));
  readonly closeMatch = computed(() => this.byCode(this.session.personality()?.closeCode));

  /** Matches first, then characters suited to the chosen path, then everyone else. */
  readonly options = computed<CharacterOption[]>(() => {
    const best = this.bestMatch()?.id;
    const close = this.closeMatch()?.id;
    const myPath = this.session.pathId();
    const rank = (o: CharacterOption) =>
      o.match === 'best' ? 0 : o.match === 'close' ? 1 : o.suitsMyPath ? 2 : 3;
    return CHARACTERS.map((character) => ({
      character,
      match: (character.id === best ? 'best' : character.id === close ? 'close' : null) as Match,
      suitsMyPath: this.session.pathChosen() && character.suits.includes(myPath),
      suits: character.suits.map((id) => ({ id, name: this.paths.byId(id)?.name ?? id })),
    })).sort((a, b) => rank(a) - rank(b));
  });

  readonly selected = signal(
    this.session.characterId() ?? this.bestMatch()?.id ?? this.options()[0].character.id
  );
  readonly selectedCharacter = computed(
    () => CHARACTERS.find((c) => c.id === this.selected())!
  );

  continue(): void {
    this.session.chooseCharacter(this.selected());
    if (this.isChange()) {
      this.toast.show(`You're now playing as ${this.selectedCharacter().name}`);
      this.router.navigateByUrl('/profile');
    } else {
      this.router.navigateByUrl('/onboarding/ready');
    }
  }

  private byCode(code: string | null | undefined): Character | null {
    return CHARACTERS.find((c) => c.code === code) ?? null;
  }
}
