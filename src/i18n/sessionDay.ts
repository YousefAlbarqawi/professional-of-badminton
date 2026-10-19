/**
 * A session's date with its weekday in front: "Monday 12/8/2026" or
 * "الاثنين 12/8/2026". Players plan around the day of the week, so every
 * place a session's own date is shown uses this rather than the bare
 * `formatSessionDate`. Dates that are not a session (expiry, joined, booked
 * on) stay bare.
 */
import type { Locale } from '@/lib/money';
import { ammanWeekdayKey, formatSessionDate } from '@/lib/time';

import ar from './ar.json';
import en from './en.json';

// Read from the bundles directly rather than through i18next, so this works
// in pure helpers and before i18n has initialised.
const WEEKDAYS = { ar: ar.common.weekday, en: en.common.weekday } as const;

export function formatSessionDay(d: Date, locale: Locale): string {
  return `${WEEKDAYS[locale][ammanWeekdayKey(d)]} ${formatSessionDate(d, locale)}`;
}
