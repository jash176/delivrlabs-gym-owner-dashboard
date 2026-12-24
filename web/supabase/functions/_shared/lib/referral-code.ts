// GENERATED from web/src/lib/referral-code.ts by `npm run functions:sync`. Do not edit here.
import { hashString } from './hash.ts';

const initials = (first: string, last: string) => `${first[0] ?? ''}${last[0] ?? ''}`.toUpperCase();

/** Short, stable code per member for their personal link, e.g. "AK4F". Stored on the member in the database. */
export function referralCodeFor(gymId: string, m: { id: string; firstName: string; lastName: string }) {
  return `${initials(m.firstName, m.lastName)}${(hashString(`${gymId}:${m.id}`) % 1296).toString(36).toUpperCase().padStart(2, '0')}`;
}
