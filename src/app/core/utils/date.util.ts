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
