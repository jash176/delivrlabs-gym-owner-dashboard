import type { MemberStatus } from '@shared/services/types';

/** "Today", "Yesterday", "5 days ago", or "No visits". */
export function visitLabel(daysSince: number | null): string {
  if (daysSince === null) return 'No visits';
  if (daysSince === 0) return 'Today';
  if (daysSince === 1) return 'Yesterday';
  return `${daysSince} days ago`;
}

/** "ends in 3 days", "ends today", "ended 12 days ago". */
export function termLabel(daysLeft: number): string {
  if (daysLeft === 0) return 'ends today';
  if (daysLeft === 1) return 'ends tomorrow';
  if (daysLeft > 1) return `ends in ${daysLeft} days`;
  if (daysLeft === -1) return 'ended yesterday';
  return `ended ${-daysLeft} days ago`;
}

export function hourLabel(h: number | null): string {
  if (h === null) return '—';
  const suffix = h >= 12 ? 'pm' : 'am';
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh} ${suffix}`;
}

export const STATUS_ORDER: Record<MemberStatus, number> = { overdue: 0, expiring: 1, active: 2, lapsed: 3 };

export const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);
