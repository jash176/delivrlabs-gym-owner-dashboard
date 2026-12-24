/**
 * Platform admin data: every gym, their staff, and the create/edit/suspend/invite actions.
 * Reads are RPCs that check `is_platform_admin()`; creating a gym and inviting people go through
 * Edge Functions, because only the server holds the service key that sends invites.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import type { ColorMode, DisplayFont, GymContact, Plan } from '@shared/config/gym-config.types';
import type { FeatureOverrides } from '@shared/features/resolve-features';

import { gymUrl } from '@/app/resolve-gym';
import type { Json } from '@/data/database.types';
import { must, supabase } from '@/data/supabase-client';
import { defaultLeadForm } from '@/services/lead-form-service';

export type GymListRow = {
  id: string;
  slug: string;
  name: string;
  shortName: string;
  monogram: string;
  primaryColor: string;
  plan: Plan;
  status: 'active' | 'suspended';
  subscriptionStartedOn: string | null;
  subscriptionEndsOn: string | null;
  createdAt: string;
  memberCount: number;
  activeMembers: number;
  ownerName: string | null;
  ownerEmail: string | null;
  staffCount: number;
};

export type PlanDraft = { id?: string; name: string; months: number; price: number };

/** Everything the gym form edits. */
export type GymDraft = {
  name: string;
  shortName: string;
  slug: string;
  monogram: string;
  primaryColor: string;
  accentColor: string;
  mode: ColorMode;
  displayFont: DisplayFont;
  radius: number;
  tagline: string;
  contact: GymContact;
  locale: string;
  timezone: string;
  plan: Plan;
  featureOverrides: FeatureOverrides;
  plans: PlanDraft[];
  receiptPrefix: string;
  gstEnabled: boolean;
  subscriptionStartedOn: string;
  subscriptionEndsOn: string;
};

export type StaffRow = { userId: string; role: 'owner' | 'front_desk'; fullName: string; email: string; invitedAt: string; lastSignInAt: string | null; confirmed: boolean };

export type GymDetail = { id: string; status: 'active' | 'suspended'; draft: GymDraft; staff: StaffRow[] };

const KEY = ['platform'] as const;

async function invoke<T>(name: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase().functions.invoke(name, { body });
  if (error) {
    let message = error.message;
    try {
      const parsed = (await (error as { context?: Response }).context?.json()) as { error?: string } | undefined;
      if (parsed?.error) message = parsed.error;
    } catch {
      /* keep the generic message */
    }
    throw new Error(message);
  }
  return data as T;
}

export async function listGyms(): Promise<GymListRow[]> {
  const rows = must(await supabase().rpc('platform_gym_list'));
  return (rows ?? []).map((r) => ({
    id: r.id,
    slug: r.slug,
    name: r.name,
    shortName: r.short_name,
    monogram: r.monogram,
    primaryColor: r.primary_color,
    plan: r.plan as Plan,
    status: r.status as GymListRow['status'],
    subscriptionStartedOn: r.subscription_started_on,
    subscriptionEndsOn: r.subscription_ends_on,
    createdAt: r.created_at,
    memberCount: Number(r.member_count),
    activeMembers: Number(r.active_members),
    ownerName: r.owner_name,
    ownerEmail: r.owner_email,
    staffCount: Number(r.staff_count),
  }));
}

export async function getGym(id: string): Promise<GymDetail | null> {
  const db = supabase();
  const [gym, plans, staff] = await Promise.all([
    db.from('gyms').select('*').eq('id', id).maybeSingle(),
    db.from('membership_plans').select('*').eq('gym_id', id).eq('active', true).order('sort'),
    db.rpc('platform_gym_staff', { p_gym_id: id }),
  ]);
  const g = must(gym);
  if (!g) return null;
  return {
    id: g.id,
    status: g.status as GymDetail['status'],
    draft: {
      name: g.name,
      shortName: g.short_name,
      slug: g.slug,
      monogram: g.monogram,
      primaryColor: g.primary_color,
      accentColor: g.accent_color,
      mode: g.mode as ColorMode,
      displayFont: g.display_font as DisplayFont,
      radius: g.radius,
      tagline: g.tagline,
      contact: { phone: '', whatsapp: '', email: '', address: '', instagram: '', ...(g.contact as Partial<GymContact>) },
      locale: g.locale,
      timezone: g.timezone,
      plan: g.plan as Plan,
      featureOverrides: (g.feature_overrides ?? {}) as FeatureOverrides,
      plans: (must(plans) ?? []).map((p) => ({ id: p.id, name: p.name, months: p.months, price: p.price })),
      receiptPrefix: g.receipt_prefix,
      gstEnabled: g.gst_enabled,
      subscriptionStartedOn: g.subscription_started_on ?? '',
      subscriptionEndsOn: g.subscription_ends_on ?? '',
    },
    staff: (must(staff) ?? []).map((s) => ({
      userId: s.user_id,
      role: s.role as StaffRow['role'],
      fullName: s.full_name,
      email: s.email,
      invitedAt: s.invited_at,
      lastSignInAt: s.last_sign_in_at,
      confirmed: s.confirmed,
    })),
  };
}

export async function slugAvailable(slug: string): Promise<boolean> {
  return !!must(await supabase().rpc('slug_available', { p_slug: slug }));
}

const toPayload = (d: GymDraft) => ({
  name: d.name.trim(),
  shortName: d.shortName.trim(),
  slug: d.slug,
  monogram: d.monogram.trim().toUpperCase(),
  primaryColor: d.primaryColor.toUpperCase(),
  accentColor: d.accentColor.toUpperCase(),
  mode: d.mode,
  displayFont: d.displayFont,
  radius: d.radius,
  tagline: d.tagline.trim(),
  contact: d.contact,
  locale: d.locale,
  timezone: d.timezone,
  plan: d.plan,
  featureOverrides: d.featureOverrides,
  plans: d.plans.map((p, i) => ({ id: p.id, code: p.id ? undefined : `plan${i + 1}`, name: p.name.trim(), months: p.months, price: p.price })),
  receiptPrefix: d.receiptPrefix.trim().toUpperCase(),
  gstEnabled: d.gstEnabled,
  subscriptionStartedOn: d.subscriptionStartedOn || null,
  subscriptionEndsOn: d.subscriptionEndsOn || null,
});

export async function createGym(draft: GymDraft, owner: { name: string; email: string }) {
  const gym = { ...toPayload(draft), leadForm: defaultLeadForm(draft.slug, draft.shortName.trim() || draft.name.trim()) };
  return invoke<{ gymId: string; invite: 'invite' | 'reset' | 'failed'; inviteError?: string }>('platform-create-gym', {
    gym,
    owner: { name: owner.name.trim(), email: owner.email.trim() },
    redirectTo: gymUrl(draft.slug, '/set-password'),
  });
}

export async function updateGym(id: string, draft: GymDraft) {
  must(await supabase().rpc('platform_update_gym', { p_gym_id: id, p: toPayload(draft) as unknown as Json }));
}

export async function setGymStatus(id: string, status: 'active' | 'suspended') {
  must(await supabase().rpc('platform_set_gym_status', { p_gym_id: id, p_status: status }));
}

export async function extendSubscription(id: string, months = 12) {
  return must(await supabase().rpc('platform_extend_subscription', { p_gym_id: id, p_months: months }));
}

export async function inviteStaff(input: { gymId: string; slug: string; email: string; name: string; role: 'owner' | 'front_desk' }) {
  return invoke<{ userId: string; invite: 'invite' | 'reset' }>('platform-invite-staff', {
    gymId: input.gymId,
    email: input.email.trim(),
    name: input.name.trim(),
    role: input.role,
    redirectTo: gymUrl(input.slug, '/set-password'),
  });
}

// ── Hooks ──────────────────────────────────────────────────────────────────
export const useGymList = () => useQuery({ queryKey: [...KEY, 'gyms'], queryFn: listGyms });
export const useGymDetail = (id: string) => useQuery({ queryKey: [...KEY, 'gym', id], queryFn: () => getGym(id), enabled: !!id });

/** Any platform write refreshes the whole platform cache. */
export function usePlatformWrite<I, O>(fn: (input: I) => Promise<O>) {
  const client = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: () => client.invalidateQueries({ queryKey: KEY }) });
}
