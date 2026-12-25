import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { Dashboard } from '../../api/dashboard';
import { Panel } from '../../components/Panel';
import { monthLabel } from './RevenueChart';

const tick = { fill: 'var(--muted)', fontSize: 11 };

/** Deals won (Sea Green) and lost (grey) per month, side by side. */
export function WonLostChart({ months }: { months: Dashboard['months'] }) {
  const data = months.map((m) => ({ ...m, label: monthLabel(m.month) }));
  const summary = months
    .map((m) => `${monthLabel(m.month, 'MMMM yyyy')}: ${m.won_count} won, ${m.lost_count} lost`)
    .join('; ');
  return (
    <Panel
      title="Deals won and lost"
      className="span-6"
      actions={
        <div className="legend" aria-hidden="true">
          <span>
            <i style={{ background: 'var(--sea-green)' }} />
            Won
          </span>
          <span>
            <i style={{ background: 'var(--grey)' }} />
            Lost
          </span>
        </div>
      }
    >
      <p className="visually-hidden">Deals won and lost by month. {summary}.</p>
      <div className="chart-box short" aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 8, right: 8, left: -12, bottom: 0 }}
            barGap={3}
            accessibilityLayer={false}
          >
            <CartesianGrid stroke="var(--line)" vertical={false} />
            <XAxis
              dataKey="label"
              tick={tick}
              tickLine={false}
              axisLine={{ stroke: 'var(--line)' }}
            />
            <YAxis tick={tick} tickLine={false} axisLine={false} allowDecimals={false} width={40} />
            <Tooltip
              cursor={{ fill: 'var(--card)' }}
              content={({ active, payload }) => {
                const point = active && payload?.[0]?.payload;
                if (!point) return null;
                return (
                  <div className="chart-tip">
                    {monthLabel(point.month, 'MMMM yyyy')}
                    <b>
                      {point.won_count} won, {point.lost_count} lost
                    </b>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="won_count"
              name="Won"
              fill="var(--sea-green)"
              radius={[3, 3, 0, 0]}
              maxBarSize={14}
              isAnimationActive={false}
            />
            <Bar
              dataKey="lost_count"
              name="Lost"
              fill="var(--grey)"
              radius={[3, 3, 0, 0]}
              maxBarSize={14}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Panel>
  );
}
