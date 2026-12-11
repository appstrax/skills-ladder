import { computed, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { CharacterLook, isCharacterLook, STARTING_LOOK } from '@shared/character-look';
import type { PersonalityResult } from '@shared/learner-api';

import { CHARACTERS } from '../../../../core/data/characters.data';
import { SessionStore } from '../../../../core/state/session.store';
import { ChooseCharacter } from './choose-character';

describe('ChooseCharacter', () => {
  let fixture: ComponentFixture<ChooseCharacter>;
  let router: Router;
  const personality = signal<PersonalityResult | null>(null);
  const loaded = signal(true);
  const characterLook = signal<CharacterLook | null>(null);
  const onboarded = signal(false);
  const chooseCharacter = vi.fn();
  const completeOnboarding = vi.fn();
  const chosen = signal<{ id: string; code: string } | null>(null);
  /** Like the store: the chosen character, else the one the personality points to. */
  const character = computed(
    () => chosen() ?? CHARACTERS.find((c) => c.code === personality()?.code) ?? null
  );

  const el = () => fixture.nativeElement as HTMLElement;
  const button = (label: string) =>
    [...el().querySelectorAll('button, a')].find((b) =>
      b.textContent?.includes(label)
    ) as HTMLElement;

  function create(): void {
    fixture = TestBed.createComponent(ChooseCharacter);
    fixture.detectChanges();
  }

  beforeEach(() => {
    personality.set(null);
    loaded.set(true);
    characterLook.set(null);
    onboarded.set(false);
    chooseCharacter.mockClear();
    completeOnboarding.mockClear();
    chosen.set(null);
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionStore,
          useValue: {
            personality,
            loaded,
            characterLook,
            character,
            onboarded,
            chooseCharacter,
            completeOnboarding,
          },
        },
      ],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('sends a learner who has not done the test back to it', () => {
    create();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/onboarding/test');
  });

  it('shows the character the test points to, wearing the starting look', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    expect(el().textContent).toContain('The Tinkerer');
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    button('Play as').click();
    expect(chooseCharacter).toHaveBeenCalledWith('tinkerer', STARTING_LOOK);
    expect(completeOnboarding).toHaveBeenCalled();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/dashboard');
  });

  it('offers a personality’s own gadget first, tagged as its own', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    button('Gadget').click();
    fixture.detectChanges();
    const tiles = [...el().querySelectorAll('.tile')].map((t) => t.textContent?.trim() ?? '');
    expect(tiles).toHaveLength(3); // plain, its own, one shared
    expect(tiles[1]).toContain('Screwdriver');
    expect(tiles[1]).toContain('Your own');
    expect(tiles[2]).toContain('Circuit board');
  });

  it('shuffles to a valid look and resets to where it started', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    button('Shuffle look').click();
    const shuffled = fixture.componentInstance.look();
    expect(isCharacterLook(shuffled)).toBe(true);
    button('Reset').click();
    expect(fixture.componentInstance.look()).toEqual(STARTING_LOOK);
  });

  it('when changing the look later, dresses the character they already have', () => {
    onboarded.set(true);
    chosen.set({ id: 'tactician', code: 'INTJ' });
    personality.set({ code: 'INTP', closeCode: null });
    fixture = TestBed.createComponent(ChooseCharacter);
    fixture.detectChanges();
    expect(fixture.componentInstance.character()?.id).toBe('tactician');
    button('Save look').click();
    expect(chooseCharacter).toHaveBeenCalledWith('tactician', STARTING_LOOK);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/profile');
  });

  it('shows the saved look once it arrives after a reload, and saves that, not the default', () => {
    onboarded.set(true);
    loaded.set(false);
    chosen.set({ id: 'tactician', code: 'INTJ' });
    fixture = TestBed.createComponent(ChooseCharacter);
    fixture.detectChanges();
    const saved = { ...STARTING_LOOK, hairStyle: 'spiky' as const };
    characterLook.set(saved);
    loaded.set(true);
    fixture.detectChanges();
    button('Save look').click();
    expect(chooseCharacter).toHaveBeenCalledWith('tactician', saved);
  });

  it('changes a look without a test result, since the character is already known', () => {
    onboarded.set(true);
    chosen.set({ id: 'tactician', code: 'INTJ' });
    fixture = TestBed.createComponent(ChooseCharacter);
    fixture.detectChanges();
    expect(router.navigateByUrl).not.toHaveBeenCalledWith('/onboarding/test');
  });

  it('names colours instead of reading out hex codes', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    const labels = [...el().querySelectorAll('.swatch')].map((s) => s.getAttribute('aria-label'));
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) expect(label).not.toMatch(/#/);
    expect(labels).toContain('Colour: Chestnut');
  });

  it('is a proper tab list: one tab in the tab order, arrow keys move between them', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    const tabs = () => [...el().querySelectorAll<HTMLElement>('[role=tab]')];
    expect(tabs().filter((t) => t.tabIndex === 0)).toHaveLength(1);
    const panel = el().querySelector('[role=tabpanel]')!;
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[0].id);
    expect(tabs()[0].getAttribute('aria-controls')).toBe(panel.id);

    tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }));
    fixture.detectChanges();
    expect(tabs()[1].getAttribute('aria-selected')).toBe('true');
    expect(panel.getAttribute('aria-labelledby')).toBe(tabs()[1].id);
    tabs()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }));
    tabs()[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'End' }));
    fixture.detectChanges();
    expect(tabs().at(-1)!.getAttribute('aria-selected')).toBe('true');
  });
});
