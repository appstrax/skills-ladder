import { ComponentFixture, TestBed } from '@angular/core/testing';
import { convertToParamMap, ActivatedRoute, provideRouter, Router } from '@angular/router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { MESSAGES } from '@shared/auth-rules';

import { AuthService } from '../../../../core/services/auth.service';
import { Signin } from './signin';

const USER = {
  id: 1,
  firstName: 'Jane',
  lastName: 'Doe',
  username: 'jane_d',
  email: 'j@appstrax.tech',
  role: 'employee' as const,
};

describe('Signin page', () => {
  let fixture: ComponentFixture<Signin>;
  let el: HTMLElement;
  let login: ReturnType<typeof vi.fn>;
  let navigate: ReturnType<typeof vi.spyOn>;

  const q = <T extends HTMLElement>(sel: string) => el.querySelector(sel) as T;

  function create(returnUrl: string | null = null): void {
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: { login } },
        {
          provide: ActivatedRoute,
          useValue: {
            snapshot: { queryParamMap: convertToParamMap(returnUrl ? { returnUrl } : {}) },
          },
        },
      ],
    });
    navigate = vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    fixture = TestBed.createComponent(Signin);
    el = fixture.nativeElement;
    fixture.detectChanges();
  }

  function type(id: string, value: string): void {
    const input = q<HTMLInputElement>(`#${id}`);
    input.value = value;
    input.dispatchEvent(new Event('input'));
  }

  async function submit(): Promise<void> {
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();
  }

  /** Types an email and password, then submits. */
  async function signIn(password = 'secret'): Promise<void> {
    type('email', 'j@appstrax.tech');
    type('password', password);
    await submit();
  }

  beforeEach(() => {
    login = vi.fn();
  });

  it('asks for both fields before calling the API', async () => {
    create();
    await submit();
    expect(login).not.toHaveBeenCalled();
    expect(q('#password-error').textContent).toContain('Enter your email and password.');
  });

  it('signs in and goes to the dashboard', async () => {
    login.mockResolvedValue({ ok: true, user: USER });
    create();
    await signIn();
    expect(login).toHaveBeenCalledWith('j@appstrax.tech', 'secret');
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it('returns to the page the guard interrupted', async () => {
    login.mockResolvedValue({ ok: true, user: USER });
    create('/courses');
    await signIn();
    expect(navigate).toHaveBeenCalledWith('/courses');
  });

  it('falls back to the dashboard for an off-site return url', async () => {
    login.mockResolvedValue({ ok: true, user: USER });
    create('//evil.example');
    await signIn();
    expect(navigate).toHaveBeenCalledWith('/dashboard');
  });

  it.each([
    'Email or password is incorrect.',
    'Too many attempts. Try again later.',
    MESSAGES.generic,
  ])('shows the error "%s", stays put and re-enables the button', async (error) => {
    login.mockResolvedValue({ ok: false, error });
    create();
    await signIn();
    expect(q('#password-error').textContent).toContain(error);
    expect(navigate).not.toHaveBeenCalled();
    expect(q<HTMLButtonElement>('#signin').disabled).toBe(false);
  });

  it('disables the button while signing in', async () => {
    let finish!: (r: unknown) => void;
    login.mockReturnValue(new Promise((r) => (finish = r)));
    create();
    type('email', 'j@appstrax.tech');
    type('password', 'secret');
    q<HTMLFormElement>('form').dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    expect(q<HTMLButtonElement>('#signin').disabled).toBe(true);
    expect(q('#signin').textContent).toContain('LOADING');
    finish({ ok: true, user: USER });
    await fixture.whenStable();
  });

  it('clears the error when the user types again', async () => {
    login.mockResolvedValue({ ok: false, error: 'Email or password is incorrect.' });
    create();
    await signIn('nope');
    expect(q('#password-error')).not.toBeNull();
    type('password', 'nope2');
    fixture.detectChanges();
    expect(q('#password-error')).toBeNull();
  });
});
