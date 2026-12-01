import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { AuthService, SignupResult } from '../../../../core/services/auth.service';
import { AuthStore } from '../../../../core/state/auth.store';
import { CatchGame } from '../../components/catch-game/catch-game';
import { Signup } from './signup';

const USER = { id: 1, firstName: 'Jane', lastName: 'Doe', email: 'jane@appstrax.tech' };
const GROUPS = [['firstName', 'lastName'], ['email'], ['password']];

describe('Signup page', () => {
  let fixture: ComponentFixture<Signup>;
  let el: HTMLElement;
  let signup: ReturnType<typeof vi.fn>;
  let router: Router;

  const q = <T extends HTMLElement>(sel: string) => el.querySelector(sel) as T;
  const text = (sel: string) => q(sel)?.textContent?.trim() ?? '';

  function create(): void {
    fixture = TestBed.createComponent(Signup);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  function type(id: string, value: string): void {
    const input = q<HTMLInputElement>(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
    input.dispatchEvent(new Event('blur'));
    fixture.detectChanges();
  }

  function clickNext(): void {
    q<HTMLButtonElement>('#next').click();
    fixture.detectChanges();
  }

  /** Types each stage's fields and presses Next; stops wherever a stage refuses to advance. */
  function fillValid(over: Partial<Record<string, string>> = {}): void {
    const v = {
      firstName: 'Jane',
      lastName: 'Doe',
      email: 'jane@appstrax.tech',
      password: 'x7#Qm2!vLp9z',
      ...over,
    };
    for (const group of GROUPS) {
      for (const id of group) if (q(`#${id}`)) type(id, v[id as keyof typeof v]);
      if (q('#next')) clickNext();
    }
  }

  async function submit(): Promise<void> {
    q<HTMLButtonElement>('button[type=submit]').click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  beforeEach(() => {
    vi.useFakeTimers();
    signup = vi.fn<() => Promise<SignupResult>>().mockResolvedValue({ ok: true, user: USER });
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: AuthService, useValue: { signup, me: vi.fn() } }],
    });
    router = TestBed.inject(Router);
    vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
    create();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });

  it('shows only the name fields on stage 1', () => {
    expect(q('#firstName')).not.toBeNull();
    expect(q('#lastName')).not.toBeNull();
    expect(q('#email')).toBeNull();
    expect(q('#password')).toBeNull();
    expect(q('#start')).toBeNull();
  });

  it('shows inline errors and stays on stage 1 when Next is pressed with empty names', () => {
    clickNext();
    for (const id of ['firstName', 'lastName']) {
      expect(text(`#${id}-error`), id).not.toBe('');
      expect(q(`#${id}`).getAttribute('aria-invalid')).toBe('true');
    }
    expect(q('#email')).toBeNull();
  });

  it('treats Enter as Next on stages 1 to 3 and never sends the account early', () => {
    type('firstName', 'Jane');
    type('lastName', 'Doe');
    q('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(q('#email')).not.toBeNull();

    type('email', 'jane@appstrax.tech');
    q('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(q('#password')).not.toBeNull();

    type('password', 'x7#Qm2!vLp9z');
    q('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(signup).not.toHaveBeenCalled();
    expect(q('#start')).not.toBeNull();
  });

  it('moves keyboard focus to the first field of the new stage', () => {
    type('firstName', 'Jane');
    type('lastName', 'Doe');
    clickNext();
    expect(document.activeElement?.id).toBe('email');

    q<HTMLButtonElement>('#back').click();
    fixture.detectChanges();
    expect(document.activeElement?.id).toBe('firstName');
  });

  it('puts focus on the PRESS START button when the final stage opens', () => {
    fillValid();
    expect(document.activeElement?.id).toBe('start');
  });

  it('keeps what was typed when going back', () => {
    type('firstName', 'Jane');
    type('lastName', 'Doe');
    clickNext();
    q<HTMLButtonElement>('#back').click();
    fixture.detectChanges();
    expect(q<HTMLInputElement>('#firstName').value).toBe('Jane');
    expect(q<HTMLInputElement>('#lastName').value).toBe('Doe');
  });

  it('lets the stage indicator jump only to stages already reached', () => {
    const buttons = () => el.querySelectorAll('nav[aria-label=Stages] button');
    expect(buttons()).toHaveLength(1);
    type('firstName', 'Jane');
    type('lastName', 'Doe');
    clickNext();
    expect(buttons()).toHaveLength(2);
    (buttons()[0] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(q('#firstName')).not.toBeNull();
    expect(buttons()).toHaveLength(2);
  });

  it('rejects an email outside the company domain and stays on the email stage', () => {
    fillValid({ email: 'jane@gmail.com' });
    expect(text('#email-error')).toContain('@appstrax.tech');
    expect(q('#password')).toBeNull();
    expect(signup).not.toHaveBeenCalled();
  });

  it('rejects an 11 character password on the password stage', () => {
    fillValid({ password: 'a1b2c3d4e5f' });
    expect(text('#password-error')).toContain('12');
    expect(q('#start')).toBeNull();
    expect(signup).not.toHaveBeenCalled();
  });

  it('accepts an apostrophe in a name', async () => {
    fillValid({ lastName: "O'Brien" });
    await submit();
    expect(signup).toHaveBeenCalledTimes(1);
  });

  it('shows the name message for markup in a name', () => {
    fillValid({ firstName: '<script>alert(1)</script>' });
    expect(text('#firstName-error')).not.toBe('');
    expect(q('#email')).toBeNull();
    expect(signup).not.toHaveBeenCalled();
  });

  it('sends one request even when the button is clicked twice, and shows a loading label', () => {
    let finish!: (r: SignupResult) => void;
    signup.mockReturnValue(new Promise<SignupResult>((r) => (finish = r)));
    fillValid();
    q<HTMLButtonElement>('button[type=submit]').click();
    q<HTMLButtonElement>('button[type=submit]').click();
    fixture.detectChanges();

    expect(signup).toHaveBeenCalledTimes(1);
    expect(q<HTMLButtonElement>('button[type=submit]').disabled).toBe(true);
    expect(text('button[type=submit]').toLowerCase()).toContain('loading');
    finish({ ok: false, kind: 'network', errors: { form: 'x' } });
  });

  it('starts the session and goes to the personality test after the ready screen', async () => {
    fillValid();
    await submit();

    expect(TestBed.inject(AuthStore).user()).toEqual(USER);
    expect(text('.ready')).toContain('PLAYER 1 READY');
    expect(router.navigateByUrl).not.toHaveBeenCalled();

    await vi.advanceTimersByTimeAsync(1300);
    expect(router.navigateByUrl).toHaveBeenCalledWith('/onboarding/test');
  });

  it('shows names from the server as text, never as markup', async () => {
    const evil = '<img src=x onerror=alert(1)>';
    signup.mockResolvedValue({ ok: true, user: { ...USER, firstName: evil } });
    fillValid();
    await submit();
    expect(q('.ready img')).toBeNull();
    expect(text('.ready')).toContain(evil);
  });

  it('returns to the email stage on a duplicate and shows the message with a sign in link', async () => {
    signup.mockResolvedValue({
      ok: false,
      kind: 'duplicate',
      errors: { email: 'That email is already registered. Try signing in.' },
    });
    fillValid();
    await submit();
    expect(q('#email')).not.toBeNull();
    expect(text('#email-error')).toContain('already registered');
    expect(q('#email-error a')?.getAttribute('href')).toBe('/signin');
  });

  it('returns to the name stage when the server rejects a name', async () => {
    signup.mockResolvedValue({
      ok: false,
      kind: 'validation',
      errors: { firstName: 'Use letters only.' },
    });
    fillValid();
    await submit();
    expect(q('#firstName')).not.toBeNull();
    expect(text('#firstName-error')).toContain('letters');
  });

  it('shows a friendly message and re-enables the button when the API is unreachable', async () => {
    signup.mockResolvedValue({
      ok: false,
      kind: 'network',
      errors: { form: 'Something went wrong. Please try again.' },
    });
    fillValid();
    await submit();
    expect(text('.form-error')).toContain('try again');
    expect(q<HTMLButtonElement>('button[type=submit]').disabled).toBe(false);
  });

  it('links to the sign in page', () => {
    expect(q('a[href="/signin"]')).not.toBeNull();
  });

  it('lets a 254 character email through to the final stage, without any game', () => {
    const long = `${'a'.repeat(254 - '@appstrax.tech'.length)}@appstrax.tech`;
    expect(long).toHaveLength(254);
    fillValid({ email: long });
    expect(q('#start')).not.toBeNull();
    expect(q('app-catch-game')).toBeNull();
  });

  describe('with games enabled', () => {
    beforeEach(() => {
      vi.stubGlobal('matchMedia', () => ({ matches: true }));
      vi.stubGlobal('requestAnimationFrame', () => 0);
      vi.stubGlobal('cancelAnimationFrame', () => undefined);
      create();
      type('firstName', 'Jane');
      type('lastName', 'Doe');
      clickNext();
      type('email', 'jane@appstrax.tech');
    });

    it('shows the catch game on the email stage and the initials picker on the name stage', () => {
      expect(q('app-catch-game')).not.toBeNull();
      q<HTMLButtonElement>('#back').click();
      fixture.detectChanges();
      expect(q('app-initials-picker')).not.toBeNull();
    });

    it('hides the game when SKIP GAME is pressed and still lets the player continue', () => {
      q<HTMLButtonElement>('#skip-game').click();
      fixture.detectChanges();
      expect(q('app-catch-game')).toBeNull();
      clickNext();
      expect(q('#password')).not.toBeNull();
    });

    it('shows EMAIL LOCKED when the game locks and clears it when the email is edited', () => {
      fixture.debugElement.query(By.directive(CatchGame)).componentInstance.locked.emit(true);
      fixture.detectChanges();
      expect(text('.locked-badge')).toContain('EMAIL LOCKED');

      type('email', 'jane2@appstrax.tech');
      expect(q('.locked-badge')).toBeNull();
    });

    it('does not show EMAIL LOCKED for a fresh game after leaving and returning to the email stage', () => {
      fixture.debugElement.query(By.directive(CatchGame)).componentInstance.locked.emit(true);
      fixture.detectChanges();
      clickNext();
      q<HTMLButtonElement>('#back').click();
      fixture.detectChanges();
      expect(q('app-catch-game')).not.toBeNull();
      expect(q('.locked-badge')).toBeNull();
    });
  });

  it('does not render any game when matchMedia is unavailable', () => {
    type('firstName', 'Jane');
    type('lastName', 'Doe');
    clickNext();
    expect(q('app-catch-game')).toBeNull();
    expect(q('app-initials-picker')).toBeNull();
  });
});
