import { ChevronLeft, Pencil, Trash } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDeal, useDeleteDeal } from '../../api/deals';
import { RecordAuthors } from '../../components/AddedBy';
import { LateTag, StageChip } from '../../components/Chips';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { LoadError, Loading } from '../../components/EmptyState';
import { LogActivityForm } from '../../components/LogActivityForm';
import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { Timeline } from '../../components/Timeline';
import { useToast } from '../../components/Toaster';
import { longDate, money } from '../../lib/format';
import { isOpen } from '../../lib/stages';
import { DealForm } from './DealForm';
import { StageStepper } from './StageStepper';

export function DealPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const toast = useToast();
  const query = useDeal(id);
  const remove = useDeleteDeal();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const back = (
    <Link to="/deals" className="back">
      <ChevronLeft size={14} aria-hidden="true" /> Deals
    </Link>
  );

  if (query.isPending)
    return (
      <>
        <PageHeader />
        <Loading what="the deal" />
      </>
    );
  if (query.error)
    return (
      <>
        <PageHeader before={back} />
        <LoadError error={query.error} />
      </>
    );
  const deal = query.data;

  return (
    <>
      <PageHeader
        before={back}
        title={
          <>
            {deal.name} <StageChip stage={deal.stage} />
            {deal.is_late && <LateTag />}
          </>
        }
        sub={deal.organization_name}
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Pencil size={15} aria-hidden="true" /> Edit
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleting(true)}>
              <Trash size={15} aria-hidden="true" /> Delete
            </button>
          </>
        }
      />
      <div className="record">
        <div className="stack">
          <Panel title="Stage">
            <StageStepper deal={deal} />
          </Panel>
          <Panel title="Details">
            <dl className="details">
              <dt>Organization</dt>
              <dd>
                <Link to={`/organizations/${deal.organization_id}`}>{deal.organization_name}</Link>
              </dd>
              <dt>Main contact</dt>
              <dd>
                {deal.contact_id ? (
                  <Link to={`/contacts/${deal.contact_id}`}>{deal.contact_name}</Link>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Value</dt>
              <dd className="mono">{money(deal.value)}</dd>
              <dt>Probability</dt>
              <dd className="mono">{deal.probability}%</dd>
              <dt>Expected revenue</dt>
              <dd className="mono">{isOpen(deal.stage) ? money(deal.expected_revenue) : '—'}</dd>
              <dt>{isOpen(deal.stage) ? 'Expected close' : 'Closed'}</dt>
              <dd className={`mono${deal.is_late ? ' late-date' : ''}`}>
                {longDate(deal.close_date)}
                {deal.is_late && ' (late)'}
              </dd>
              <RecordAuthors addedBy={deal.added_by} changedBy={deal.changed_by} />
            </dl>
          </Panel>
        </div>
        <Panel title="Timeline">
          <LogActivityForm dealId={deal.id} />
          <Timeline activities={deal.timeline} />
        </Panel>
      </div>
      {editing && <DealForm deal={deal} onClose={() => setEditing(false)} />}
      <ConfirmDeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        kind="deal"
        id={deal.id}
        name={deal.name}
        onConfirm={async () => {
          await remove.mutateAsync(deal.id);
          toast({ title: 'Deal deleted' });
          navigate('/deals');
        }}
      />
    </>
  );
}
