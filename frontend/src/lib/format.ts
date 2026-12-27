// Money, percentages and dates, the way the spec writes them.
import {
  differenceInCalendarDays,
  differenceInMinutes,
  format as formatDate,
  isSameYear,
  parseISO,
} from 'date-fns';

const wholeDollars = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

/** $48,500 */
export function money(amount: number): string {
  const rounded = Math.round(amount);
  return (rounded < 0 ? '-$' : '$') + wholeDollars.format(Math.abs(rounded));
}

/** $48k, $1.2m, $900: for chart axes and tight spaces. */
export function moneyShort(amount: number): string {
  const abs = Math.abs(amount);
  const sign = amount < 0 ? '-' : '';
  if (abs >= 1_000_000) return `${sign}$${trim(abs / 1_000_000, 2)}m`;
  if (abs >= 1_000) return `${sign}$${trim(abs / 1_000, abs >= 10_000 ? 0 : 1)}k`;
  return `${sign}$${Math.round(abs)}`;
}

/** 1.50 → "1.5", 20 → "20": drops trailing zeros after the decimal point only. */
function trim(value: number, places: number): string {
  return String(Number(value.toFixed(places)));
}

/** 0.6667 → 67% */
export function percentOfOne(rate: number): string {
  return `${Math.round(rate * 100)}%`;
}

/**
 * What the API sends, as a Date. A point in time ("2026-12-26T15:04:05Z", with its Z or offset) is
 * that exact instant, and every function below shows it in the browser's time zone. A calendar date
 * ("2026-03-12") is that day in the browser's zone, never midnight UTC, so it can't slip a day.
 * (`new Date(text)` gets the second one wrong, which is why this goes through parseISO.)
 */
export function toDate(value: string | Date): Date {
  return typeof value === 'string' ? parseISO(value) : value;
}

/** 12 Mar 2026: tables and details. */
export function longDate(value: string | Date): string {
  return formatDate(toDate(value), 'd MMM yyyy');
}

/** 12 Mar, with the year only when it isn't this year: activity lists and cards. */
export function shortDate(value: string | Date, now: Date = new Date()): string {
  const day = toDate(value);
  return formatDate(day, isSameYear(day, now) ? 'd MMM' : 'd MMM yyyy');
}

/** 12 March: delete messages. */
export function dayAndMonth(value: string | Date): string {
  return formatDate(toDate(value), 'd MMMM');
}

/** "Just now", "2 hours ago", "Yesterday", "3 days ago", then "12 Mar". Future times use the date. */
export function relativeTime(value: string | Date, now: Date = new Date()): string {
  const moment = toDate(value);
  const minutes = differenceInMinutes(now, moment);
  if (minutes < 0) return `${shortDate(moment, now)}, ${formatDate(moment, 'HH:mm')}`;
  if (minutes < 1) return 'Just now';
  if (minutes < 60) return minutes === 1 ? '1 minute ago' : `${minutes} minutes ago`;
  const days = differenceInCalendarDays(now, moment);
  if (days === 0) {
    const hours = Math.floor(minutes / 60);
    return hours === 1 ? '1 hour ago' : `${hours} hours ago`;
  }
  if (days === 1) return 'Yesterday';
  if (days < 7) return `${days} days ago`;
  return shortDate(moment, now);
}

/** "2026-12-23" for date inputs and the API. */
export function isoDate(day: Date): string {
  return formatDate(day, 'yyyy-MM-dd');
}

/** "2026-12-23T10:30" for datetime-local inputs. */
export function isoDateTimeLocal(moment: Date): string {
  return formatDate(moment, "yyyy-MM-dd'T'HH:mm");
}

/** "1 deal", "3 deals" */
export function plural(count: number, one: string, many = `${one}s`): string {
  return `${count} ${count === 1 ? one : many}`;
}
