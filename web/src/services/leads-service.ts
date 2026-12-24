/** Inquiries and events. */
import * as remote from '@/data/remote-writes';
import { markSnapshotStale, ready } from '@/data/snapshot';
import { isSupabase } from '@/data/source';
import type { GymId } from '@shared/config/gym-config.types';
import { hashString } from '@shared/lib/hash';
import { daysBetween, followUpsDue, toEventSummary } from '@shared/services/derive';
import { getDb, planOf } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';
import type { EventSummary } from '@shared/services/types';

import { syncSubmissions } from './lead-form-service';
import './referrals-service';
import { getStore, type InquiryMeta } from './store';

export type InquiryStatus = 'new' | 'follow_up' | 'converted' | 'lost';
export type InquirySource = 'Walk-in' | 'Instagram' | 'Referral' | 'Google' | 'WhatsApp';

export type InquiryItem = {
  id: string;
  name: string;
  firstName: string;
  phone: string;
  source: InquirySource;
  interest: string;
  createdOn: string;
  followUpOn: string;
  status: InquiryStatus;
  /** Open and the follow-up date has arrived (same rule as the dashboard). */
  due: boolean;
  /** Days from today to the follow-up (negative = overdue). */
  followUpIn: number;
  /** Came in through the public lead form. */
  fromForm: boolean;
  /** Lead-form channel tag (?src=), e.g. instagram. */
  channel: string | null;
  /** New from the form and not opened yet. */
  unread: boolean;
  /** Extra answers from the lead form. */
  details: Partial<Record<string, string>>;
  duplicateOf: InquiryMeta['duplicateOf'];
  /** Member who referred this lead, if any. */
  referrer: { memberId: string; name: string } | null;
};

export async function getInquiries(gymId: GymId): Promise<{ today: string; rows: InquiryItem[] }> {
  await ready(gymId);
  await latency(350);
  syncSubmissions(gymId);
  const s = getStore(gymId);
  const db = s.db;
  const due = new Set(followUpsDue(db).map((q) => q.id));
  const refs = new Map(s.referrals.filter((r) => r.inquiryId).map((r) => [r.inquiryId!, r]));
  const names = new Map(db.members.map((m) => [m.id, `${m.firstName} ${m.lastName}`]));
  const rows = db.inquiries.map((q) => {
    const meta = s.inquiryMeta.get(q.id);
    return {
      ...q,
      firstName: q.name.split(' ')[0],
      due: due.has(q.id),
      followUpIn: daysBetween(db.today, q.followUpOn),
      fromForm: meta?.via === 'form',
      channel: meta?.channel ?? null,
      unread: meta?.unread ?? false,
      details: meta?.values ?? {},
      duplicateOf: meta?.duplicateOf ?? null,
      referrer: refs.has(q.id) ? { memberId: refs.get(q.id)!.referrerId, name: names.get(refs.get(q.id)!.referrerId) ?? 'Member' } : null,
    };
  });
  return { today: db.today, rows };
}

export async function getInquiry(gymId: GymId, id: string): Promise<{ today: string; item: InquiryItem | null }> {
  await ready(gymId);
  const { today, rows } = await getInquiries(gymId);
  return { today, item: rows.find((r) => r.id === id) ?? null };
}

export type NewInquiryInput = { name: string; phone: string; source: InquirySource; interest: string; followUpOn: string; referrerId?: string | null };

/** Manual add from the admin. TODO: POST /inquiries. */
export async function createInquiry(gymId: GymId, input: NewInquiryInput): Promise<{ id: string }> {
  if (isSupabase()) {
    const id = await remote.createInquiry(gymId, { ...input, referrerId: input.referrerId ?? null });
    markSnapshotStale(gymId);
    return { id };
  }
  await latency(300);
  const s = getStore(gymId);
  const id = `qm${s.db.inquiries.length + 1}`;
  s.db.inquiries.push({ id, name: input.name.trim(), phone: input.phone.trim(), source: input.source, interest: input.interest, createdOn: s.db.today, followUpOn: input.followUpOn, status: 'new' });
  const meta: InquiryMeta = { via: 'manual', channel: null, unread: false, values: {}, refCode: null, duplicateOf: null };
  s.inquiryMeta.set(id, meta);
  s.onInquiryCreated?.(id, input.referrerId ?? null);
  return { id };
}

export async function setInquiryStatus(gymId: GymId, input: { id: string; status: InquiryStatus }): Promise<void> {
  if (isSupabase()) {
    await remote.setInquiryStatus(input.id, input.status);
    markSnapshotStale(gymId);
    return;
  }
  await latency(200);
  const q = getStore(gymId).db.inquiries.find((x) => x.id === input.id);
  if (!q) throw new Error('Inquiry not found');
  q.status = input.status;
}

export async function markInquiryRead(gymId: GymId, id: string): Promise<void> {
  if (isSupabase()) {
    await remote.markInquiryRead(id);
    markSnapshotStale(gymId);
    return;
  }
  const meta = getStore(gymId).inquiryMeta.get(id);
  if (meta) meta.unread = false;
}

export type EventItem = EventSummary & { state: 'today' | 'upcoming' | 'past' };

const toItem = (e: EventSummary): EventItem => ({ ...e, state: e.daysAway === 0 ? 'today' : e.daysAway > 0 ? 'upcoming' : 'past' });

export async function getEvents(gymId: GymId): Promise<{ today: string; rows: EventItem[] }> {
  await ready(gymId);
  await latency(350);
  const db = getDb(gymId);
  return { today: db.today, rows: db.events.map((e) => toItem(toEventSummary(e, db.today))) };
}

export type NewEventInput = {
  title: string;
  kind: EventItem['kind'];
  date: string;
  startHour: number;
  startMinute: number;
  durationMins: number;
  capacity: number;
  host: string;
  location: string;
};

export async function createEvent(gymId: GymId, input: NewEventInput): Promise<{ id: string }> {
  if (!input.title.trim()) throw new Error('Add a title');
  if (isSupabase()) {
    const id = await remote.createEvent(gymId, { ...input, title: input.title.trim() });
    markSnapshotStale(gymId);
    return { id };
  }
  await latency(300);
  const db = getDb(gymId);
  const id = `e${db.events.length + 1}-${Date.now().toString(36)}`;
  db.events.push({ id, ...input, title: input.title.trim(), registered: 0 });
  return { id };
}

export type Attendee = { id: string; name: string; phone: string; planName: string };

export async function getEvent(gymId: GymId, id: string): Promise<{ event: EventItem; attendees: Attendee[] } | null> {
  await ready(gymId);
  await latency(300);
  const db = getDb(gymId);
  const row = db.events.find((e) => e.id === id);
  if (!row) return null;
  if (isSupabase()) {
    // Real bookings; the count shown is the event's registered total (walk-ins included).
    const booked = new Set(getStore(gymId).eventBookings?.get(row.id) ?? []);
    const attendees = db.members
      .filter((m) => booked.has(m.id))
      .map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, phone: m.phone, planName: planOf(m.planId).name }))
      .sort((a, b) => a.name.localeCompare(b.name));
    return { event: toItem(toEventSummary(row, db.today)), attendees };
  }
  // The mock has counts but no RSVP list: pick a stable set of active members per event.
  const attendees = db.members
    .filter((m) => daysBetween(db.today, m.endOn) >= 0)
    .sort((a, b) => hashString(a.id + row.id) - hashString(b.id + row.id))
    .slice(0, row.registered)
    .map((m) => ({ id: m.id, name: `${m.firstName} ${m.lastName}`, phone: m.phone, planName: planOf(m.planId).name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  return { event: toItem(toEventSummary(row, db.today)), attendees };
}

