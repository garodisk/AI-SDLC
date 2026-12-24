// Follow-ups for the dashboard: overdue, today and the next 7 days.
import { addDays } from 'date-fns';
import type { Activity } from '../api/activities';
import { isoDate, toDate } from './format';

export type FollowUpGroupKey = 'overdue' | 'today' | 'next';

export interface FollowUpGroup {
  key: FollowUpGroupKey;
  label: string;
  items: Activity[];
}

const LABELS: Record<FollowUpGroupKey, string> = {
  overdue: 'Overdue',
  today: 'Today',
  next: 'Next 7 days',
};

/** Groups follow-ups that aren't done, oldest date first. Later ones are left out. */
export function groupFollowUps(activities: Activity[], today: string): FollowUpGroup[] {
  const lastDay = isoDate(addDays(toDate(today), 7));
  const groups: Record<FollowUpGroupKey, Activity[]> = { overdue: [], today: [], next: [] };
  const sorted = activities
    .filter((a) => a.follow_up_date && !a.done)
    .sort((a, b) =>
      a.follow_up_date! < b.follow_up_date! ? -1 : a.follow_up_date! > b.follow_up_date! ? 1 : 0,
    );
  for (const activity of sorted) {
    const due = activity.follow_up_date!;
    if (due < today) groups.overdue.push(activity);
    else if (due === today) groups.today.push(activity);
    else if (due <= lastDay) groups.next.push(activity);
  }
  return (Object.keys(groups) as FollowUpGroupKey[])
    .filter((key) => groups[key].length > 0)
    .map((key) => ({ key, label: LABELS[key], items: groups[key] }));
}
