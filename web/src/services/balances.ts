/**
 * What a member owes, including balances carried over from earlier terms.
 * Wraps the shared `amountDue` (kept identical to mobile) and adds the web ledger,
 * so every list, total and the dashboard use one rule.
 */
import { amountDue } from '@shared/services/derive';
import type { MemberRow, MockDb } from '@shared/services/mock/db';

import { getStore } from './store';

export function carriedBalance(db: MockDb, memberId: string): number {
  return getStore(db.gymId).carried.get(memberId) ?? 0;
}

export function memberBalance(db: MockDb, m: MemberRow): number {
  return amountDue(m, db.today) + carriedBalance(db, m.id);
}

/** Members who owe anything (term dues or carried balance). */
export function membersOwing(db: MockDb): MemberRow[] {
  return db.members.filter((m) => memberBalance(db, m) > 0);
}
