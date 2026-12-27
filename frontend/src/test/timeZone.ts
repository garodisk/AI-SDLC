// Runs tests as if the browser were in another time zone. Node re-reads TZ when it's assigned, so
// every Date in the test follows it; the machine's own zone is put back afterwards.
import { afterEach, beforeEach } from 'vitest';

/** One zone behind UTC, UTC itself, and two ahead of it, one of which is a day ahead for the evening. */
export const ZONES = ['America/New_York', 'UTC', 'Asia/Tokyo', 'Pacific/Auckland'] as const;
export type Zone = (typeof ZONES)[number];

/** Sets the zone before each test in the surrounding describe, and restores it after. */
export function useTimeZone(zone: Zone) {
  let machine: string | undefined;
  beforeEach(() => {
    machine = process.env.TZ;
    process.env.TZ = zone;
  });
  afterEach(() => {
    if (machine === undefined) delete process.env.TZ;
    else process.env.TZ = machine;
  });
}
