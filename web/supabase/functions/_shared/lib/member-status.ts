// GENERATED from web/src/lib/member-status.ts by `npm run functions:sync`. Do not edit here.
/**
 * The member-status rules from `@shared/services/derive` without its mock-DB imports, so the
 * Edge Functions can use them (a test keeps the two identical).
 */
import { parseISODate } from './format.ts';

export type MemberStatusValue = 'active' | 'expiring' | 'overdue' | 'lapsed';

export function daysBetweenISO(fromISO: string, toISO: string): number {
  return Math.round((parseISODate(toISO).getTime() - parseISODate(fromISO).getTime()) / 86_400_000);
}

export function memberStatusOn(endOn: string, today: string): MemberStatusValue {
  const left = daysBetweenISO(today, endOn);
  if (left < 0) return left >= -30 ? 'overdue' : 'lapsed';
  if (left <= 7) return 'expiring';
  return 'active';
}
