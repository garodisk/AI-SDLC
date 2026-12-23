import type { Status } from '../api/contacts';
import type { Stage } from '../api/deals';
import { STAGES, STATUSES, type Look } from '../lib/stages';

function Chip({ look }: { look: Look }) {
  return (
    <span className="chip" style={{ background: look.tint }}>
      <i style={{ background: look.fill }} aria-hidden="true" />
      {look.label}
    </span>
  );
}

export function StageChip({ stage }: { stage: Stage }) {
  return <Chip look={STAGES[stage]} />;
}

export function StatusChip({ status }: { status: Status }) {
  return <Chip look={STATUSES[status]} />;
}

export function LateTag() {
  return <span className="tag-late">Late</span>;
}
