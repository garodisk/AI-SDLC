import type { Dashboard } from '../../api/dashboard';
import { Panel } from '../../components/Panel';
import { money, plural } from '../../lib/format';
import { STAGES } from '../../lib/stages';

/** Value reaching each stage, as centred bars that narrow like a funnel. */
export function Funnel({ steps }: { steps: Dashboard['funnel'] }) {
  const top = steps[0]?.value ?? 0;
  return (
    <Panel title="Sales funnel" hint="Value reaching each stage, last 12 months" className="span-6">
      <ol className="funnel">
        {steps.map((step) => {
          const share = top > 0 ? Math.round((step.value / top) * 100) : 0;
          return (
            <li className="f-row" key={step.stage}>
              <span className="f-name">{STAGES[step.stage].label}</span>
              <div className="f-track" aria-hidden="true">
                <div
                  className="f-bar"
                  style={{ width: `${Math.max(share, 1)}%`, background: STAGES[step.stage].fill }}
                />
              </div>
              <span className="f-val">
                {money(step.value)}
                <small>
                  {share}% · {plural(step.count, 'deal')}
                </small>
              </span>
            </li>
          );
        })}
      </ol>
    </Panel>
  );
}
