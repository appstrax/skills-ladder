/** Local calendar date as YYYY-MM-DD. */
export function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Midnight at the start of the week (Monday) that contains `d`. */
export function startOfWeek(d: Date = new Date()): Date {
  const start = new Date(d);
  start.setHours(0, 0, 0, 0);
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start;
}

/** Midnight at the start of the next week (the Monday after `d`). */
export function endOfWeek(d: Date = new Date()): Date {
  const end = startOfWeek(d);
  end.setDate(end.getDate() + 7);
  return end;
}

/**
 * The Monday (YYYY-MM-DD) of the UTC week that holds `d`. The API counts the weekly challenge by
 * this calendar, so a local week would disagree with it for a few hours around Monday midnight.
 */
export function utcWeekStart(d: Date = new Date()): string {
  const start = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start.toISOString().slice(0, 10);
}
