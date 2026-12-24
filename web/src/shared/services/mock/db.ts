/** Mirrors mobile `src/services/mock/db.ts` — keep behaviour identical. */
/**
 * Seeded, in-memory mock database. Every service derives its numbers from here,
 * so totals stay consistent across screens. Only `services/*` may import this.
 */
import { parseISODate, toISODate } from '@shared/lib/format';

import { FIRST_NAMES_F, FIRST_NAMES_M, LAST_NAMES } from './names';
import { createRng, hashString } from './rng';

/** The four plans every demo gym sells. Real gyms load their own from `membership_plans`. */
export type DemoPlanId = 'monthly' | 'quarterly' | 'half_yearly' | 'annual';
/** A plan id: a demo id above, or a database id. */
export type MembershipPlanId = string;
export type MembershipPlan = { id: MembershipPlanId; name: string; months: number; price: number };

export const MEMBERSHIP_PLANS: Record<DemoPlanId, { name: string; months: number; price: number }> = {
  monthly: { name: 'Monthly', months: 1, price: 1500 },
  quarterly: { name: 'Quarterly', months: 3, price: 4000 },
  half_yearly: { name: 'Half-yearly', months: 6, price: 7500 },
  annual: { name: 'Annual', months: 12, price: 15000 },
};

/**
 * Plans loaded from the backend, by id. Ids are globally unique (uuids), so one registry serves
 * every gym. Looked up through `planOf`, which falls back to the demo plans.
 */
const planRegistry = new Map<string, MembershipPlan>();

export function registerPlans(plans: MembershipPlan[]) {
  for (const p of plans) planRegistry.set(p.id, p);
}

export function planOf(id: MembershipPlanId): MembershipPlan {
  const p = planRegistry.get(id);
  if (p) return p;
  const demo = MEMBERSHIP_PLANS[id as DemoPlanId];
  return demo ? { id, ...demo } : { id, name: 'Membership', months: 1, price: 0 };
}

export type MemberRow = {
  id: string;
  /** Display code (M042) when the backend assigns one; demo members show their id. */
  code?: string;
  /** Stored referral code (backend); the demo derives it from the id. */
  referralCode?: string;
  firstName: string;
  lastName: string;
  gender: 'M' | 'F';
  phone: string;
  joinedOn: string;
  birthday: string;
  planId: MembershipPlanId;
  /** Current (or most recent) term. */
  startOn: string;
  endOn: string;
  price: number;
  paidAmount: number;
  /** Typical visits per week; drives attendance generation. */
  weeklyFrequency: number;
};

export type PaymentRow = {
  id: string;
  memberId: string;
  amount: number;
  paidOn: string;
  planId: MembershipPlanId;
  method: 'UPI' | 'Cash' | 'Card';
};

export type AttendanceRow = { memberId: string; date: string; hour: number; source?: 'desk' | 'import' };

export type InquiryRow = {
  id: string;
  name: string;
  phone: string;
  source: 'Walk-in' | 'Instagram' | 'Referral' | 'Google' | 'WhatsApp';
  interest: string;
  createdOn: string;
  followUpOn: string;
  status: 'new' | 'follow_up' | 'converted' | 'lost';
};

export type EventRow = {
  id: string;
  title: string;
  kind: 'class' | 'workshop' | 'challenge' | 'social';
  date: string;
  startHour: number;
  startMinute: number;
  durationMins: number;
  capacity: number;
  registered: number;
  host: string;
  location: string;
};

export type ReminderRow = {
  id: string;
  memberId: string;
  kind: 'due' | 'renewal' | 'birthday';
  sentOn: string;
  channel: 'WhatsApp' | 'SMS';
};

export type MockDb = {
  gymId: string;
  today: string;
  members: MemberRow[];
  payments: PaymentRow[];
  attendance: AttendanceRow[];
  inquiries: InquiryRow[];
  events: EventRow[];
  reminders: ReminderRow[];
  /** The member the CLIENT role is signed in as. */
  meId: string;
  /** The gym's plans when loaded from the backend (demo gyms use MEMBERSHIP_PLANS). */
  plans?: MembershipPlan[];
};

const DAY = 86_400_000;
export function startOfToday(): Date {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  return d;
}
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const iso = toISODate;

const EVENT_TITLES: Record<string, readonly [string, EventRow['kind']][]> = {
  'iron-peak': [
    ['Deadlift PR Day', 'challenge'],
    ['Strongman Saturday', 'challenge'],
    ['Nutrition for Strength', 'workshop'],
    ['Olympic Lifting Clinic', 'class'],
    ['Members Night', 'social'],
    ['Mobility for Lifters', 'class'],
  ],
  'zen-flow': [
    ['Sunrise Flow in Cubbon Park', 'class'],
    ['Breathwork & Sound Bath', 'workshop'],
    ['Full Moon Yin', 'class'],
    ['Inversions Workshop', 'workshop'],
    ['Community Potluck', 'social'],
    ['30-Day Flow Challenge', 'challenge'],
  ],
  pulse: [
    ['HIIT Throwdown', 'challenge'],
    ['Community 5K Run', 'social'],
    ['Sprint Mechanics Lab', 'workshop'],
    ['Spin & Beats', 'class'],
    ['Hyrox Simulation', 'challenge'],
    ['Recovery Sunday', 'class'],
  ],
};

const HOSTS = ['Coach Vikram', 'Coach Meera', 'Coach Arjun', 'Coach Tara', 'Coach Rohan'] as const;
const INTERESTS = ['Weight loss', 'Strength', 'Yoga', 'Personal training', 'General fitness', 'Group classes'] as const;
const SOURCES: InquiryRow['source'][] = ['Walk-in', 'Instagram', 'Referral', 'Google', 'WhatsApp'];

function weightedPlan(r: number): DemoPlanId {
  if (r < 0.4) return 'monthly';
  if (r < 0.7) return 'quarterly';
  if (r < 0.85) return 'half_yearly';
  return 'annual';
}

function buildDb(gymId: string, todayDate: Date): MockDb {
  const rng = createRng(hashString(gymId));
  const today = iso(todayDate);
  const members: MemberRow[] = [];
  const payments: PaymentRow[] = [];
  let paymentSeq = 0;
  const methods: PaymentRow['method'][] = ['UPI', 'UPI', 'UPI', 'Cash', 'Card'];

  const MEMBER_COUNT = 180;
  for (let i = 0; i < MEMBER_COUNT; i++) {
    const gender = rng.chance(0.5) ? 'M' : 'F';
    const firstName = rng.pick(gender === 'M' ? FIRST_NAMES_M : FIRST_NAMES_F);
    const lastName = rng.pick(LAST_NAMES);
    const planId = weightedPlan(rng.next());
    const plan = MEMBERSHIP_PLANS[planId];
    const termDays = plan.months * 30;

    const bucket = rng.next();
    let endOffset: number;
    if (bucket < 0.78) endOffset = rng.int(0, termDays - 1); // active
    else if (bucket < 0.88) endOffset = -rng.int(1, 30); // recently expired → dues
    else endOffset = -rng.int(31, 200); // lapsed
    const end = addDays(todayDate, endOffset);
    const start = addDays(end, -termDays);
    const joined = addDays(start, -rng.int(0, 540));

    const fullyPaid = rng.chance(0.9);
    const paidAmount = fullyPaid ? plan.price : Math.round(plan.price * 0.5);

    const dobYear = todayDate.getFullYear() - rng.int(18, 52);
    const birthday = iso(new Date(dobYear, rng.int(0, 11), rng.int(1, 28)));

    const id = `m${String(i + 1).padStart(3, '0')}`;
    members.push({
      id,
      firstName,
      lastName,
      gender,
      phone: `+91 9${rng.int(100000000, 999999999)}`,
      joinedOn: iso(joined),
      birthday,
      planId,
      startOn: iso(start),
      endOn: iso(end),
      price: plan.price,
      paidAmount,
      weeklyFrequency: rng.int(1, 6),
    });

    // Payment history: current term, then earlier terms back to joinedOn (≤ 13 months).
    let termStart = start;
    let first = true;
    const horizon = addDays(todayDate, -395);
    while (termStart >= joined && termStart >= horizon) {
      if (termStart <= todayDate) {
        payments.push({
          id: `p${++paymentSeq}`,
          memberId: id,
          amount: first ? paidAmount : plan.price,
          paidOn: iso(addDays(termStart, rng.int(0, 2) * -1)),
          planId,
          method: rng.pick(methods),
        });
      }
      first = false;
      termStart = addDays(termStart, -termDays);
    }
  }

  // A few birthdays today and this week so the strip has something to celebrate.
  const bdayTargets = [0, 0, 2, 4, 6];
  bdayTargets.forEach((offset, k) => {
    const m = members[(k * 37 + 11) % members.length];
    const d = addDays(todayDate, offset);
    const year = Number(m.birthday.slice(0, 4));
    m.birthday = iso(new Date(year, d.getMonth(), d.getDate()));
  });

  // The signed-in client: a regular with a healthy amount of time left.
  const me =
    members.find((m) => {
      const left = (parseISODate(m.endOn).getTime() - todayDate.getTime()) / DAY;
      return m.weeklyFrequency >= 4 && left >= 9 && left <= 40 && m.paidAmount === m.price;
    }) ?? members[0];

  // Attendance: last 90 days (incl. today up to the current hour).
  const attendance: AttendanceRow[] = [];
  const nowHour = new Date().getHours();
  const hours = [6, 6, 7, 7, 7, 8, 8, 9, 10, 12, 17, 18, 18, 19, 19, 20, 21];
  for (const m of members) {
    const from = parseISODate(m.startOn).getTime() - 365 * DAY;
    const to = parseISODate(m.endOn).getTime();
    const p = m.weeklyFrequency / 6;
    for (let back = 89; back >= 0; back--) {
      const d = addDays(todayDate, -back);
      const t = d.getTime();
      if (t < from || t > to || t < parseISODate(m.joinedOn).getTime()) continue;
      const sunday = d.getDay() === 0;
      if (!rng.chance(sunday ? p * 0.25 : p)) continue;
      const hour = rng.pick(hours);
      if (back === 0 && hour > nowHour) continue;
      attendance.push({ memberId: m.id, date: iso(d), hour });
    }
  }

  const inquiries: InquiryRow[] = [];
  for (let i = 0; i < 26; i++) {
    const gender = rng.chance(0.5) ? 'M' : 'F';
    const created = addDays(todayDate, -rng.int(0, 30));
    const r = rng.next();
    const status: InquiryRow['status'] = r < 0.3 ? 'new' : r < 0.7 ? 'follow_up' : r < 0.9 ? 'converted' : 'lost';
    inquiries.push({
      id: `q${i + 1}`,
      name: `${rng.pick(gender === 'M' ? FIRST_NAMES_M : FIRST_NAMES_F)} ${rng.pick(LAST_NAMES)}`,
      phone: `+91 9${rng.int(100000000, 999999999)}`,
      source: rng.pick(SOURCES),
      interest: rng.pick(INTERESTS),
      createdOn: iso(created),
      followUpOn: iso(addDays(todayDate, rng.int(-3, 5))),
      status,
    });
  }

  const titles = EVENT_TITLES[gymId] ?? EVENT_TITLES['pulse'];
  const offsets = [-12, -4, 0, 3, 9, 16];
  const events: EventRow[] = titles.map(([title, kind], i) => {
    const capacity = kind === 'social' ? 60 : kind === 'workshop' ? 20 : 30;
    return {
      id: `e${i + 1}`,
      title,
      kind,
      date: iso(addDays(todayDate, offsets[i])),
      startHour: kind === 'class' && gymId === 'zen-flow' ? 6 : rng.pick([7, 18, 19]),
      startMinute: rng.pick([0, 30]),
      durationMins: rng.pick([45, 60, 90]),
      capacity,
      registered: Math.min(capacity, rng.int(Math.round(capacity * 0.4), capacity)),
      host: rng.pick(HOSTS),
      location: kind === 'social' ? 'Lounge' : 'Main floor',
    };
  });

  const reminders: ReminderRow[] = [];
  for (let i = 0; i < 14; i++) {
    const m = rng.pick(members);
    reminders.push({
      id: `r${i + 1}`,
      memberId: m.id,
      kind: rng.pick(['due', 'renewal', 'renewal', 'birthday'] as const),
      sentOn: iso(addDays(todayDate, -rng.int(0, 14))),
      channel: rng.chance(0.8) ? 'WhatsApp' : 'SMS',
    });
  }

  return { gymId, today, members, payments, attendance, inquiries, events, reminders, meId: me.id };
}

const dbs = new Map<string, MockDb>();

/** Lets the app serve a database-backed snapshot through the same `getDb` every service uses. */
let provider: ((gymId: string) => MockDb | undefined) | null = null;
export function setDbProvider(fn: ((gymId: string) => MockDb | undefined) | null) {
  provider = fn;
}

export function getDb(gymId: string): MockDb {
  if (provider) {
    const loaded = provider(gymId);
    if (loaded) return loaded;
    throw new Error(`Data for "${gymId}" is not loaded yet`);
  }
  const todayDate = startOfToday();
  const key = `${gymId}:${iso(todayDate)}`;
  let db = dbs.get(key);
  if (!db) {
    db = buildDb(gymId, todayDate);
    dbs.set(key, db);
  }
  return db;
}
