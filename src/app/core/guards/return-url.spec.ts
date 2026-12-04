import { describe, expect, it } from 'vitest';

import { safeReturnUrl } from './return-url';

describe('safeReturnUrl', () => {
  it('keeps in-app paths', () => {
    expect(safeReturnUrl('/courses')).toBe('/courses');
    expect(safeReturnUrl('/challenge?id=2')).toBe('/challenge?id=2');
  });

  it.each([null, '', 'https://evil.example', '//evil.example', '/\\evil.example', '/signin', '/signup?x=1'])(
    'falls back to the dashboard for %s',
    (url) => expect(safeReturnUrl(url)).toBe('/dashboard')
  );
});
