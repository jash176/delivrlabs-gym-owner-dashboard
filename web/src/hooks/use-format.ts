import { useMemo } from 'react';

import { formatCurrency, formatCurrencyCompact, formatDate, formatNumber, formatTime } from '@shared/lib/format';

import { useGym } from '@/app/config-context';

export type Formatters = ReturnType<typeof makeFormatters>;

function makeFormatters(locale: string, currency: string) {
  const info = { locale, currency };
  return {
    /** ₹1,23,456 */
    money: (n: number) => formatCurrency(n, info),
    /** ₹1.97L */
    moneyShort: (n: number) => formatCurrencyCompact(n, info),
    number: (n: number) => formatNumber(n, info),
    date: (d: Date | string, style?: Parameters<typeof formatDate>[2]) => formatDate(d, info, style),
    time: (d: Date) => formatTime(d, info),
  };
}

/** Formatters bound to the current gym's locale and currency. */
export function useFormat(): Formatters {
  const { locale, currency } = useGym();
  return useMemo(() => makeFormatters(locale, currency), [locale, currency]);
}
