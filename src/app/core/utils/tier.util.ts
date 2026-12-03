import { Tier } from '../models';

export const TIERS: Tier[] = [
  { level: 1, name: 'Foundation', range: '1–2' },
  { level: 2, name: 'Core', range: '3–4' },
  { level: 3, name: 'Intermediate', range: '5–6' },
  { level: 4, name: 'Advanced', range: '7–8' },
  { level: 5, name: 'Expert', range: '9–10' },
];

/** Course weight (1–10) → tier. Each tier covers two weight points. */
export function tierFor(weight: number): Tier {
  return TIERS[Math.min(4, Math.max(0, Math.floor((weight - 1) / 2)))];
}

/** CSS class that exposes the tier palette (see src/styles/_tiers.scss). */
export function tierClass(weight: number): string {
  return `tier-${tierFor(weight).level}`;
}

export function padWeight(weight: number): string {
  return weight < 10 ? `0${weight}` : String(weight);
}

/** Course points (weight) run from 1 to 10. */
export const MIN_WEIGHT = 1;
export const MAX_WEIGHT = 10;

export function validWeight(weight: number): boolean {
  return Number.isInteger(weight) && weight >= MIN_WEIGHT && weight <= MAX_WEIGHT;
}

export function xpFor(weight: number): number {
  return weight * 100;
}
