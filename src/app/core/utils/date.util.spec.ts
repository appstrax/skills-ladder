import { endOfWeek, startOfWeek, toIsoDate } from './date.util';

describe('date util', () => {
  it('formats a local date as YYYY-MM-DD with padding', () => {
    expect(toIsoDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });

  it('starts the week on Monday', () => {
    // Wednesday 2026-12-02 and Sunday 2026-12-06 both belong to the week of Monday 2026-11-30.
    expect(toIsoDate(startOfWeek(new Date(2026, 11, 2, 15, 30)))).toBe('2026-11-30');
    expect(toIsoDate(startOfWeek(new Date(2026, 11, 6, 23, 59)))).toBe('2026-11-30');
  });

  it('keeps Monday midnight in its own week', () => {
    expect(toIsoDate(startOfWeek(new Date(2026, 11, 7, 0, 0)))).toBe('2026-12-07');
    expect(startOfWeek(new Date(2026, 11, 7, 9, 0)).getHours()).toBe(0);
  });

  it('crosses month and year boundaries', () => {
    // Friday 2027-01-01 belongs to the week of Monday 2026-12-28.
    expect(toIsoDate(startOfWeek(new Date(2027, 0, 1)))).toBe('2026-12-28');
  });

  it('ends the week at the next Monday', () => {
    expect(toIsoDate(endOfWeek(new Date(2026, 11, 2)))).toBe('2026-12-07');
    expect(toIsoDate(endOfWeek(new Date(2026, 11, 6, 23, 59)))).toBe('2026-12-07');
  });
});
