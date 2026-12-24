// GENERATED from web/src/lib/dates.ts by `npm run functions:sync`. Do not edit here.
import { parseISODate, toISODate } from './format.ts';

/** ISO date `days` after `iso` (local calendar days). */
export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  return toISODate(new Date(d.getFullYear(), d.getMonth(), d.getDate() + days));
}

export const todayISO = () => toISODate(new Date());

/** Each plan month is 30 days, matching the rest of the app. */
export const termEnd = (startOn: string, months: number) => addDaysISO(startOn, months * 30);
