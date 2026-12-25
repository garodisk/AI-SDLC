import { Check } from 'lucide-react';
import { useSaveDeal, type DealDetail, type Stage } from '../../api/deals';
import { useToast } from '../../components/Toaster';
import { STAGES, STAGE_ORDER } from '../../lib/stages';

/** The six stages in a row; clicking one moves the deal there, with the stage rules. */
export function StageStepper({ deal }: { deal: DealDetail }) {
  const save = useSaveDeal();
  const toast = useToast();
  const current = STAGE_ORDER.indexOf(deal.stage);

  function moveTo(stage: Stage) {
    if (stage === deal.stage) return;
    save.mutate(
      {
        id: deal.id,
        data: {
          name: deal.name,
          organization_id: deal.organization_id,
          contact_id: deal.contact_id,
          stage,
          value: deal.value,
          close_date: deal.close_date,
        },
      },
      {
        onSuccess: () => toast({ title: `Moved to ${STAGES[stage].label}` }),
        onError: (problem) => toast({ title: problem.message, tone: 'error' }),
      },
    );
  }

  return (
    <ol className="stepper" aria-label="Stage">
      {STAGE_ORDER.map((stage, index) => {
        const look = STAGES[stage];
        const isCurrent = stage === deal.stage;
        const passed = deal.stage !== 'lost' && index < current && stage !== 'lost';
        return (
          <li key={stage}>
            <button
              type="button"
              aria-current={isCurrent ? 'step' : undefined}
              disabled={save.isPending}
              onClick={() => moveTo(stage)}
              style={
                isCurrent
                  ? { background: look.tint, boxShadow: `inset 0 0 0 2px ${look.fill}` }
                  : undefined
              }
            >
              <span
                className="dot"
                style={{
                  background: isCurrent || passed ? look.fill : 'transparent',
                  borderColor: look.fill,
                }}
              >
                {passed && <Check size={10} strokeWidth={3} aria-hidden="true" />}
              </span>
              {look.label}
            </button>
          </li>
        );
      })}
    </ol>
  );
}
