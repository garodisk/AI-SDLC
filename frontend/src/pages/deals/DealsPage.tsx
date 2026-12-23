import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useDeals, useDeleteDeal, type Deal, type DealFilter } from '../../api/deals';
import { LateTag, StageChip } from '../../components/Chips';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { columnsFor, DataTable, numeric } from '../../components/DataTable';
import { LoadError, Loading } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../components/Toaster';
import { longDate, money } from '../../lib/format';
import { isOpen, STAGE_ORDER } from '../../lib/stages';
import { DealForm } from './DealForm';

const column = columnsFor<Deal>();
const columns = [
  column.accessor('name', { header: 'Name' }),
  column.accessor('organization_name', { header: 'Organization' }),
  column.accessor((deal) => deal.contact_name ?? '', { id: 'contact', header: 'Main contact' }),
  column.accessor((deal) => STAGE_ORDER.indexOf(deal.stage), {
    id: 'stage',
    header: 'Stage',
    sortFn: 'basic',
    cell: (info) => <StageChip stage={info.row.original.stage} />,
  }),
  column.accessor('value', { header: 'Value (USD)', ...numeric, cell: (info) => <span className="mono">{money(info.getValue())}</span> }),
  column.accessor('probability', { header: 'Probability', ...numeric, cell: (info) => <span className="mono">{info.getValue()}%</span> }),
  column.accessor('expected_revenue', { header: 'Expected revenue', ...numeric, cell: (info) => <span className="mono">{money(info.getValue())}</span> }),
  column.accessor('close_date', {
    header: 'Close date',
    sortFn: 'text',
    cell: (info) => {
      const deal = info.row.original;
      return deal.is_late ? (
        <span className="actions" style={{ gap: 8 }}><span className="mono late-date">{longDate(deal.close_date)}</span><LateTag /></span>
      ) : (
        <span className="mono">{longDate(deal.close_date)}</span>
      );
    },
  }),
];

const FILTERS: { key: DealFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'open', label: 'Open' },
  { key: 'won', label: 'Won' },
  { key: 'lost', label: 'Lost' },
];

function matches(deal: Deal, filter: DealFilter) {
  return filter === 'all' || (filter === 'open' ? isOpen(deal.stage) : deal.stage === filter);
}

export function DealsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const deals = useDeals();
  const remove = useDeleteDeal();
  const [params, setParams] = useSearchParams();
  const filter = (params.get('filter') as DealFilter | null) ?? 'open';
  const [form, setForm] = useState<{ deal?: Deal } | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);
  const all = deals.data ?? [];

  const filterButtons = (
    <div className="segmented" role="group" aria-label="Filter by stage">
      {FILTERS.map((choice) => (
        <button
          key={choice.key}
          type="button"
          aria-pressed={filter === choice.key}
          onClick={() => setParams(choice.key === 'open' ? {} : { filter: choice.key }, { replace: true })}
        >
          {choice.label} <span className="count">{all.filter((deal) => matches(deal, choice.key)).length}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Deals"
        sub="Potential sales, with their stage, value and close date"
        actions={<button type="button" className="btn btn-primary" onClick={() => setForm({})}><Plus size={16} aria-hidden="true" /> New deal</button>}
      />
      {deals.isPending ? <Loading what="deals" /> : deals.error ? <LoadError error={deals.error} /> : (
        <DataTable
          label="Deals"
          data={all.filter((deal) => matches(deal, filter))}
          columns={columns}
          initialSort={[{ id: 'close_date', desc: false }]}
          searchPlaceholder="Search deals"
          toolbar={filterButtons}
          rowLabel={(deal) => deal.name}
          highlightId={highlight}
          onOpen={(deal) => navigate(`/deals/${deal.id}`)}
          onEdit={(deal) => setForm({ deal })}
          onDelete={setDeleting}
        />
      )}
      {form && <DealForm deal={form.deal} onClose={() => setForm(null)} onSaved={(saved) => !form.deal && setHighlight(saved.id)} />}
      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        kind="deal"
        id={deleting?.id}
        name={deleting?.name}
        onConfirm={async () => {
          await remove.mutateAsync(deleting!.id);
          toast({ title: 'Deal deleted' });
        }}
      />
    </>
  );
}

