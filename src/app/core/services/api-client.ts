import { Injectable } from '@angular/core';

export interface ApiReply<T> {
  ok: boolean;
  status: number;
  body: T & { errors?: Record<string, string> };
}

/** The API refused a request or couldn't be reached; `message` is fit to show. */
export class ApiError extends Error {
  constructor(
    message: string,
    /** HTTP status; 0 when the API couldn't be reached. */
    readonly status: number
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

const UNREACHABLE = 'The server can’t be reached. Check your connection and try again.';
const FALLBACK: Record<number, string> = {
  401: 'Your session has ended. Sign in again.',
  403: 'You can’t do that.',
  404: 'Not found.',
  413: 'That is too large to send.',
};

type ChangeMethod = 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * Talks to the Skill Ladder API with fetch. The session is an HttpOnly cookie; every change
 * (POST, PATCH, DELETE) first fetches a CSRF token and sends it back as X-CSRF-Token.
 *
 * `get` and `send` resolve null when the API could not be reached. `getJson` and `sendJson`
 * return the body instead, and throw an ApiError (with the server's message) on any failure.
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
    method: ChangeMethod,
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

  async getJson<T>(path: string): Promise<T> {
    return this.unwrap(await this.get<T>(path));
  }

  async sendJson<T>(method: ChangeMethod, path: string, payload: unknown = {}): Promise<T> {
    return this.unwrap(await this.send<T>(method, path, payload));
  }

  private unwrap<T>(reply: ApiReply<T> | null): T {
    if (!reply) throw new ApiError(UNREACHABLE, 0);
    if (reply.ok) return reply.body;
    const message =
      reply.body.errors?.['form'] ?? FALLBACK[reply.status] ?? 'Something went wrong. Try again.';
    throw new ApiError(message, reply.status);
  }
}
