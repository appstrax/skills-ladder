import { Injectable } from '@angular/core';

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

type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/**
 * JSON calls to the Skill Ladder API with the session cookie. Changes carry a fresh CSRF token,
 * as the API requires. Failures throw an ApiError with the server's message.
 */
@Injectable({ providedIn: 'root' })
export class ApiClient {
  get<T>(url: string): Promise<T> {
    return this.call<T>('GET', url);
  }

  send<T>(method: Exclude<Method, 'GET'>, url: string, body: unknown = {}): Promise<T> {
    return this.call<T>(method, url, body);
  }

  private async call<T>(method: Method, url: string, body?: unknown): Promise<T> {
    let response: Response;
    try {
      const headers: Record<string, string> = {};
      if (method !== 'GET') {
        const csrf = await fetch('/api/auth/csrf', { credentials: 'same-origin' });
        if (!csrf.ok) throw new ApiError(UNREACHABLE, 0);
        headers['X-CSRF-Token'] = ((await csrf.json()) as { token: string }).token;
        headers['Content-Type'] = 'application/json';
      }
      response = await fetch(url, {
        method,
        credentials: 'same-origin',
        headers,
        body: method === 'GET' ? undefined : JSON.stringify(body),
      });
    } catch (error) {
      throw error instanceof ApiError ? error : new ApiError(UNREACHABLE, 0);
    }
    const data = (await response.json().catch(() => ({}))) as T & {
      errors?: Record<string, string>;
    };
    if (response.ok) return data;
    const message =
      data.errors?.['form'] ?? FALLBACK[response.status] ?? 'Something went wrong. Try again.';
    throw new ApiError(message, response.status);
  }
}
