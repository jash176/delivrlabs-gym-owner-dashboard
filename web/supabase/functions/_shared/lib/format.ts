// GENERATED from web/src/shared/lib/format.ts by `npm run functions:sync`. Do not edit here.
/** Mirrors mobile `src/lib/format.ts` — keep behaviour identical. */
/** Locale-aware formatting bound to the gym's currency and locale. */

export type LocaleInfo = { locale: string; currency: string };

const cache = new Map<string, Intl.NumberFormat>();
function nf(locale: string, opts: Intl.NumberFormatOptions): Intl.NumberFormat {
  const key = locale + JSON.stringify(opts);
  let f = cache.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, opts);
    cache.set(key, f);
  }
  return f;
}

/** ₹1,23,456 in en-IN. */
export function formatCurrency(amount: number, { locale, currency }: LocaleInfo): string {
  return nf(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).format(Math.round(amount));
}

export function formatNumber(n: number, { locale }: Pick<LocaleInfo, 'locale'>): string {
  return nf(locale, { maximumFractionDigits: 0 }).format(n);
}

/**
 * Short money for tight spaces. Indian locales use lakh / crore (₹4.1L, ₹1.2Cr);
 * everything else uses K / M.
 */
export function formatCurrencyCompact(amount: number, info: LocaleInfo): string {
  const symbol = currencySymbol(info);
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  // 3 significant figures: ₹1.97L, ₹23.6L, ₹412K.
  const one = (v: number) => (v >= 100 ? Math.round(v).toString() : String(Number(v.toPrecision(3))));
  if (info.locale.endsWith('-IN')) {
    if (abs >= 1e7) return `${sign}${symbol}${one(abs / 1e7)}Cr`;
    if (abs >= 1e5) return `${sign}${symbol}${one(abs / 1e5)}L`;
    if (abs >= 1e3) return `${sign}${symbol}${one(abs / 1e3)}K`;
    return formatCurrency(amount, info);
  }
  if (abs >= 1e6) return `${sign}${symbol}${one(abs / 1e6)}M`;
  if (abs >= 1e3) return `${sign}${symbol}${one(abs / 1e3)}K`;
  return formatCurrency(amount, info);
}

export function currencySymbol({ locale, currency }: LocaleInfo): string {
  const parts = nf(locale, { style: 'currency', currency, maximumFractionDigits: 0 }).formatToParts(0);
  return parts.find((p) => p.type === 'currency')?.value ?? currency;
}

export function formatDate(
  date: Date | string,
  { locale }: Pick<LocaleInfo, 'locale'>,
  style: 'short' | 'medium' | 'weekday' | 'month' = 'medium',
): string {
  const d = typeof date === 'string' ? parseISODate(date) : date;
  const opts: Intl.DateTimeFormatOptions =
    style === 'short'
      ? { day: 'numeric', month: 'short' }
      : style === 'weekday'
        ? { weekday: 'long', day: 'numeric', month: 'long' }
        : style === 'month'
          ? { month: 'short' }
          : { day: 'numeric', month: 'short', year: 'numeric' };
  return new Intl.DateTimeFormat(locale, opts).format(d);
}

export function formatTime(date: Date, { locale }: Pick<LocaleInfo, 'locale'>): string {
  return new Intl.DateTimeFormat(locale, { hour: 'numeric', minute: '2-digit' }).format(date);
}

/** "today", "tomorrow", "in 5 days", "3 days ago". */
export function relativeDays(days: number): string {
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days === -1) return 'yesterday';
  return days > 0 ? `in ${days} days` : `${-days} days ago`;
}

export function plural(n: number, one: string, many = `${one}s`): string {
  return `${n} ${n === 1 ? one : many}`;
}

/** Parse YYYY-MM-DD as a local date (avoids UTC shifts). */
export function parseISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, (m ?? 1) - 1, d ?? 1);
}

export function toISODate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function greeting(now = new Date()): string {
  const h = now.getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}
