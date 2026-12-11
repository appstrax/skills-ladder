import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  untracked,
  inject,
  signal,
} from '@angular/core';
import { Router, RouterLink } from '@angular/router';

import {
  type CharacterLook,
  COLOUR_NAMES,
  EYE_COLOURS,
  gearOptions,
  GEAR_SLOTS,
  type GearSlot,
  HAIR_COLOURS,
  HAIR_STYLES,
  SKIN_TONES,
  STARTING_LOOK,
} from '@shared/character-look';

import { ThemeService } from '../../../../core/theme/theme.service';
import { SessionStore } from '../../../../core/state/session.store';
import { CharacterSprite } from '../../../../shared/components/character-sprite/character-sprite';
import { ToastService } from '../../../../shared/components/toast/toast.service';
import { StepIndicator } from '../../components/step-indicator/step-indicator';

const SLOT_LABELS: Record<GearSlot, string> = {
  hat: 'Headwear',
  held: 'Gadget',
  shirt: 'Shirt',
  pants: 'Pants',
  shoes: 'Shoes',
};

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
  protected readonly session = inject(SessionStore);

  /** Someone who has finished onboarding is changing their look, not making their first. */
  readonly isChange = computed(() => this.session.onboarded());

  /** The one character: the learner's own, or the one their personality points to. */
  readonly character = this.session.character;

  readonly look = signal<CharacterLook>(this.session.characterLook() ?? STARTING_LOOK);
  /** What the page opened with: a reload opens before the saved look has arrived. */
  private readonly opened = this.look();

  /** The free colour pickers, by tab. */
  readonly swatches = {
    hair: { label: 'Colour', key: 'hair', colours: HAIR_COLOURS },
    eyes: { label: 'Eye colour', key: 'eyes', colours: EYE_COLOURS },
    skin: { label: 'Skin colour', key: 'skin', colours: SKIN_TONES },
  } as const;
  readonly swatch = computed(() => {
    const t = this.tab();
    return t === 'hair' || t === 'eyes' || t === 'skin' ? this.swatches[t] : null;
  });
  readonly hairStyles = HAIR_STYLES;

  /** The edit tabs above the character: what is always free, then each gear slot. */
  readonly tabs = computed<{ id: string; label: string }[]>(() => [
    { id: 'hair', label: 'Hair' },
    { id: 'eyes', label: 'Eyes' },
    { id: 'skin', label: 'Skin' },
    ...this.slots().map((s) => ({ id: s.slot, label: s.label })),
  ]);
  readonly tab = signal('hair');
  /** The open tab's gear slot, when it is one. */
  readonly activeSlot = computed(() => this.slots().find((s) => s.slot === this.tab()) ?? null);

  readonly slots = computed(() => {
    const c = this.character();
    return GEAR_SLOTS.map((slot) => ({
      slot,
      label: SLOT_LABELS[slot],
      options: c ? gearOptions(c.code, slot) : [],
    }));
  });

  constructor() {
    // The test, the result and this page use the pixel theme, whatever theme the learner picked.
    const release = inject(ThemeService).force('retro');
    inject(DestroyRef).onDestroy(release);
    // The test comes first: with no result there is no character to show, so send them to it.
    effect(() => {
      if (this.session.loaded() && !this.character()) {
        this.router.navigateByUrl('/onboarding/test');
      }
    });
    // Once the saved look arrives, show it, unless they have already started changing the default.
    effect(() => {
      const saved = this.session.characterLook();
      if (this.session.loaded() && saved && untracked(this.look) === this.opened)
        this.look.set(saved);
    });
  }

  /** The name of a colour, for its label. */
  colourName(colour: string): string {
    return COLOUR_NAMES[colour] ?? colour;
  }

  /** Arrow keys, Home and End move between the tabs, as in any tab list. */
  onTabKey(event: KeyboardEvent): void {
    const ids = this.tabs().map((t) => t.id);
    const i = ids.indexOf(this.tab());
    const next = {
      ArrowRight: (i + 1) % ids.length,
      ArrowLeft: (i - 1 + ids.length) % ids.length,
      Home: 0,
      End: ids.length - 1,
    }[event.key];
    if (next === undefined) return;
    event.preventDefault();
    this.tab.set(ids[next]);
    const buttons = (event.currentTarget as HTMLElement).parentElement?.querySelectorAll(
      '[role=tab]'
    );
    (buttons?.[next] as HTMLElement | undefined)?.focus();
  }

  /** The current look with one thing changed, to draw what choosing it would look like. */
  with<K extends keyof CharacterLook>(key: K, value: CharacterLook[K]): CharacterLook {
    return { ...this.look(), [key]: value };
  }

  set<K extends keyof CharacterLook>(key: K, value: CharacterLook[K]): void {
    this.look.update((l) => ({ ...l, [key]: value }));
  }

  /** What the open tab is about, shown above its options. */
  readonly panelTitle = computed(() => this.tabs().find((x) => x.id === this.tab())?.label ?? '');
  readonly panelHint = computed(() => {
    switch (this.tab()) {
      case 'hair':
        return 'Pick a style and a colour.';
      case 'eyes':
        return 'Pick an eye colour.';
      case 'skin':
        return 'Pick a skin colour.';
      case 'held':
        return `${this.character()?.name ?? 'Your character'}'s own gadget, one to share with others, or nothing at all.`;
      default:
        return 'Two to try, or leave it plain.';
    }
  });

  /** A random look: every colour and style, and a random choice, or nothing, in each gear slot. */
  shuffle(): void {
    const pick = <T>(list: readonly T[]): T => list[Math.floor(Math.random() * list.length)];
    const gear: Partial<CharacterLook> = {};
    for (const s of this.slots()) {
      gear[s.slot] = pick([null, ...s.options.map((o) => o.id)]);
    }
    this.look.set({
      ...this.look(),
      skin: pick(SKIN_TONES),
      hair: pick(HAIR_COLOURS),
      hairStyle: pick(HAIR_STYLES),
      eyes: pick(EYE_COLOURS),
      ...gear,
    });
  }

  /** Back to the look this page opened with. */
  reset(): void {
    this.look.set(this.session.characterLook() ?? STARTING_LOOK);
  }

  continue(): void {
    const c = this.character();
    if (!c) return;
    this.session.chooseCharacter(c.id, this.look());
    if (this.isChange()) {
      this.toast.show(`Looking sharp, ${c.name}`);
      this.router.navigateByUrl('/profile');
    } else {
      // The last onboarding step: finish it and land on the dashboard.
      this.session.completeOnboarding();
      this.toast.show(`Welcome aboard, ${c.name}. Start with company onboarding.`);
      this.router.navigateByUrl('/dashboard');
    }
  }
}
