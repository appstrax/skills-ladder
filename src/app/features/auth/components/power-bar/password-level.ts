export type Level = 0 | 1 | 2 | 3 | 4;

/** Password "power" from 0 (empty) to 4. Display and game perks only; the real rules live in `validatePassword`. */
export function passwordLevel(p: string): Level {
  if (p.length === 0) return 0;
  const classes = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((re) => re.test(p)).length;
  const points = [p.length >= 8, p.length >= 12, p.length >= 16 || classes >= 3, p.length >= 20];
  return Math.max(1, points.filter(Boolean).length) as Level;
}
