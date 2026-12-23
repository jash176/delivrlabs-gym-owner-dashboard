/** Mirrors mobile `src/services/types.ts` — keep behaviour identical. */
/** Public, derived shapes returned by services. Screens only ever see these. */

export type MemberStatus = 'active' | 'expiring' | 'overdue' | 'lapsed';

export type MemberSummary = {
  id: string;
  name: string;
  firstName: string;
  phone: string;
  planName: string;
  endOn: string;
  daysLeft: number;
  status: MemberStatus;
  amountDue: number;
};

export type EventSummary = {
  id: string;
  title: string;
  kind: 'class' | 'workshop' | 'challenge' | 'social';
  date: string;
  startHour: number;
  startMinute: number;
  durationMins: number;
  daysAway: number;
  registered: number;
  capacity: number;
  spotsLeft: number;
  host: string;
  location: string;
};

export type SeriesPoint = { label: string; value: number; /** e.g. ISO date or month key */ key: string };

export type OwnerDashboard = {
  activeMembers: number;
  joinedThisMonth: number;
  collectedThisMonth: number;
  /** Collected in the previous month up to the same day-of-month, for a fair comparison. */
  collectedLastMonthToDate: number;
  collectionTrend: SeriesPoint[];
  pendingAmount: number;
  todaysCheckIns: number;
  /** Mean check-ins on this weekday over the last 8 weeks. */
  typicalCheckIns: number;
  weekCheckIns: SeriesPoint[];
  mrr: number;
  arr: number;
  attention: {
    overdue: { count: number; amount: number };
    renewalsThisWeek: { count: number };
    followUpsDue: { count: number };
    birthdaysToday: { count: number; names: string[] };
  };
  upcomingRenewals: MemberSummary[];
  inquiries: { open: number; followUpsDue: number; convertedThisMonth: number };
  nextEvent: EventSummary | null;
  birthdaysThisWeek: { id: string; name: string; daysAway: number; turning: number }[];
};

export type ClientDashboard = {
  me: { id: string; firstName: string; name: string; memberSince: string };
  streak: {
    /** Consecutive weeks hitting the weekly goal. */
    weeks: number;
    bestWeeks: number;
    weeklyGoal: number;
    thisWeekVisits: number;
    days: { label: string; visited: boolean; isToday: boolean; isFuture: boolean }[];
    visitsThisMonth: number;
  };
  nextEvent: EventSummary | null;
  performance: { weeklyVisits: SeriesPoint[]; changePct: number | null; avgPerWeek: number };
  membership: {
    planName: string;
    startOn: string;
    endOn: string;
    daysLeft: number;
    totalDays: number;
    status: MemberStatus;
    price: number;
    amountDue: number;
  };
};
