import { RANKS, rankForPercent, rankStart } from './rank.util';

describe('rank util', () => {
  it('ranks by share of a path at every boundary', () => {
    expect(rankForPercent(0)).toBe('apprentice');
    expect(rankForPercent(19)).toBe('apprentice');
    expect(rankForPercent(20)).toBe('practitioner');
    expect(rankForPercent(39)).toBe('practitioner');
    expect(rankForPercent(40)).toBe('specialist');
    expect(rankForPercent(59)).toBe('specialist');
    expect(rankForPercent(60)).toBe('expert');
    expect(rankForPercent(79)).toBe('expert');
    expect(rankForPercent(80)).toBe('master');
    expect(rankForPercent(100)).toBe('master');
  });

  it('falls back to the lowest rank for nonsense', () => {
    expect(rankForPercent(-5)).toBe('apprentice');
    expect(rankForPercent(NaN)).toBe('apprentice');
  });

  it('writes the rule text from the thresholds', () => {
    expect(RANKS.map((r) => r.rule)).toEqual([
      '80% or more of one path',
      '60 to 79% of one path',
      '40 to 59% of one path',
      '20 to 39% of one path',
      'Under 20% of one path',
    ]);
  });

  it('gives where a rank starts as a share of a path', () => {
    expect(rankStart('expert')).toBe(0.6);
  });
});
