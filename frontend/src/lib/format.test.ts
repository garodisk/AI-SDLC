import {
  dayAndMonth,
  isoDate,
  isoDateTimeLocal,
  longDate,
  money,
  moneyShort,
  percentOfOne,
  plural,
  relativeTime,
  shortDate,
  toDate,
} from './format';
import { useTimeZone, ZONES, type Zone } from '../test/timeZone';

const now = new Date(2026, 11, 23, 10, 0);

describe('money', () => {
  it('always has its currency, in whole dollars', () => {
    expect(money(48500)).toBe('$48,500');
    expect(money(0)).toBe('$0');
    expect(money(1234567.6)).toBe('$1,234,568');
    expect(money(-12400)).toBe('-$12,400');
  });

  it('has a short form for axes', () => {
    expect(moneyShort(0)).toBe('$0');
    expect(moneyShort(900)).toBe('$900');
    expect(moneyShort(1500)).toBe('$1.5k');
    expect(moneyShort(20000)).toBe('$20k');
    expect(moneyShort(40250)).toBe('$40k');
    expect(moneyShort(100000)).toBe('$100k');
    expect(moneyShort(1250000)).toBe('$1.25m');
    expect(moneyShort(2000000)).toBe('$2m');
  });

  it('keeps the minus sign in the short form', () => {
    expect(moneyShort(-900)).toBe('-$900');
    expect(moneyShort(-1500)).toBe('-$1.5k');
    expect(moneyShort(-1250000)).toBe('-$1.25m');
  });
});

describe('percentages and counts', () => {
  it('rounds a rate to a whole percent', () => {
    expect(percentOfOne(2 / 3)).toBe('67%');
    expect(percentOfOne(1)).toBe('100%');
  });

  it('pluralises', () => {
    expect(plural(1, 'deal')).toBe('1 deal');
    expect(plural(3, 'deal')).toBe('3 deals');
    expect(plural(2, 'activity', 'activities')).toBe('2 activities');
    expect(plural(0, 'deal')).toBe('0 deals');
  });
});

describe('dates', () => {
  it('writes table dates in the spec format', () => {
    expect(longDate('2026-03-12')).toBe('12 Mar 2026');
  });

  it('leaves the year off short dates this year', () => {
    expect(shortDate('2026-03-12', now)).toBe('12 Mar');
    expect(shortDate('2027-01-05', now)).toBe('5 Jan 2027');
  });

  it('writes day and month in full for delete messages', () => {
    expect(dayAndMonth('2026-03-12T15:00:00')).toBe('12 March');
  });

  it('gives relative times', () => {
    expect(relativeTime('2026-12-23T09:59:40', now)).toBe('Just now');
    expect(relativeTime('2026-12-23T09:59:00', now)).toBe('1 minute ago');
    expect(relativeTime('2026-12-23T09:45:00', now)).toBe('15 minutes ago');
    expect(relativeTime('2026-12-23T09:00:00', now)).toBe('1 hour ago');
    expect(relativeTime('2026-12-23T08:00:00', now)).toBe('2 hours ago');
    expect(relativeTime('2026-12-22T18:00:00', now)).toBe('Yesterday');
    expect(relativeTime('2026-12-20T09:00:00', now)).toBe('3 days ago');
    expect(relativeTime('2026-12-12T09:00:00', now)).toBe('12 Dec');
    expect(relativeTime('2026-12-28T14:30:00', now)).toBe('28 Dec, 14:30');
  });
});

describe('dates for forms and the API', () => {
  it('writes a day for date inputs and the API', () => {
    expect(isoDate(new Date(2026, 11, 3))).toBe('2026-12-03');
  });

  it('writes a moment for datetime-local inputs, to the minute', () => {
    expect(isoDateTimeLocal(new Date(2026, 11, 23, 9, 5, 40))).toBe('2026-12-23T09:05');
  });

  it('reads a calendar date as a day in local time, and passes a Date through', () => {
    const moment = new Date(2026, 2, 12, 15, 30);
    expect(toDate('2026-03-12')).toEqual(new Date(2026, 2, 12));
    expect(toDate(moment)).toBe(moment);
  });

  it('accepts a Date wherever it accepts text', () => {
    const moment = new Date(2026, 2, 12, 15, 30);
    expect(longDate(moment)).toBe('12 Mar 2026');
    expect(dayAndMonth(moment)).toBe('12 March');
    expect(shortDate(moment, now)).toBe('12 Mar');
  });
});

// The API sends a point in time in UTC ("...Z"), and a person reads it in their own zone.
// 23:30 UTC on 26 December is already the 27th in Tokyo and Auckland.
const LATE_EVENING_UTC = '2026-12-26T23:30:00Z';
const LATE_EVENING_LOCALLY: Record<Zone, { day: string; clock: string }> = {
  'America/New_York': { day: '26 Dec', clock: '18:30' },
  UTC: { day: '26 Dec', clock: '23:30' },
  'Asia/Tokyo': { day: '27 Dec', clock: '08:30' },
  'Pacific/Auckland': { day: '27 Dec', clock: '12:30' },
};

describe.each(ZONES)('times from the API, read in %s', (zone: Zone) => {
  useTimeZone(zone);
  const local = LATE_EVENING_LOCALLY[zone];

  it('shows a UTC time as the same moment in the local zone', () => {
    expect(longDate(LATE_EVENING_UTC)).toBe(`${local.day} 2026`);
    expect(isoDateTimeLocal(toDate(LATE_EVENING_UTC))).toBe(
      `2026-12-${local.day.slice(0, 2)}T${local.clock}`,
    );
  });

  it('is the exact instant, with or without fractions of a second or an offset', () => {
    const instant = Date.UTC(2026, 11, 26, 23, 30);
    expect(toDate(LATE_EVENING_UTC).getTime()).toBe(instant);
    expect(toDate('2026-12-26T23:30:00.123456Z').getTime()).toBe(instant + 123);
    expect(toDate('2026-12-27T01:30:00+02:00').getTime()).toBe(instant);
  });

  it('keeps a calendar date on that day, never shifted by the zone', () => {
    expect(toDate('2026-03-12')).toEqual(new Date(2026, 2, 12));
    expect(longDate('2026-03-12')).toBe('12 Mar 2026');
    expect(dayAndMonth('2026-03-12')).toBe('12 March');
    expect(shortDate('2026-03-12', new Date(2026, 5, 1))).toBe('12 Mar');
  });

  // 09:10 UTC is the same calendar day everywhere from New York to Auckland.
  const morning = new Date('2026-12-26T09:10:00Z');

  it('says how long ago a UTC time was, whatever the zone', () => {
    expect(relativeTime('2026-12-26T09:09:40Z', morning)).toBe('Just now');
    expect(relativeTime('2026-12-26T09:05:00Z', morning)).toBe('5 minutes ago');
    expect(relativeTime('2026-12-26T07:10:00Z', morning)).toBe('2 hours ago');
  });

  it('writes a time that has not happened yet as a date and the local clock time', () => {
    expect(relativeTime(LATE_EVENING_UTC, morning)).toBe(`${local.day}, ${local.clock}`);
  });
});
