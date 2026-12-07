export type RankId = 'master' | 'expert' | 'specialist' | 'practitioner' | 'apprentice';

export interface Rank {
  id: RankId;
  name: string;
  /** Share of one path, in percent, from which this rank is earned. */
  min: number;
  rule: string;
}

const BANDS: { id: RankId; name: string; min: number }[] = [
  { id: 'master', name: 'Master', min: 80 },
  { id: 'expert', name: 'Expert', min: 60 },
  { id: 'specialist', name: 'Specialist', min: 40 },
  { id: 'practitioner', name: 'Practitioner', min: 20 },
  { id: 'apprentice', name: 'Apprentice', min: 0 },
];

/** Best rank first. The rule text is written from the thresholds so the two cannot disagree. */
export const RANKS: Rank[] = BANDS.map((b, i) => {
  const above = BANDS[i - 1];
  const rule = !above
    ? `${b.min}% or more of one path`
    : b.min === 0
      ? `Under ${above.min}% of one path`
      : `${b.min} to ${above.min - 1}% of one path`;
  return { ...b, rule };
});

/** The rank earned by finishing this share (0-100) of one path. */
export function rankForPercent(percent: number): RankId {
  return (RANKS.find((r) => percent >= r.min) ?? RANKS[RANKS.length - 1]).id;
}

/** Where a rank starts, as a share of a path from 0 to 1. */
export function rankStart(id: RankId): number {
  return RANKS.find((r) => r.id === id)!.min / 100;
}
