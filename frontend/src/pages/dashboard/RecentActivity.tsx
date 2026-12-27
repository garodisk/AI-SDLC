import { Link } from 'react-router';
import type { Activity } from '../../api/activities';
import { ActivityIcon } from '../../components/ActivityIcon';
import { AddedBy } from '../../components/AddedBy';
import { EmptyState } from '../../components/EmptyState';
import { Panel } from '../../components/Panel';
import { relativeTime } from '../../lib/format';
import { ForLink } from './FollowUps';

/** The 10 newest activities and stage changes. */
export function RecentActivity({ activities }: { activities: Activity[] }) {
  return (
    <Panel
      title="Recent activity"
      className="span-6"
      actions={
        <Link to="/deals" className="hint">
          All deals
        </Link>
      }
    >
      {activities.length === 0 ? (
        <EmptyState>Nothing logged yet.</EmptyState>
      ) : (
        <ul className="activity-list" aria-label="Recent activity">
          {activities.map((activity) => (
            <li key={activity.id} className="activity no-menu">
              <ActivityIcon type={activity.type} />
              <div>
                <div className="activity-text">{activity.description}</div>
                <div className="activity-meta">
                  <ForLink activity={activity} />
                  <AddedBy name={activity.added_by} announce />
                  <time dateTime={activity.occurred_at}>{relativeTime(activity.occurred_at)}</time>
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
}
