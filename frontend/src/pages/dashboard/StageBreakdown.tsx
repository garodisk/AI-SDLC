import type { Dashboard } from '../../api/dashboard';
import { Panel } from '../../components/Panel';
import { money, plural } from '../../lib/format';
import { STAGES } from '../../lib/stages';

/** Open pipeline by stage: one bar split by value, and a legend with counts and expected revenue. */
export function StageBreakdown({
  stages,
  expected,
}: {
  stages: Dashboard['by_stage'];
  expected: number;
}) {
  const count = stages.reduce((sum, s) => sum + s.count, 0);
  return (
    <Panel title="Open pipeline by stage" hint={plural(count, 'deal')} className="span-4">
      <div className="stagebar" aria-hidden="true">
        {stages
          .filter((s) => s.value > 0)
          .map((s) => (
            <span key={s.stage} style={{ flex: s.value, background: STAGES[s.stage].fill }} />
          ))}
      </div>
      <dl className="stage-rows">
        {stages.map((s) => (
          <div className="stage-row" key={s.stage}>
            <dt>
              <i style={{ background: STAGES[s.stage].fill }} aria-hidden="true" />
              {STAGES[s.stage].label}
            </dt>
            <dd>{money(s.value)}</dd>
            <dd className="meta">
              {plural(s.count, 'deal')} · {money(s.expected_revenue)} expected
            </dd>
          </div>
        ))}
      </dl>
      <div className="stage-total">
        <span>Expected revenue</span>
        <b>{money(expected)}</b>
      </div>
    </Panel>
  );
}
