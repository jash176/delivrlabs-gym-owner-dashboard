/**
 * Shareable lead capture form. Submissions become inquiries (source "Lead form").
 * TODO: public POST /gyms/:slug/leads with rate limiting; config from GET /gyms/:slug/lead-form.
 */
import * as remote from '@/data/remote-writes';
import { markSnapshotStale, ready } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import type { GymId } from '@shared/config/gym-config.types';
import { demoGym } from '@shared/config/gyms';
import { latency } from '@shared/services/network';

import { addDaysISO } from '@/lib/dates';

import { broadcast, hasWindow, readJSON, writeJSON } from './demo-persist';
import { getStore, type InquiryMeta } from './store';

export type LeadFieldKey = 'email' | 'age' | 'gender' | 'interest' | 'preferredTime' | 'heardFrom' | 'message' | 'referredBy';
export type FieldState = 'off' | 'optional' | 'required';

export type LeadFormConfig = {
  headline: string;
  intro: string;
  thanks: string;
  fields: Record<LeadFieldKey, FieldState>;
};

export const LEAD_FIELDS: { key: LeadFieldKey; label: string }[] = [
  { key: 'email', label: 'Email' },
  { key: 'age', label: 'Age' },
  { key: 'gender', label: 'Gender' },
  { key: 'interest', label: 'What are you interested in?' },
  { key: 'preferredTime', label: 'Preferred time' },
  { key: 'heardFrom', label: 'How did you hear about us?' },
  { key: 'message', label: 'Message' },
  { key: 'referredBy', label: 'Referred by a member? (name or phone)' },
];

export const INTEREST_OPTIONS = ['Weight loss', 'Strength', 'Yoga', 'Personal training', 'General fitness', 'Group classes'];
export const CHANNELS = ['instagram', 'whatsapp', 'google', 'poster'] as const;
export type Channel = (typeof CHANNELS)[number];

const getLoadedGymName = (gymId: GymId) => {
  try {
    return getStore(gymId).gym?.shortName;
  } catch {
    return undefined;
  }
};

export function defaultLeadForm(gymId: GymId, shortName?: string): LeadFormConfig {
  const name = shortName ?? demoGym(gymId)?.shortName ?? getLoadedGymName(gymId);
  return {
    headline: `Start your journey at ${name ?? 'our gym'}`,
    intro: 'Leave your details and our team will call you to book a free trial session.',
    thanks: 'Thanks! We’ll call you within a day to set up your free trial.',
    fields: { email: 'off', age: 'optional', gender: 'off', interest: 'optional', preferredTime: 'optional', heardFrom: 'off', message: 'optional', referredBy: 'optional' },
  };
}

const formKey = (gymId: string) => `lead-form:${gymId}`;
const subsKey = (gymId: string) => `lead-submissions:${gymId}`;
const viewsKey = (gymId: string) => `lead-views:${gymId}`;

export async function getLeadForm(gymId: GymId): Promise<LeadFormConfig> {
  if (isSupabase()) {
    // Public RPC: works for the anonymous lead-form page and for staff alike.
    return (await remote.getLeadForm(gymId)) ?? defaultLeadForm(gymId);
  }
  await latency(150);
  return hasWindow ? readJSON(formKey(gymId), defaultLeadForm(gymId)) : defaultLeadForm(gymId);
}

export async function saveLeadForm(gymId: GymId, config: LeadFormConfig): Promise<LeadFormConfig> {
  if (isSupabase()) {
    await remote.saveLeadForm(gymId, config);
    markSnapshotStale(gymId);
    return config;
  }
  await latency(250);
  if (hasWindow) writeJSON(formKey(gymId), config);
  broadcast({ type: 'lead-form', gymId });
  return config;
}

export type LeadSubmission = {
  id: string;
  submittedOn: string;
  name: string;
  phone: string;
  channel: Channel | null;
  /** A member's referral code from the link (?ref=). */
  refCode: string | null;
  values: Partial<Record<LeadFieldKey, string>>;
};

/** Adds a submission to this tab's data (idempotent: the same id is only added once). */
export function ingestSubmission(gymId: GymId, sub: LeadSubmission) {
  const s = getStore(gymId);
  const id = `lf-${sub.id}`;
  if (s.db.inquiries.some((q) => q.id === id)) return;
  const digits = sub.phone.replace(/\D/g, '').slice(-10);
  const member = s.db.members.find((m) => m.phone.replace(/\D/g, '').endsWith(digits));
  const openInquiry = s.db.inquiries.find((q) => (q.status === 'new' || q.status === 'follow_up') && q.phone.replace(/\D/g, '').endsWith(digits));
  const source = sub.refCode ? 'Referral' : sub.channel === 'instagram' ? 'Instagram' : sub.channel === 'google' ? 'Google' : sub.channel === 'whatsapp' ? 'WhatsApp' : 'Walk-in';
  s.db.inquiries.push({
    id,
    name: sub.name.trim(),
    phone: sub.phone.trim(),
    source,
    interest: sub.values.interest || 'General fitness',
    createdOn: sub.submittedOn,
    followUpOn: addDaysISO(sub.submittedOn, 1) < s.db.today ? s.db.today : addDaysISO(sub.submittedOn, 1),
    status: 'new',
  });
  const meta: InquiryMeta = {
    via: 'form',
    channel: sub.channel,
    unread: true,
    values: sub.values,
    refCode: sub.refCode,
    duplicateOf: member
      ? { kind: 'member', id: member.id, name: `${member.firstName} ${member.lastName}` }
      : openInquiry
        ? { kind: 'inquiry', id: openInquiry.id, name: openInquiry.name }
        : null,
  };
  s.inquiryMeta.set(id, meta);
  s.onLeadIngested?.(id, meta);
}

/** Replays submissions saved by other tabs (demo) into this tab's data. */
export function syncSubmissions(gymId: GymId) {
  if (!hasWindow || isSupabase()) return;
  for (const sub of readJSON<LeadSubmission[]>(subsKey(gymId), [])) ingestSubmission(gymId, sub);
}

/** Public: called by the form page. */
export async function submitLead(gymId: GymId, input: Omit<LeadSubmission, 'id' | 'submittedOn'>): Promise<{ id: string }> {
  if (isSupabase()) {
    // Rate limits, duplicate check and the referrer link happen in the database (submit_lead).
    const id = await remote.submitLead(gymId, { name: input.name, phone: input.phone, channel: input.channel, refCode: input.refCode, values: input.values });
    return { id };
  }
  await latency(400);
  const today = getStore(gymId).db.today;
  const sub: LeadSubmission = { ...input, id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, submittedOn: today };
  if (hasWindow) writeJSON(subsKey(gymId), [...readJSON<LeadSubmission[]>(subsKey(gymId), []), sub]);
  ingestSubmission(gymId, sub);
  broadcast({ type: 'lead', gymId });
  return { id: sub.id };
}

export async function recordLeadView(gymId: GymId, channel?: string | null) {
  if (isSupabase()) {
    await remote.recordLeadView(gymId, channel ?? null);
    return;
  }
  if (!hasWindow) return;
  writeJSON(viewsKey(gymId), readJSON<number>(viewsKey(gymId), 0) + 1);
}

export type LeadStats = { views: number; submissions: number; converted: number; byChannel: Record<string, number> };

export async function getLeadStats(gymId: GymId): Promise<LeadStats> {
  await ready(gymId);
  await latency(150);
  syncSubmissions(gymId);
  const s = getStore(gymId);
  const fromForm = s.db.inquiries.filter((q) => s.inquiryMeta.get(q.id)?.via === 'form');
  const byChannel: Record<string, number> = {};
  for (const q of fromForm) {
    const ch = s.inquiryMeta.get(q.id)?.channel ?? 'direct';
    byChannel[ch] = (byChannel[ch] ?? 0) + 1;
  }
  return {
    views: isSupabase() ? (s.leadViews ?? 0) : hasWindow ? readJSON<number>(viewsKey(gymId), 0) : 0,
    submissions: fromForm.length,
    converted: fromForm.filter((q) => q.status === 'converted').length,
    byChannel,
  };
}
