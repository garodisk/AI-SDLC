import type { LucideIcon } from 'lucide-react';

export function KpiTile({
  label,
  value,
  sub,
  icon: Icon,
  tint,
  ink,
  trend,
}: {
  label: string;
  value: string;
  sub: string;
  icon: LucideIcon;
  tint: string;
  ink: string;
  trend?: 'up' | 'down';
}) {
  return (
    <section className="panel kpi span-3" aria-label={label}>
      <div className="kpi-label">
        <span className="kpi-icon" style={{ background: tint, color: ink }} aria-hidden="true">
          <Icon size={16} />
        </span>
        {label}
      </div>
      <div className="kpi-value">{value}</div>
      <div className={`kpi-sub${trend ? ` ${trend}` : ''}`}>{sub}</div>
    </section>
  );
}
