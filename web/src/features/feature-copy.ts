import {
  BadgePercent,
  BellRing,
  Gift,
  ShoppingBag,
  Cake,
  CalendarClock,
  CalendarDays,
  ChartNoAxesCombined,
  IndianRupee,
  MessageSquareText,
  ScanLine,
  type LucideIcon,
} from 'lucide-react';

import { FEATURE_LABELS, type OwnerFeatureKey } from '@shared/features/feature-keys';

/** Owner-facing copy for each feature: icon, nav label and the upsell pitch. */
export const OWNER_FEATURE_COPY: Record<OwnerFeatureKey, { icon: LucideIcon; label: string; pitch: string }> = {
  owner_fees: { icon: IndianRupee, label: FEATURE_LABELS.owner_fees, pitch: 'Track collections and chase dues in one place.' },
  owner_attendance: { icon: ScanLine, label: FEATURE_LABELS.owner_attendance, pitch: 'See who shows up, and when the floor is busiest.' },
  owner_renewals: { icon: CalendarClock, label: FEATURE_LABELS.owner_renewals, pitch: 'Never miss a membership that is about to end.' },
  owner_birthdays: { icon: Cake, label: FEATURE_LABELS.owner_birthdays, pitch: 'Celebrate members on their day.' },
  owner_revenue_analytics: {
    icon: ChartNoAxesCombined,
    label: FEATURE_LABELS.owner_revenue_analytics,
    pitch: 'MRR, ARR and six-month trends at a glance.',
  },
  owner_reminders: { icon: BellRing, label: FEATURE_LABELS.owner_reminders, pitch: 'Send WhatsApp and SMS nudges for dues and renewals.' },
  owner_inquiries: {
    icon: MessageSquareText,
    label: FEATURE_LABELS.owner_inquiries,
    pitch: 'Turn walk-ins and DMs into members with follow-ups.',
  },
  owner_events: { icon: CalendarDays, label: FEATURE_LABELS.owner_events, pitch: 'Run classes, workshops and challenges with RSVPs.' },
  owner_referrals: { icon: Gift, label: FEATURE_LABELS.owner_referrals, pitch: 'Reward members who bring their friends.' },
  owner_offers: { icon: BadgePercent, label: FEATURE_LABELS.owner_offers, pitch: 'Create offers and send them on WhatsApp.' },
  owner_store: { icon: ShoppingBag, label: FEATURE_LABELS.owner_store, pitch: 'Sell supplements and merch, and track stock.' },
};
