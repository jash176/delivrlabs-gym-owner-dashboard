/** The gym's staff (owner and front desk), and the owner inviting front-desk staff. */
import type { GymId } from '@shared/config/gym-config.types';
import { latency } from '@shared/services/network';

import { gymUuid } from '@/data/supabase-source';
import { isSupabase } from '@/data/source';
import { must, supabase } from '@/data/supabase-client';

import { getOwnerProfile } from './owner';

export type StaffMember = { userId: string; name: string; email: string; role: 'owner' | 'front_desk' };

export async function listStaff(gymId: GymId): Promise<StaffMember[]> {
  if (!isSupabase()) {
    await latency(150);
    const o = getOwnerProfile(gymId);
    return [{ userId: 'demo', name: o.name, email: o.email, role: 'owner' }];
  }
  const db = supabase();
  const staff = must(await db.from('gym_staff').select('user_id, role, created_at').eq('gym_id', await gymUuid(gymId)).order('created_at')) ?? [];
  const ids = staff.map((s) => s.user_id);
  const profiles = ids.length ? (must(await db.from('profiles').select('user_id, full_name, email').in('user_id', ids)) ?? []) : [];
  const byId = new Map(profiles.map((p) => [p.user_id, p]));
  return staff.map((s) => ({ userId: s.user_id, role: s.role as StaffMember['role'], name: byId.get(s.user_id)?.full_name || '', email: byId.get(s.user_id)?.email || '' }));
}

/** Emails a front-desk user a link to set their password (an Edge Function holds the key that sends invites). */
export async function inviteFrontDesk(gymId: GymId, input: { name: string; email: string }): Promise<void> {
  if (!isSupabase()) throw new Error('Adding staff needs the live database (VITE_DATA_SOURCE=supabase).');
  const { error } = await supabase().functions.invoke('platform-invite-staff', {
    body: { gymId: await gymUuid(gymId), name: input.name.trim(), email: input.email.trim(), role: 'front_desk', redirectTo: `${window.location.origin}/set-password` },
  });
  if (error) {
    const body = (await (error as { context?: Response }).context?.json().catch(() => null)) as { error?: string } | null;
    throw new Error(body?.error ?? error.message);
  }
}
