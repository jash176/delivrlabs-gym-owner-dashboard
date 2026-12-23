import type { GymId } from '@shared/config/gym-config.types';

/** The signed-in owner. TODO: comes from auth once it exists. */
const OWNERS: Record<string, { name: string; email: string }> = {
  'iron-peak': { name: 'Rohit Malhotra', email: 'rohit@ironpeak.fit' },
  'zen-flow': { name: 'Ananya Iyer', email: 'ananya@zenflow.studio' },
  pulse: { name: 'Kabir Sethi', email: 'kabir@pulseathletics.in' },
};

export type OwnerProfile = { name: string; firstName: string; email: string };

export function getOwnerProfile(gymId: GymId): OwnerProfile {
  const o = OWNERS[gymId] ?? { name: 'Gym Owner', email: '' };
  return { ...o, firstName: o.name.split(' ')[0] };
}
