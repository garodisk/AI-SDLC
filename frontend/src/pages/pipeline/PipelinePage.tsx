import { useState } from 'react';
import { useDeleteDeal, type Deal, type Stage } from '../../api/deals';
import { useMoveDeal, usePipeline } from '../../api/pipeline';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { LoadError, Loading } from '../../components/EmptyState';
import { useToast } from '../../components/Toaster';
import { STAGES } from '../../lib/stages';
import { DealForm } from '../deals/DealForm';
import { Board } from './Board';
import { PipelineBand } from './PipelineBand';
import './pipeline.css';

export function PipelinePage() {
  const pipeline = usePipeline();
  const move = useMoveDeal();
  const remove = useDeleteDeal();
  const toast = useToast();
  const [search, setSearch] = useState('');
  const [form, setForm] = useState<{ deal?: Deal; stage?: Stage } | null>(null);
  const [deleting, setDeleting] = useState<Deal | null>(null);

  function moveDeal(deal: Deal, stage: Stage, index: number) {
    move.mutate(
      { dealId: deal.id, stage, index },
      {
        onError: (problem) => toast({ title: `Couldn't move ${deal.name}: ${problem.message}`, tone: 'error' }),
        onSuccess: () => {
          if (stage !== deal.stage) toast({ title: `${deal.name} moved to ${STAGES[stage].label}` });
        },
      },
    );
  }

  return (
    <>
      <PipelineBand board={pipeline.data} search={search} onSearch={setSearch} onNew={() => setForm({})} />
      {pipeline.isPending ? <Loading what="the pipeline" /> : pipeline.error ? <LoadError error={pipeline.error} /> : (
        <Board
          board={pipeline.data}
          search={search}
          onDrop={moveDeal}
          onMove={(deal, stage) => moveDeal(deal, stage, 0)}
          onAdd={(stage) => setForm({ stage })}
          onEdit={(deal) => setForm({ deal })}
          onDelete={setDeleting}
        />
      )}
      {form && <DealForm deal={form.deal} stage={form.stage} onClose={() => setForm(null)} />}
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
