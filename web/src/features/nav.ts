import { LayoutDashboard, Settings, Users, type LucideIcon } from 'lucide-react';

import type { OwnerFeatureKey } from '@shared/features/feature-keys';

import { NAV_SHOWS } from './dashboard-config';
import { OWNER_FEATURE_COPY } from './feature-copy';

export type NavItem = { to: string; label: string; icon: LucideIcon; feature?: OwnerFeatureKey };

const gated = (to: string, feature: OwnerFeatureKey, label: string): NavItem => ({
  to,
  label,
  feature,
  icon: OWNER_FEATURE_COPY[feature].icon,
});

/** Sidebar order. Hidden features are removed; locked ones stay with a lock. */
const ALL_NAV_ITEMS: NavItem[] = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/members', label: 'Members', icon: Users },
  gated('/fees', 'owner_fees', 'Fees'),
  gated('/attendance', 'owner_attendance', 'Attendance'),
  gated('/renewals', 'owner_renewals', 'Renewals'),
  gated('/reminders', 'owner_reminders', 'Reminders'),
  gated('/inquiries', 'owner_inquiries', 'Inquiries'),
  gated('/referrals', 'owner_referrals', 'Referrals'),
  gated('/offers', 'owner_offers', 'Offers'),
  gated('/events', 'owner_events', 'Events'),
  gated('/birthdays', 'owner_birthdays', 'Birthdays'),
  gated('/store', 'owner_store', 'Store'),
];

export const NAV_ITEMS: NavItem[] = ALL_NAV_ITEMS.filter((n) => n.feature !== 'owner_attendance' || NAV_SHOWS.attendance);

export const SETTINGS_ITEM: NavItem = { to: '/settings', label: 'Settings', icon: Settings };
