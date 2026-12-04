export function initialsOf(name: string): string {
  return name
    .split(' ')
    .filter(Boolean)
    .map((w) => w[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** R1,900 or "Free" */
export function formatRand(amount: number): string {
  return amount ? `R${amount.toLocaleString('en-ZA').replace(/\s/g, ',')}` : 'Free';
}

export function formatNumber(n: number): string {
  return n.toLocaleString('en-US');
}

export function timeAgo(minutes: number): string {
  if (minutes <= 0) return 'Just now';
  if (minutes < 60) return `${minutes} min ago`;
  if (minutes < 1440) return `${Math.round(minutes / 60)}h ago`;
  const days = Math.round(minutes / 1440);
  return days === 1 ? 'Yesterday' : `${days} days ago`;
}

/** Stable avatar colour slot (1–5) for a name. */
export function avatarSlot(name: string): number {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return (h % 5) + 1;
}

export function slugify(value: string): string {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '');
}

/** "5 min ago", "Yesterday" for a timestamp in milliseconds. */
export function timeAgoFrom(timestamp: number, now = Date.now()): string {
  return timeAgo(Math.max(0, Math.floor((now - timestamp) / 60000)));
}
