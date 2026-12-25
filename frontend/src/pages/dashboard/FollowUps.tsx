import { useState } from 'react';
import { Link } from 'react-router';
import { useSetDone, type Activity } from '../../api/activities';
import { EmptyState } from '../../components/EmptyState';
import { Panel } from '../../components/Panel';
import { useToast } from '../../components/Toaster';
import { shortDate } from '../../lib/format';
import { groupFollowUps } from '../../lib/followups';

export function ForLink({ activity }: { activity: Activity }) {
  return activity.deal_id ? (
    <Link className="fu-for" to={`/deals/${activity.deal_id}`}>
      {activity.deal_name}
    </Link>
  ) : (
    <Link className="fu-for" to={`/contacts/${activity.contact_id}`}>
      {activity.contact_name}
    </Link>
  );
}

/**
 * Overdue, today and the next 7 days. Ticking one marks it done: it leaves the
 * list straight away, with Undo for 5 seconds.
 */
export function FollowUps({ followUps, today }: { followUps: Activity[]; today: string }) {
  const setDone = useSetDone();
  const toast = useToast();
  const [hidden, setHidden] = useState<number[]>([]);
  const groups = groupFollowUps(
    followUps.filter((a) => !hidden.includes(a.id)),
    today,
  );

  // `mutateAsync` settles for its own call. The callbacks passed to `mutate()` run
  // only for the latest call on the hook, so ticking a second follow-up quickly
  // would lose the first one's Undo and its error.
  async function undo(activity: Activity, show: () => void) {
    try {
      await setDone.mutateAsync({ id: activity.id, done: false });
      show();
    } catch (problem) {
      toast({ title: `Couldn't undo: ${(problem as Error).message}`, tone: 'error' });
    }
  }

  async function markDone(activity: Activity) {
    setHidden((ids) => [...ids, activity.id]);
    const show = () => setHidden((ids) => ids.filter((id) => id !== activity.id));
    try {
      await setDone.mutateAsync({ id: activity.id, done: true });
    } catch (problem) {
      show();
      toast({ title: (problem as Error).message, tone: 'error' });
      return;
    }
    toast({
      title: `Marked done: ${activity.description}`,
      duration: 5000,
      action: { label: 'Undo', onClick: () => void undo(activity, show) },
    });
  }

  return (
    <Panel title="Follow-ups" hint="Overdue and next 7 days" className="span-6">
      {groups.length === 0 ? (
        <EmptyState accent="All clear.">No follow-ups due in the next 7 days.</EmptyState>
      ) : (
        groups.map((group) => (
          <div
            className="fu-group"
            key={group.key}
            aria-labelledby={`fu-${group.key}`}
            role="group"
          >
            <div className="fu-head">
              <span id={`fu-${group.key}`}>{group.label}</span>
              <span className={`fu-count${group.key === 'overdue' ? ' is-overdue' : ''}`}>
                {group.items.length}
              </span>
            </div>
            <ul className="fu-list">
              {group.items.map((activity) => (
                <li className="fu" key={activity.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked="false"
                    className="check"
                    aria-label={`Mark done: ${activity.description}`}
                    onClick={() => void markDone(activity)}
                  />
                  <div>
                    <div className="fu-text">{activity.description}</div>
                    <ForLink activity={activity} />
                  </div>
                  <span className={`fu-date${group.key === 'overdue' ? ' is-overdue' : ''}`}>
                    {group.key === 'today' ? 'Today' : shortDate(activity.follow_up_date!)}
                    {group.key === 'overdue' && <span className="visually-hidden"> (overdue)</span>}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        ))
      )}
    </Panel>
  );
}
