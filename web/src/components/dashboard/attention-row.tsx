import { CalendarClock, Cake, ChevronRight, CircleCheck, Gift, IndianRupee, MessageSquareText, PackageX, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';

import type { OwnerFeatureKey } from '@shared/features/feature-keys';

import { useFeatureAccess } from '@/features/use-feature';
import type { AdminDashboard } from '@/hooks/use-data';
import { useFormat } from '@/hooks/use-format';

import styles from './dashboard.module.css';

type Tile = {
  key: string;
  feature: OwnerFeatureKey;
  count: number;
  title: string;
  detail: string;
  icon: LucideIcon;
  tone: 'danger' | 'warning' | 'info' | 'brand';
  to: string;
};

/** "Needs attention today": enabled tiles with a non-zero count, or one all-clear bar. */
export function AttentionRow({ d }: { d: AdminDashboard }) {
  const fmt = useFormat();
  const access = useFeatureAccess();
  const a = d.attention;
  const names = a.birthdaysToday.names;

  const tiles: Tile[] = [
    {
      key: 'dues',
      feature: 'owner_fees',
      count: a.overdue.count,
      title: 'Overdue dues',
      detail: `${fmt.money(a.overdue.amount)} to collect`,
      icon: IndianRupee,
      tone: 'danger',
      to: '/fees?filter=dues',
    },
    {
      key: 'renewals',
      feature: 'owner_renewals',
      count: a.renewalsThisWeek.count,
      title: 'Renewals in 7 days',
      detail: 'Memberships ending soon',
      icon: CalendarClock,
      tone: 'warning',
      to: '/renewals',
    },
    {
      key: 'followups',
      feature: 'owner_inquiries',
      count: a.followUpsDue.count,
      title: 'Follow-ups due',
      detail: 'Inquiries waiting on you',
      icon: MessageSquareText,
      tone: 'info',
      to: '/inquiries?filter=due',
    },
    {
      key: 'referrals',
      feature: 'owner_referrals',
      count: d.referralsToReward,
      title: d.referralsToReward === 1 ? 'Referral to reward' : 'Referrals to reward',
      detail: 'Their friend has paid',
      icon: Gift,
      tone: 'brand',
      to: '/referrals',
    },
    {
      key: 'stock',
      feature: 'owner_store',
      count: d.lowStock,
      title: d.lowStock === 1 ? 'Product low on stock' : 'Products low on stock',
      detail: 'Restock before they run out',
      icon: PackageX,
      tone: 'warning',
      to: '/store/products?filter=low',
    },
    {
      key: 'birthdays',
      feature: 'owner_birthdays',
      count: a.birthdaysToday.count,
      title: a.birthdaysToday.count === 1 ? 'Birthday today' : 'Birthdays today',
      detail: names.length > 2 ? `${names.slice(0, 2).join(', ')} +${names.length - 2}` : names.join(' & '),
      icon: Cake,
      tone: 'brand',
      to: '/birthdays',
    },
  ];
  const shown = tiles.filter((t) => t.count > 0 && access(t.feature).enabled);

  if (shown.length === 0) {
    return (
      <div className={styles.allClear} role="status">
        <CircleCheck size={18} aria-hidden />
        All clear — nothing needs you today.
      </div>
    );
  }

  return (
    <section className={styles.section} aria-labelledby="attention-title">
      <h2 className="eyebrow" id="attention-title">
        Needs attention today
      </h2>
      <ul className={styles.attention}>
        {shown.map((t) => (
          <li key={t.key}>
            <Link to={t.to} className={`${styles.tile} ${styles[t.tone]}`} aria-label={`${t.count} ${t.title}: ${t.detail}`}>
              <span className={styles.tileIcon} aria-hidden>
                <t.icon size={18} />
              </span>
              <span className={styles.tileText}>
                <span className={styles.tileCount}>{fmt.number(t.count)}</span>
                <span className={styles.tileTitle}>{t.title}</span>
                <span className={styles.tileDetail}>{t.detail}</span>
              </span>
              <ChevronRight size={16} className={styles.tileArrow} aria-hidden />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
