import { ready } from '@/data/snapshot';
import type { GymId } from '@shared/config/gym-config.types';
import { parseISODate } from '@shared/lib/format';
import { daysBetween, isActive } from '@shared/services/derive';
import { getDb } from '@shared/services/mock/db';
import { latency } from '@shared/services/network';
import type { SeriesPoint } from '@shared/services/types';

import type { HeatmapDay } from './admin-service';
import { countByDate, shiftISO, toListItem, typicalByNow, visitsByMember, type MemberListItem } from './member-stats';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const ATTENDANCE_HOURS = Array.from({ length: 16 }, (_, i) => i + 6);

const dayLabel = (iso: string) => {
  const d = parseISODate(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};

export type AttendanceOverview = {
  today: string;
  todayCount: number;
  typicalByNow: number;
  thisWeek: number;
  lastWeek: number;
  avgPerDay: number;
  /** Active members seen in the last 7 days. */
  engaged: number;
  activeCount: number;
  daily: SeriesPoint[];
  /** Average check-ins per weekday × hour over the last 4 full weeks (Mon first). */
  pattern: { hours: number[]; days: HeatmapDay[] };
  members: MemberListItem[];
};

export async function getAttendanceOverview(gymId: GymId): Promise<AttendanceOverview> {
  await ready(gymId);
  await latency(400);
  const db = getDb(gymId);
  const counts = countByDate(db);
  const sumRange = (from: number, to: number) => {
    let s = 0;
    for (let i = from; i <= to; i++) s += counts.get(shiftISO(db.today, -i)) ?? 0;
    return s;
  };

  const daily: SeriesPoint[] = [];
  for (let back = 29; back >= 0; back--) {
    const key = shiftISO(db.today, -back);
    daily.push({ key, label: back === 0 ? 'Today' : dayLabel(key), value: counts.get(key) ?? 0 });
  }

  // Weekday × hour pattern over the 28 days before today.
  const grid = Array.from({ length: 7 }, () => ATTENDANCE_HOURS.map(() => 0));
  const from = shiftISO(db.today, -28);
  for (const a of db.attendance) {
    if (a.date < from || a.date >= db.today) continue;
    const dow = (parseISODate(a.date).getDay() + 6) % 7;
    const h = a.hour - ATTENDANCE_HOURS[0];
    if (h >= 0 && h < ATTENDANCE_HOURS.length) grid[dow][h]++;
  }
  const order = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const pattern = {
    hours: ATTENDANCE_HOURS,
    days: grid.map((row, i) => ({ key: order[i], label: order[i], counts: row.map((c) => Math.round(c / 4)) })),
  };

  const active = db.members.filter((m) => isActive(m, db.today));
  const members = active.map((m) => toListItem(db, m));

  return {
    today: db.today,
    todayCount: counts.get(db.today) ?? 0,
    typicalByNow: typicalByNow(db),
    thisWeek: sumRange(0, 6),
    lastWeek: sumRange(7, 13),
    avgPerDay: Math.round(sumRange(1, 30) / 30),
    engaged: members.filter((m) => m.daysSinceVisit !== null && m.daysSinceVisit <= 6).length,
    activeCount: active.length,
    daily,
    pattern,
    members,
  };
}

export type MemberAttendance = {
  member: MemberListItem;
  today: string;
  /** 13 weeks × 7 days, Monday first, oldest week first. null = outside the window or in the future. */
  calendar: { weekLabel: string; days: ({ date: string; count: number } | null)[] }[];
  weekly: SeriesPoint[];
  byHour: SeriesPoint[];
  visits90: number;
  /** Consecutive weeks (ending this week) with at least one visit. */
  streakWeeks: number;
  longestGapDays: number;
};

export async function getMemberAttendance(gymId: GymId, memberId: string): Promise<MemberAttendance | null> {
  await ready(gymId);
  await latency(300);
  const db = getDb(gymId);
  const m = db.members.find((x) => x.id === memberId);
  if (!m) return null;
  const visits = visitsByMember(db).get(memberId) ?? [];
  const perDay = new Map<string, number>();
  for (const v of visits) perDay.set(v.date, (perDay.get(v.date) ?? 0) + 1);

  const today = parseISODate(db.today);
  const dow = (today.getDay() + 6) % 7;
  const firstMonday = shiftISO(db.today, -dow - 7 * 12);
  const windowStart = shiftISO(db.today, -89);

  const calendar: MemberAttendance['calendar'] = [];
  const weekly: SeriesPoint[] = [];
  for (let w = 0; w < 13; w++) {
    const monday = shiftISO(firstMonday, w * 7);
    const days = Array.from({ length: 7 }, (_, d) => {
      const date = shiftISO(monday, d);
      if (date > db.today || date < windowStart) return null;
      return { date, count: perDay.get(date) ?? 0 };
    });
    calendar.push({ weekLabel: dayLabel(monday), days });
    weekly.push({ key: monday, label: w === 12 ? 'This wk' : dayLabel(monday), value: days.reduce((s, d) => s + (d?.count ?? 0), 0) });
  }

  let streakWeeks = 0;
  for (let w = weekly.length - 1; w >= 0 && weekly[w].value > 0; w--) streakWeeks++;
  // This week may simply not have started yet: don't break the streak for it.
  if (weekly[weekly.length - 1].value === 0) {
    streakWeeks = 0;
    for (let w = weekly.length - 2; w >= 0 && weekly[w].value > 0; w--) streakWeeks++;
  }

  let longestGapDays = 0;
  for (let i = 1; i < visits.length; i++) longestGapDays = Math.max(longestGapDays, daysBetween(visits[i - 1].date, visits[i].date));

  const byHour: SeriesPoint[] = ATTENDANCE_HOURS.map((h) => ({
    key: String(h),
    label: h === 12 ? '12p' : h > 12 ? `${h - 12}p` : `${h}a`,
    value: visits.filter((v) => v.hour === h).length,
  }));

  return {
    member: toListItem(db, m),
    today: db.today,
    calendar,
    weekly,
    byHour,
    visits90: visits.filter((v) => v.date >= windowStart).length,
    streakWeeks,
    longestGapDays,
  };
}
