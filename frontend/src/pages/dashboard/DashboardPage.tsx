import { format } from 'date-fns';
import { CircleCheck, Kanban, Plus, Target, TrendingUp } from 'lucide-react';
import { useState } from 'react';
import { useDashboard } from '../../api/dashboard';
import { LoadError, Loading } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { money, percentOfOne, plural } from '../../lib/format';
import { DealForm } from '../deals/DealForm';
import './dashboard.css';
import { FollowUps } from './FollowUps';
import { Funnel } from './Funnel';
import { RecentActivity } from './RecentActivity';
import { RevenueChart } from './RevenueChart';
import { StageBreakdown } from './StageBreakdown';
import { WonLostChart } from './WonLostChart';
import { KpiTile } from './KpiTile';

function comparedWithLastMonth(
  thisMonth: number,
  lastMonth: number,
): { text: string; trend?: 'up' | 'down' } {
  const difference = thisMonth - lastMonth;
  if (difference > 0) return { text: `${money(difference)} more than last month`, trend: 'up' };
  if (difference < 0) return { text: `${money(-difference)} less than last month`, trend: 'down' };
  return { text: 'The same as last month' };
}

export function DashboardPage() {
  const dashboard = useDashboard();
  const [adding, setAdding] = useState(false);

  const header = (
    <PageHeader
      title="Dashboard"
      sub={`How sales are going, ${format(new Date(), 'EEEE d MMMM yyyy')}`}
      actions={
        <button type="button" className="btn btn-primary" onClick={() => setAdding(true)}>
          <Plus size={16} aria-hidden="true" /> New deal
        </button>
      }
    />
  );
  if (dashboard.isPending)
    return (
      <>
        {header}
        <Loading what="the dashboard" />
      </>
    );
  if (dashboard.error)
    return (
      <>
        {header}
        <LoadError error={dashboard.error} />
      </>
    );

  const { headline, months, by_stage, funnel, follow_ups, recent_activity, today } = dashboard.data;
  const change = comparedWithLastMonth(headline.revenue_this_month, headline.revenue_last_month);
  const closed = headline.won_count + headline.lost_count;

  return (
    <>
      {header}
      <div className="grid">
        <KpiTile
          label="Revenue won this month"
          value={money(headline.revenue_this_month)}
          sub={change.text}
          trend={change.trend}
          icon={TrendingUp}
          tint="#D2F8EE"
          ink="#037C5C"
        />
        <KpiTile
          label="Open pipeline"
          value={money(headline.open_value)}
          sub={`${plural(headline.open_count, 'open deal')}, ${headline.late_count} late`}
          icon={Kanban}
          tint="#D4EAF1"
          ink="#0E7699"
        />
        <KpiTile
          label="Expected revenue"
          value={money(headline.expected_revenue)}
          sub="Value × probability of close"
          icon={Target}
          tint="#FFF4DE"
          ink="#896825"
        />
        <KpiTile
          label="Win rate"
          value={headline.win_rate === null ? '—' : percentOfOne(headline.win_rate)}
          sub={
            closed
              ? `${headline.won_count} won of ${closed} closed, last 12 months`
              : 'No deals closed in the last 12 months'
          }
          icon={CircleCheck}
          tint="#FEEAE4"
          ink="#A05A45"
        />
        <RevenueChart months={months} />
        <StageBreakdown stages={by_stage} expected={headline.expected_revenue} />
        <WonLostChart months={months} />
        <Funnel steps={funnel} />
        <FollowUps followUps={follow_ups} today={today} />
        <RecentActivity activities={recent_activity} />
      </div>
      {adding && <DealForm onClose={() => setAdding(false)} />}
    </>
  );
}
