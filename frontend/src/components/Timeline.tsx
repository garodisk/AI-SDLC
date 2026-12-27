import * as Menu from '@radix-ui/react-dropdown-menu';
import { Check, Ellipsis, Pencil, Trash } from 'lucide-react';
import { useState } from 'react';
import { Link } from 'react-router';
import { useDeleteActivity, useSetDone, type Activity } from '../api/activities';
import { dayAndMonth, isoDate, relativeTime, shortDate } from '../lib/format';
import { ACTIVITY_TYPES } from '../lib/stages';
import { ActivityIcon } from './ActivityIcon';
import { AddedBy } from './AddedBy';
import { ConfirmDeleteDialog } from './ConfirmDeleteDialog';
import { EditActivityDialog } from './LogActivityForm';
import { useToast } from './Toaster';

/** The Done checkbox on a follow-up. */
export function DoneCheck({ activity, label }: { activity: Activity; label: string }) {
  const setDone = useSetDone();
  const toast = useToast();
  return (
    <button
      type="button"
      role="checkbox"
      className="check"
      aria-checked={activity.done}
      aria-label={label}
      disabled={setDone.isPending}
      onClick={() =>
        setDone.mutate(
          { id: activity.id, done: !activity.done },
          { onError: (problem) => toast({ title: problem.message, tone: 'error' }) },
        )
      }
    >
      {activity.done && <Check size={13} strokeWidth={3} aria-hidden="true" />}
    </button>
  );
}

/** A record's timeline, newest first. A contact's timeline labels deal entries with the deal. */
export function Timeline({
  activities,
  showDeals = false,
}: {
  activities: Activity[];
  showDeals?: boolean;
}) {
  const [editing, setEditing] = useState<Activity | null>(null);
  const [deleting, setDeleting] = useState<Activity | null>(null);
  const remove = useDeleteActivity();
  const toast = useToast();
  const today = isoDate(new Date());

  if (activities.length === 0) {
    return <p className="empty">Nothing logged yet. Log a note, call or email above.</p>;
  }

  return (
    <>
      <ul className="activity-list" aria-label="Timeline">
        {activities.map((activity) => {
          const overdue =
            activity.follow_up_date && !activity.done && activity.follow_up_date < today;
          return (
            <li key={activity.id} className="activity">
              <ActivityIcon type={activity.type} />
              <div>
                <div className="activity-text">{activity.description}</div>
                <div className="activity-meta">
                  {showDeals && activity.deal_id && (
                    <Link to={`/deals/${activity.deal_id}`}>{activity.deal_name}</Link>
                  )}
                  <time dateTime={activity.occurred_at}>{relativeTime(activity.occurred_at)}</time>
                  <AddedBy name={activity.added_by} announce />
                  {activity.follow_up_date && (
                    <span className={`follow-up${overdue ? ' overdue' : ''}`}>
                      <DoneCheck
                        activity={activity}
                        label={`Follow-up on ${shortDate(activity.follow_up_date)} done`}
                      />
                      Follow up {shortDate(activity.follow_up_date)}
                      {overdue && ' · Overdue'}
                      {activity.done && ' · Done'}
                    </span>
                  )}
                </div>
              </div>
              {activity.type !== 'stage_change' ? (
                <Menu.Root>
                  <Menu.Trigger asChild>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Actions for ${ACTIVITY_TYPES[activity.type].label.toLowerCase()}: ${activity.description}`}
                    >
                      <Ellipsis size={16} />
                    </button>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content className="menu" align="end" sideOffset={4}>
                      <Menu.Item className="menu-item" onSelect={() => setEditing(activity)}>
                        <Pencil size={14} aria-hidden="true" /> Edit
                      </Menu.Item>
                      <Menu.Item
                        className="menu-item danger"
                        onSelect={() => setDeleting(activity)}
                      >
                        <Trash size={14} aria-hidden="true" /> Delete
                      </Menu.Item>
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              ) : (
                <span />
              )}
            </li>
          );
        })}
      </ul>
      {editing && (
        <EditActivityDialog key={editing.id} activity={editing} onClose={() => setEditing(null)} />
      )}
      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        message={
          deleting
            ? `Delete this ${ACTIVITY_TYPES[deleting.type].label.toLowerCase()} from ${dayAndMonth(deleting.occurred_at)}?`
            : undefined
        }
        onConfirm={async () => {
          await remove.mutateAsync(deleting!.id);
          toast({ title: 'Activity deleted' });
        }}
      />
    </>
  );
}
