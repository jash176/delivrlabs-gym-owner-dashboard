import { ready } from '@/data/snapshot';
import type { GymId } from '@shared/config/gym-config.types';
import { collectedInMonth } from '@shared/lib/finance';
import { parseISODate, toISODate } from '@shared/lib/format';
import { getDb, planOf } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';
import type { SeriesPoint } from '@shared/services/types';

import { memberBalance, membersOwing } from './balances';
import { toListItem, type MemberListItem } from './member-stats';
import type { PaymentItem } from './members-service';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export type DueItem = MemberListItem & { kind: 'overdue' | 'partial' };

export type FeesOverview = {
  today: string;
  collectedThisMonth: number;
  collectedLastMonthToDate: number;
  paymentsThisMonth: number;
  pendingAmount: number;
  duesCount: number;
  overdueCount: number;
  methodSplit: { method: 'UPI' | 'Cash' | 'Card'; amount: number; count: number }[];
  trend: SeriesPoint[];
  dues: DueItem[];
  payments: PaymentItem[];
};

/** Collections and dues in one fetch: the page shows both tabs' counts up front. */
export async function getFeesOverview(gymId: GymId): Promise<FeesOverview> {
  await ready(gymId);
  await latency(400);
  const db = getDb(gymId);
  const today = parseISODate(db.today);
  const monthPrefix = db.today.slice(0, 7);

  const trend: SeriesPoint[] = [];
  for (let back = 11; back >= 0; back--) {
    const d = new Date(today.getFullYear(), today.getMonth() - back, 1);
    trend.push({
      key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`,
      label: MONTHS[d.getMonth()],
      value: collectedInMonth(db.payments, d.getFullYear(), d.getMonth()),
    });
  }

  const prev = new Date(today.getFullYear(), today.getMonth() - 1, 1);
  const prevCutoff = toISODate(new Date(prev.getFullYear(), prev.getMonth(), today.getDate()));
  const prevPrefix = toISODate(prev).slice(0, 7);
  const collectedLastMonthToDate = db.payments
    .filter((p) => p.paidOn.startsWith(prevPrefix) && p.paidOn <= prevCutoff)
    .reduce((s, p) => s + p.amount, 0);

  const thisMonth = db.payments.filter((p) => p.paidOn.startsWith(monthPrefix));
  const methodSplit = (['UPI', 'Cash', 'Card'] as const).map((method) => {
    const ps = thisMonth.filter((p) => p.method === method);
    return { method, amount: ps.reduce((s, p) => s + p.amount, 0), count: ps.length };
  });

  const owing = membersOwing(db);
  const dues: DueItem[] = owing.map((m) => {
    const item = toListItem(db, m);
    return { ...item, kind: item.status === 'overdue' ? 'overdue' : 'partial' };
  });

  const names = new Map(db.members.map((m) => [m.id, `${m.firstName} ${m.lastName}`]));
  const payments: PaymentItem[] = db.payments.map((p) => ({
    id: p.id,
    memberId: p.memberId,
    memberName: names.get(p.memberId) ?? 'Unknown',
    amount: p.amount,
    paidOn: p.paidOn,
    planName: planOf(p.planId).name,
    method: p.method,
  }));

  return {
    today: db.today,
    collectedThisMonth: collectedInMonth(db.payments, today.getFullYear(), today.getMonth()),
    collectedLastMonthToDate,
    paymentsThisMonth: thisMonth.length,
    pendingAmount: owing.reduce((s, m) => s + memberBalance(db, m), 0),
    duesCount: owing.length,
    overdueCount: dues.filter((d) => d.kind === 'overdue').length,
    methodSplit,
    trend,
    dues,
    payments,
  };
}
