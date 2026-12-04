import { Injectable } from '@angular/core';

import { MESSAGES, type PublicUser, type SignupInput } from '@shared/auth-messages';

export type AuthUser = PublicUser;

export type SignupFailure = 'validation' | 'duplicate' | 'rate-limited' | 'network';

export type SignupResult =
  { ok: true; user: AuthUser } | { ok: false; kind: SignupFailure; errors: Record<string, string> };

/** On failure `error` is the message to show: the server's, or a generic one if it was unreachable. */
export type LoginResult = { ok: true; user: AuthUser } | { ok: false; error: string };

interface AuthBody {
  user?: AuthUser;
  errors?: Record<string, string>;
}

/** Talks to the Skill Ladder API. The session itself lives in an HttpOnly cookie, never in JS. */
@Injectable({ providedIn: 'root' })
export class AuthService {
  async signup(input: SignupInput): Promise<SignupResult> {
    const reply = await this.post('/api/auth/signup', input);
    if (!reply) return this.failure('network');
    const { status, body } = reply;
    if (reply.ok && body.user) return { ok: true, user: body.user };
    const errors = body.errors ?? { form: MESSAGES.generic };
    if (status === 400) return { ok: false, kind: 'validation', errors };
    if (status === 409) return { ok: false, kind: 'duplicate', errors };
    if (status === 429) return { ok: false, kind: 'rate-limited', errors };
    return this.failure('network');
  }

  async login(email: string, password: string): Promise<LoginResult> {
    const reply = await this.post('/api/auth/login', { email, password });
    if (reply?.ok && reply.body.user) return { ok: true, user: reply.body.user };
    // Only the 400, 401 and 429 answers carry a message meant for people.
    const known = reply && [400, 401, 429].includes(reply.status);
    return { ok: false, error: (known && reply.body.errors?.['form']) || MESSAGES.generic };
  }

  /** Ends the session on the server and clears the cookie. Resolves false if that failed. */
  async logout(): Promise<boolean> {
    return (await this.post('/api/auth/logout'))?.ok === true;
  }

  /** Asks the API whether the session cookie is still good, telling "expired" from "unreachable". */
  async checkSession(): Promise<AuthUser | 'expired' | 'unreachable'> {
    try {
      const response = await fetch('/api/auth/me', { credentials: 'same-origin' });
      if (response.status === 401) return 'expired';
      if (!response.ok) return 'unreachable';
      const body = (await response.json()) as { user?: AuthUser };
      return body.user ?? 'expired';
    } catch {
      return 'unreachable';
    }
  }

  /** POSTs with a fresh CSRF token. Null means the API could not be reached. */
  private async post(
    path: string,
    payload: unknown = {}
  ): Promise<{ ok: boolean; status: number; body: AuthBody } | null> {
    try {
      const csrf = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
      if (!csrf.ok) return null;
      const { token } = (await csrf.json()) as { token: string };
      const response = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
        body: JSON.stringify(payload),
      });
      // Logout answers 204 with no body.
      const body = (await response.json().catch(() => ({}))) as AuthBody;
      return { ok: response.ok, status: response.status, body };
    } catch {
      return null;
    }
  }

  private failure(kind: SignupFailure): SignupResult {
    return { ok: false, kind, errors: { form: MESSAGES.generic } };
  }
}
