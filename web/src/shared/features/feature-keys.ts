/**
 * Mirrors mobile `src/features/feature-keys.ts` — keep behaviour identical.
 * Web added `owner_referrals`, `owner_offers`, `owner_store` (Pro): add the same keys to the mobile copy and the backend.
 */
import type { Plan } from '@shared/config/gym-config.types';

/**
 * Every backend-controlled feature flag. Edit this file (and PLAN_DEFAULTS below)
 * to add or move a feature between plans — nothing else needs to change.
 */
export const CLIENT_FEATURES = [
  'client_streak',
  'client_membership',
  'client_performance',
  'client_events',
  'client_referral',
] as const;

export const OWNER_FEATURES = [
  'owner_fees',
  'owner_attendance',
  'owner_renewals',
  'owner_birthdays',
  'owner_revenue_analytics',
  'owner_reminders',
  'owner_inquiries',
  'owner_events',
  'owner_referrals',
  'owner_offers',
  'owner_store',
] as const;

export type ClientFeatureKey = (typeof CLIENT_FEATURES)[number];
export type OwnerFeatureKey = (typeof OWNER_FEATURES)[number];
export type FeatureKey = ClientFeatureKey | OwnerFeatureKey;

export const ALL_FEATURES: readonly FeatureKey[] = [...OWNER_FEATURES, ...CLIENT_FEATURES];

export const FEATURE_LABELS: Record<FeatureKey, string> = {
  client_streak: 'Attendance streak',
  client_membership: 'Membership details',
  client_performance: 'Progress tracking',
  client_events: 'Events',
  client_referral: 'Refer a friend',
  owner_fees: 'Fees & collections',
  owner_attendance: 'Attendance',
  owner_renewals: 'Renewals',
  owner_birthdays: 'Birthdays',
  owner_revenue_analytics: 'Revenue analytics',
  owner_reminders: 'Payment reminders',
  owner_inquiries: 'Inquiries & follow-ups',
  owner_events: 'Events',
  owner_referrals: 'Referral program',
  owner_offers: 'Offers',
  owner_store: 'Store & inventory',
};

export const PLAN_DEFAULTS: Record<Plan, Record<FeatureKey, boolean>> = {
  STARTER: {
    client_streak: true,
    client_membership: true,
    client_performance: false,
    client_events: false,
    client_referral: false,
    owner_fees: true,
    owner_attendance: true,
    owner_renewals: true,
    owner_birthdays: true,
    owner_revenue_analytics: false,
    owner_reminders: false,
    owner_inquiries: false,
    owner_events: false,
    owner_referrals: false,
    owner_offers: false,
    owner_store: false,
  },
  PRO: {
    client_streak: true,
    client_membership: true,
    client_performance: true,
    client_events: true,
    client_referral: true,
    owner_fees: true,
    owner_attendance: true,
    owner_renewals: true,
    owner_birthdays: true,
    owner_revenue_analytics: true,
    owner_reminders: true,
    owner_inquiries: true,
    owner_events: true,
    owner_referrals: true,
    owner_offers: true,
    owner_store: true,
  },
};
