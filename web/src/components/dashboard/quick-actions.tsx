import { BellRing, CalendarPlus, IndianRupee, UserCheck, UserPlus, Users, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router';

import type { OwnerFeatureKey } from '@shared/features/feature-keys';

import { AdaptiveGrid, type GridItem } from '@/components/layout/adaptive-grid';
import { DASHBOARD_SHOWS } from '@/features/dashboard-config';
import { useFeatureAccess } from '@/features/use-feature';

import styles from './dashboard.module.css';

type Action = { key: string; feature?: OwnerFeatureKey; label: string; hint: string; icon: LucideIcon; to: string };

const ACTIONS: Action[] = [
  { key: 'member', label: 'Add member', hint: 'Sign up and take payment', icon: Users, to: '/members/new' },
  { key: 'checkin', feature: 'owner_attendance', label: 'Check in', hint: 'Log a member at the desk', icon: UserCheck, to: '/attendance?action=checkin' },
  { key: 'pay', feature: 'owner_fees', label: 'Take payment', hint: 'Renew or clear dues · receipt', icon: IndianRupee, to: '/fees?action=pay' },
  { key: 'inquiry', feature: 'owner_inquiries', label: 'Add inquiry', hint: 'Walk-in or DM lead', icon: UserPlus, to: '/inquiries/new' },
  { key: 'remind', feature: 'owner_reminders', label: 'Send reminder', hint: 'WhatsApp or SMS', icon: BellRing, to: '/reminders' },
  { key: 'event', feature: 'owner_events', label: 'New event', hint: 'Class, workshop or challenge', icon: CalendarPlus, to: '/events/new' },
];

/** Shortcuts, filtered by flag before layout so a gated action never leaves a gap. */
export function QuickActions() {
  const access = useFeatureAccess();
  const items: GridItem[] = ACTIONS.filter((a) => (a.key !== 'checkin' || DASHBOARD_SHOWS.attendance) && access(a.feature).enabled).map((a) => ({
    key: a.key,
    feature: a.feature,
    span: 'half',
    render: () => (
      <Link to={a.to} className={styles.action}>
        <span className={styles.actionIcon} aria-hidden>
          <a.icon size={18} />
        </span>
        <span className={styles.actionText}>
          <span className="label">{a.label}</span>
          <span className="labelSm muted" style={{ fontWeight: 500 }}>
            {a.hint}
          </span>
        </span>
      </Link>
    ),
  }));
  if (items.length === 0) return null;

  return (
    <section className={styles.section} aria-labelledby="qa-title">
      <h2 className="eyebrow" id="qa-title">
        Quick actions
      </h2>
      <AdaptiveGrid items={items} columns={{ phone: 2, base: items.length > 4 ? 3 : 2, wide: items.length > 4 ? 3 : Math.max(items.length, 1) }} gap={12} />
    </section>
  );
}
