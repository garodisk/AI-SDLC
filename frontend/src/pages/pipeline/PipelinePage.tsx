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

  // `mutateAsync` settles for its own move. Callbacks passed to `mutate()` run only
  // for the latest call, so a quick second drop would lose the first one's error.
  async function moveDeal(deal: Deal, stage: Stage, index: number) {
    try {
      await move.mutateAsync({ dealId: deal.id, stage, index });
    } catch (problem) {
      toast({ title: `Couldn't move ${deal.name}: ${(problem as Error).message}`, tone: 'error' });
      return;
    }
    if (stage !== deal.stage) toast({ title: `${deal.name} moved to ${STAGES[stage].label}` });
  }

  return (
    <>
      <PipelineBand
        board={pipeline.data}
        search={search}
        onSearch={setSearch}
        onNew={() => setForm({})}
      />
      {pipeline.isPending ? (
        <Loading what="the pipeline" />
      ) : pipeline.error ? (
        <LoadError error={pipeline.error} />
      ) : (
        <Board
          board={pipeline.data}
          search={search}
          onDrop={(deal, stage, index) => void moveDeal(deal, stage, index)}
          onMove={(deal, stage) => void moveDeal(deal, stage, 0)}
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
