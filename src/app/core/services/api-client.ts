import { Injectable } from '@angular/core';

export interface ApiReply<T> {
  ok: boolean;
  status: number;
  body: T & { errors?: Record<string, string> };
}

/**
 * Talks to the Skill Ladder API with fetch. The session is an HttpOnly cookie; every change
 * (POST, DELETE) first fetches a CSRF token and sends it back as X-CSRF-Token.
 * Methods resolve null when the API could not be reached.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  async get<T>(path: string): Promise<ApiReply<T> | null> {
    try {
      const response = await fetch(path, { credentials: 'same-origin' });
      const body = (await response.json().catch(() => ({}))) as ApiReply<T>['body'];
      return { ok: response.ok, status: response.status, body };
    } catch {
      return null;
    }
  }

  async send<T = Record<string, never>>(
    method: 'POST' | 'DELETE',
    path: string,
    payload: unknown = {}
  ): Promise<ApiReply<T> | null> {
    try {
      const csrf = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
      if (!csrf.ok) return null;
      const { token } = (await csrf.json()) as { token: string };
      const response = await fetch(path, {
        method,
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json', 'X-CSRF-Token': token },
        body: JSON.stringify(payload),
      });
      // 204 answers have no body.
      const body = (await response.json().catch(() => ({}))) as ApiReply<T>['body'];
      return { ok: response.ok, status: response.status, body };
    } catch {
      return null;
    }
  }
}
