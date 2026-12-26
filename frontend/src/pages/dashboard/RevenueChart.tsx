import { format, parse } from 'date-fns';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { Dashboard } from '../../api/dashboard';
import { Panel } from '../../components/Panel';
import { money, moneyShort, plural } from '../../lib/format';

const tick = { fill: 'var(--muted)', fontSize: 11 };

export function monthLabel(month: string, pattern = 'MMM') {
  return format(parse(month, 'yyyy-MM', new Date()), pattern);
}

/** Revenue won per month, last 12 months: a Sea Green area under a dark Sea Green line. */
export function RevenueChart({ months }: { months: Dashboard['months'] }) {
  const data = months.map((m) => ({ ...m, label: monthLabel(m.month) }));
  const summary = months
    .map(
      (m) =>
        `${monthLabel(m.month, 'MMMM yyyy')}: ${money(m.revenue)} from ${plural(m.won_count, 'deal')}`,
    )
    .join('; ');
  return (
    <Panel title="Revenue won" hint="Last 12 months, USD" className="span-8">
      <p className="visually-hidden">Revenue won by month. {summary}.</p>
      <div className="chart-box" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <AreaChart
            data={data}
            margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
            accessibilityLayer={false}
          >
            <defs>
              <linearGradient id="revenueFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0" stopColor="var(--sea-green)" stopOpacity={0.35} />
                <stop offset="1" stopColor="var(--sea-green)" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
            />
            <YAxis
              tick={tick}
              tickLine={false}
              axisLine={false}
              tickFormatter={moneyShort}
              width={52}
            />
            <Tooltip
              cursor={{ stroke: 'var(--grey)', strokeDasharray: '3 3' }}
              content={({ active, payload }) => {
                const point = active && payload?.[0]?.payload;
                if (!point) return null;
                return (
                  <div className="chart-tip">
                    {monthLabel(point.month, 'MMMM yyyy')}
                    <b>{money(point.revenue)}</b>
                    {plural(point.won_count, 'deal')} won
                  </div>
                );
              }}
            />
            <Area
              type="monotone"
              dataKey="revenue"
              stroke="var(--sea-green-text)"
              strokeWidth={2.5}
              fill="url(#revenueFill)"
              dot={{ r: 3, fill: 'var(--panel)', stroke: 'var(--sea-green-text)', strokeWidth: 2 }}
              activeDot={{
                r: 5.5,
                fill: 'var(--sea-green-text)',
                stroke: 'var(--panel)',
                strokeWidth: 2.5,
              }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
