import { describe, expect, it } from 'vitest';

import { CHARACTERS } from './characters.data';
import { furtherReadingUrl, PERSONALITY_PROFILES } from './personality-profiles.data';

describe('personality profiles', () => {
  it('has a full write-up for every character’s type', () => {
    for (const c of CHARACTERS) {
      const p = PERSONALITY_PROFILES[c.code];
      expect(p, c.code).toBeTruthy();
      expect(p.about.length).toBeGreaterThan(40);
      expect(p.atWork.length).toBeGreaterThanOrEqual(2);
      expect(p.watchFor.length).toBeGreaterThanOrEqual(2);
    }
    expect(Object.keys(PERSONALITY_PROFILES)).toHaveLength(CHARACTERS.length);
  });

  it('links to a plain page, with no tracking', () => {
    expect(furtherReadingUrl('ENFJ')).toBe('https://www.16personalities.com/enfj-personality');
  });
});
