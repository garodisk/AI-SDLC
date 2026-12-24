import { useDroppable } from '@dnd-kit/core';
import { SortableContext, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { Plus } from 'lucide-react';
import type { Deal, Stage } from '../../api/deals';
import type { Column as ColumnFigures } from '../../api/pipeline';
import { money } from '../../lib/format';
import { isOpen, STAGES } from '../../lib/stages';
import { CardMenu } from './CardMenu';
import { DealCard } from './DealCard';

export function Column({
  figures,
  deals,
  dragDisabled,
  onAdd,
  onMove,
  onEdit,
  onDelete,
}: {
  figures: ColumnFigures;
  deals: Deal[];
  dragDisabled: boolean;
  onAdd: (stage: Stage) => void;
  onMove: (deal: Deal, stage: Stage) => void;
  onEdit: (deal: Deal) => void;
  onDelete: (deal: Deal) => void;
}) {
  const { stage } = figures;
  const look = STAGES[stage];
  const { setNodeRef, isOver } = useDroppable({ id: `column:${stage}` });
  const headingId = `column-${stage}`;
  return (
    <section className="col" aria-labelledby={headingId} data-stage={stage}>
      <div className="col-pill" style={{ background: look.fill }} aria-hidden="true" />
      <div className="col-head">
        <div className="col-title">
          <h2 id={headingId} style={{ fontSize: 14, fontWeight: 600 }}>
            {look.label}
          </h2>
          <span className="col-count" aria-label={`${figures.count} deals`}>
            {figures.count}
          </span>
          <button
            type="button"
            className="col-add"
            aria-label={`Add a deal in ${look.label}`}
            onClick={() => onAdd(stage)}
          >
            <Plus size={15} />
          </button>
        </div>
        <div className="col-sums">
          <span>
            <b data-testid={`column-value-${stage}`}>{money(figures.value)}</b>
          </span>
          {isOpen(stage) ? (
            <span>
              Expected{' '}
              <b data-testid={`column-expected-${stage}`}>{money(figures.expected_revenue)}</b>
            </span>
          ) : (
            <span>All time</span>
          )}
        </div>
      </div>
      <SortableContext items={deals.map((deal) => deal.id)} strategy={verticalListSortingStrategy}>
        <div ref={setNodeRef} className={`col-cards${isOver ? ' over' : ''}`}>
          {deals.map((deal) => (
            <DealCard
              key={deal.id}
              deal={deal}
              dragDisabled={dragDisabled}
              menu={
                <CardMenu
                  deal={deal}
                  onMove={(to) => onMove(deal, to)}
                  onEdit={() => onEdit(deal)}
                  onDelete={() => onDelete(deal)}
                />
              }
            />
          ))}
          {deals.length === 0 && (
            <p className="col-empty">
              {dragDisabled ? (
                'No matching deals.'
              ) : (
                <>
                  No deals at this stage.{' '}
                  <button type="button" onClick={() => onAdd(stage)}>
                    Add a deal.
                  </button>
                </>
              )}
            </p>
          )}
        </div>
      </SortableContext>
    </section>
  );
}
