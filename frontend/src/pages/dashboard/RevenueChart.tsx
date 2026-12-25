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

const tick = { fill: '#4E6A74', fontSize: 11 };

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
                <stop offset="0" stopColor="#06D6A0" stopOpacity={0.35} />
                <stop offset="1" stopColor="#06D6A0" stopOpacity={0.02} />
              </linearGradient>
            </defs>
            <CartesianGrid stroke="#E2E9EB" vertical={false} />
            <XAxis dataKey="label" tick={tick} tickLine={false} axisLine={{ stroke: '#E2E9EB' }} />
            <YAxis
              tick={tick}
              tickLine={false}
              axisLine={false}
              tickFormatter={moneyShort}
              width={52}
            />
            <Tooltip
              cursor={{ stroke: '#B7C5CA', strokeDasharray: '3 3' }}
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
              stroke="#037C5C"
              strokeWidth={2.5}
              fill="url(#revenueFill)"
              dot={{ r: 3, fill: '#fff', stroke: '#037C5C', strokeWidth: 2 }}
              activeDot={{ r: 5.5, fill: '#037C5C', stroke: '#fff', strokeWidth: 2.5 }}
              isAnimationActive={false}
            />
          </AreaChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
