import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import type { PersonalityResult } from '@shared/learner-api';

import { SessionStore } from '../../../../core/state/session.store';
import { PersonalitySummary } from './personality-summary';

describe('PersonalitySummary', () => {
  let fixture: ComponentFixture<PersonalitySummary>;
  let router: Router;
  const personality = signal<PersonalityResult | null>(null);
  const loaded = signal(true);
  const onboarded = signal(false);
  const characterId = signal<string | null>(null);
  const savePersonality = vi.fn((p: PersonalityResult | null) => personality.set(p));

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';

  function create(): void {
    fixture = TestBed.createComponent(PersonalitySummary);
    fixture.detectChanges();
  }

  beforeEach(() => {
    personality.set(null);
    loaded.set(true);
    onboarded.set(false);
    characterId.set(null);
    savePersonality.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        {
          provide: SessionStore,
          useValue: { personality, loaded, onboarded, characterId, savePersonality },
        },
      ],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
  });

  it('sends a learner without a result back to the test', () => {
    create();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/onboarding/test');
  });

  it('leaves a learner who has a character alone, since a new type would wipe it', () => {
    personality.set({ code: 'INTP', closeCode: null });
    onboarded.set(true);
    characterId.set('tinkerer');
    create();
    expect(router.navigateByUrl).toHaveBeenCalledWith('/profile');
  });

  it('lets an onboarded learner without a character through, to get one', () => {
    personality.set({ code: 'INTP', closeCode: null });
    onboarded.set(true);
    create();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
    expect(text()).toContain('The Tinkerer');
  });

  it('waits for the learner’s progress to load before deciding that', () => {
    loaded.set(false);
    create();
    expect(router.navigateByUrl).not.toHaveBeenCalled();
  });

  it('summarises the personality and offers the three choices', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    expect(text()).toContain('The Tinkerer');
    expect(text()).toContain('INTP');
    expect(text()).toContain('Takes systems apart');
    expect(text()).toContain('Retake the test');
    expect(text()).toContain('Choose a different type');
    expect(text()).toContain('Start building my character');
    expect(el().querySelector('a[href="/onboarding/character"]')).toBeTruthy();
    expect(el().querySelector('a[href="/onboarding/test"]')).toBeTruthy();
    expect(text()).not.toContain('A close call');
  });

  it('mentions the near miss when one scale was close', () => {
    personality.set({ code: 'INTP', closeCode: 'INTJ' });
    create();
    expect(text()).toContain('A close call');
    expect(text()).toContain('The Tactician');
  });

  it('lets the learner pick a type by hand, replacing the result', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    expect(el().querySelector('.picker')).toBeNull();
    [...el().querySelectorAll('button')]
      .find((b) => b.textContent?.includes('Choose a different type'))!
      .click();
    fixture.detectChanges();
    expect(el().querySelectorAll('.type')).toHaveLength(16);

    [...el().querySelectorAll('.type')]
      .find((b) => b.textContent?.includes('ESFJ'))!
      .dispatchEvent(new Event('click'));
    fixture.detectChanges();
    expect(savePersonality).toHaveBeenCalledWith({ code: 'ESFJ', closeCode: null });
    expect(text()).toContain('The Healer');
    expect(el().querySelector('.picker')).toBeNull();
  });

  it('adds a longer read, with a clean link to the same type on 16Personalities', () => {
    personality.set({ code: 'INTP', closeCode: null });
    create();
    expect(text()).toContain('More about INTP');
    expect(text()).toContain('How you tend to work');
    expect(text()).toContain('What to watch for');
    const link = el().querySelector('.more-link a') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('https://www.16personalities.com/intp-personality');
    expect(link.getAttribute('rel')).toContain('noopener');
    expect(link.target).toBe('_blank');
  });

  it('has an easier-to-read text switch that restyles the page and is remembered', () => {
    localStorage.removeItem('skills-ladder.readable-questions');
    personality.set({ code: 'INTP', closeCode: null });
    create();
    const scope = el().querySelector('.scope')!;
    const toggle = el().querySelector('button[role=switch]') as HTMLButtonElement;
    expect(toggle.getAttribute('aria-checked')).toBe('false');
    expect(scope.classList.contains('is-readable')).toBe(false);
    toggle.click();
    fixture.detectChanges();
    expect(toggle.getAttribute('aria-checked')).toBe('true');
    expect(scope.classList.contains('is-readable')).toBe(true);
    expect(localStorage.getItem('skills-ladder.readable-questions')).toBe('1');
    localStorage.removeItem('skills-ladder.readable-questions');
  });
});
