/**
 * Web-only additions on top of the shared owner service. Everything is derived
 * through `@shared/services/derive` so totals match the mobile app and every page.
 */
import { ready } from '@/data/snapshot';
import type { GymId } from '@shared/config/gym-config.types';
import { parseISODate, toISODate } from '@shared/lib/format';
import { daysBetween, renewalsWithin, toEventSummary, toMemberSummary } from '@shared/services/derive';
import { getDb } from '@shared/services/mock/db';
import { getOwnerDashboard } from '@shared/services/owner-service';
import type { EventSummary, MemberSummary, OwnerDashboard } from '@shared/services/types';

import { memberBalance, membersOwing } from './balances';
import { syncSubmissions } from './lead-form-service';
import './referrals-service';
import { getStore } from './store';
import { stockOf } from './store-service';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export { getOwnerProfile, type OwnerProfile } from './owner';

export type HeatmapDay = { key: string; label: string; counts: number[] };

export type AdminDashboard = OwnerDashboard & {
  today: string;
  /** Top five renewals in the next 7 days (the shared dashboard keeps three for phones). */
  renewalsTop: MemberSummary[];
  pipeline: { new: number; followUp: number; converted: number; lost: number };
  /** Check-ins per hour for the last 7 days (oldest first). */
  heatmap: { hours: number[]; days: HeatmapDay[] };
  /** Upcoming events after `nextEvent`, soonest first. */
  laterEvents: EventSummary[];
  /** Referrals whose new member has paid, waiting for the owner to reward. */
  referralsToReward: number;
  /** Active store products at or below their low-stock level. */
  lowStock: number;
};

export const HEATMAP_HOURS = Array.from({ length: 16 }, (_, i) => i + 6); // 6:00 → 21:00

export async function getAdminDashboard(gymId: GymId): Promise<AdminDashboard> {
  await ready(gymId);
  // Pull in any lead-form submissions first so follow-up counts include them.
  syncSubmissions(gymId);
  const base = await getOwnerDashboard(gymId);
  const db = getDb(gymId);
  const today = parseISODate(db.today);

  const days: HeatmapDay[] = [];
  for (let back = 6; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth(), today.getDate() - back);
    const key = toISODate(d);
    const counts = HEATMAP_HOURS.map(() => 0);
    for (const a of db.attendance) {
      if (a.date !== key) continue;
      const i = a.hour - HEATMAP_HOURS[0];
      if (i >= 0 && i < counts.length) counts[i]++;
    }
    days.push({ key, label: back === 0 ? 'Today' : DAYS[d.getDay()], counts });
  }

  const count = (s: string) => db.inquiries.filter((q) => q.status === s).length;
  // Dues include balances carried over from earlier terms (web ledger), so recompute them here.
  const owing = membersOwing(db);
  const owed = owing.reduce((s, m) => s + memberBalance(db, m), 0);

  return {
    ...base,
    pendingAmount: owed,
    referralsToReward: getStore(gymId).referrals.filter((r) => r.status === 'ready').length,
    lowStock: getStore(gymId).products.filter((p) => p.active && stockOf(getStore(gymId), p.id) <= p.lowAt).length,
    attention: { ...base.attention, overdue: { count: owing.length, amount: owed } },
    today: db.today,
    renewalsTop: renewalsWithin(db, 7)
      .slice(0, 5)
      .map((m) => ({ ...toMemberSummary(m, db.today), amountDue: memberBalance(db, m) })),
    pipeline: { new: count('new'), followUp: count('follow_up'), converted: count('converted'), lost: count('lost') },
    heatmap: { hours: HEATMAP_HOURS, days },
    laterEvents: db.events
      .filter((e) => daysBetween(db.today, e.date) >= 0 && e.id !== base.nextEvent?.id)
      .sort((a, b) => a.date.localeCompare(b.date))
      .slice(0, 3)
      .map((e) => toEventSummary(e, db.today)),
  };
}

/** Lightweight index for the ⌘K palette: every member who isn't long lapsed first. */
export async function getMemberIndex(gymId: GymId): Promise<MemberSummary[]> {
  await ready(gymId);
  const db = getDb(gymId);
  return db.members
    .map((m) => ({ ...toMemberSummary(m, db.today), amountDue: memberBalance(db, m) }))
    .sort((a, b) => {
      const la = a.status === 'lapsed' ? 1 : 0;
      const lb = b.status === 'lapsed' ? 1 : 0;
      return la - lb || a.name.localeCompare(b.name);
    });
}
