import {
  closestCenter,
  DndContext,
  DragOverlay,
  getFirstCollision,
  KeyboardSensor,
  PointerSensor,
  pointerWithin,
  rectIntersection,
  useSensor,
  useSensors,
  type Announcements,
  type CollisionDetection,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type KeyboardCoordinateGetter,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import { arrayMove, sortableKeyboardCoordinates } from '@dnd-kit/sortable';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Deal, Stage } from '../../api/deals';
import type { Board as BoardData } from '../../api/pipeline';
import { STAGES, STAGE_ORDER } from '../../lib/stages';
import { Column } from './Column';
import { CardBody } from './DealCard';

type Order = Record<Stage, number[]>;

function orderOf(board: BoardData): Order {
  return Object.fromEntries(
    board.columns.map((column) => [column.stage, column.deals.map((deal) => deal.id)]),
  ) as Order;
}

/**
 * The six columns and drag and drop (dnd-kit). While a card is held, the board
 * keeps its own order so a gap opens where it will land. On drop it reports the
 * stage and index; the parent saves it, and the board redraws from the saved
 * (or optimistic) data.
 */
export function Board({
  board,
  search,
  onDrop,
  onAdd,
  onMove,
  onEdit,
  onDelete,
}: {
  board: BoardData;
  search: string;
  onDrop: (deal: Deal, stage: Stage, index: number) => void;
  onAdd: (stage: Stage) => void;
  onMove: (deal: Deal, stage: Stage) => void;
  onEdit: (deal: Deal) => void;
  onDelete: (deal: Deal) => void;
}) {
  const saved = useMemo(() => orderOf(board), [board]);
  const [held, setHeldState] = useState<Order | null>(null);
  // Drag events can arrive faster than React redraws, so they read the held order from here.
  // It's only meaningful during a drag: handleStart sets it.
  const heldRef = useRef<Order | null>(null);
  const setHeld = (next: Order | null) => {
    heldRef.current = next;
    setHeldState(next);
  };
  const [activeId, setActiveId] = useState<number | null>(null);
  // A drop keeps its order until the board data changes, so the card never jumps back.
  // (Not mid-drag, though: a refresh then shouldn't undo the gap the user is holding open.)
  // Done while rendering, as React advises, so the old order isn't drawn against the new data.
  const [boardSeen, setBoardSeen] = useState(board);
  if (board !== boardSeen) {
    setBoardSeen(board);
    if (activeId === null) setHeldState(null);
  }
  const order = held ?? saved;
  const dealsById = useMemo(
    () => new Map(board.columns.flatMap((column) => column.deals).map((deal) => [deal.id, deal])),
    [board],
  );

  // Up and down move within a column (dnd-kit's own rules). Left and right go to
  // the previous or next stage, at the same height.
  const keyboardCoordinates: KeyboardCoordinateGetter = (event, args) => {
    const step = event.code === 'ArrowRight' ? 1 : event.code === 'ArrowLeft' ? -1 : 0;
    if (step === 0) return sortableKeyboardCoordinates(event, args);
    event.preventDefault();
    const { active, collisionRect, droppableRects } = args.context;
    const current = heldRef.current;
    if (!active || !collisionRect || !current) return undefined;
    const from = columnOf(active.id, current);
    const to = from ? STAGE_ORDER[STAGE_ORDER.indexOf(from) + step] : undefined;
    const target = to ? droppableRects.get(`column:${to}`) : undefined;
    if (!target) return undefined;
    return { x: target.left, y: Math.max(collisionRect.top, target.top) };
  };

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, {
      coordinateGetter: keyboardCoordinates,
      keyboardCodes: { start: ['Space'], cancel: ['Escape'], end: ['Space'] },
    }),
  );

  const columnOf = (id: UniqueIdentifier, current: Order): Stage | undefined => {
    if (typeof id === 'string' && id.startsWith('column:')) return id.slice(7) as Stage;
    return STAGE_ORDER.find((stage) => current[stage].includes(Number(id)));
  };

  // Moving a card into another column shifts every card around it, which can make
  // the card look as if it's back over its old column, and it then flips between
  // the two forever. So: aim by the pointer, prefer a card over a column, and for
  // one frame after a column change keep the last target.
  const lastOver = useRef<UniqueIdentifier | null>(null);
  const justChangedColumn = useRef(false);
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      justChangedColumn.current = false;
    });
    return () => cancelAnimationFrame(frame);
  }, [held]);

  const collisionDetection: CollisionDetection = useCallback(
    (args) => {
      const underPointer = pointerWithin(args);
      const hits = underPointer.length > 0 ? underPointer : rectIntersection(args);
      let overId = getFirstCollision(hits, 'id');
      if (overId != null) {
        if (typeof overId === 'string' && overId.startsWith('column:')) {
          const ids = order[overId.slice(7) as Stage];
          if (ids.length > 0) {
            const cards = args.droppableContainers.filter((container) =>
              ids.includes(Number(container.id)),
            );
            overId = closestCenter({ ...args, droppableContainers: cards })[0]?.id ?? overId;
          }
        }
        lastOver.current = overId;
        return [{ id: overId }];
      }
      if (justChangedColumn.current) lastOver.current = args.active.id;
      return lastOver.current != null ? [{ id: lastOver.current }] : [];
    },
    [order],
  );

  function handleStart({ active }: DragStartEvent) {
    setActiveId(Number(active.id));
    setHeld(saved);
  }

  function handleOver({ active, over }: DragOverEvent) {
    if (!over) return;
    const base = heldRef.current ?? saved;
    const from = columnOf(active.id, base);
    const to = columnOf(over.id, base);
    if (!from || !to || from === to) return;
    // One column change per frame: moving a card shifts the cards around it, and
    // the measurements that follow mustn't move it straight back.
    if (justChangedColumn.current) return;
    const id = Number(active.id);
    const target = base[to].filter((other) => other !== id);
    const overIndex = target.indexOf(Number(over.id));
    const lifted = active.rect.current.translated;
    const below = lifted ? lifted.top > over.rect.top + over.rect.height / 2 : false;
    target.splice(overIndex >= 0 ? overIndex + (below ? 1 : 0) : target.length, 0, id);
    justChangedColumn.current = true;
    setHeld({ ...base, [from]: base[from].filter((other) => other !== id), [to]: target });
  }

  /**
   * Where the held card lands if it's dropped over `overId`: its column, that
   * column's new order and its index there. A card dropped on a card takes that
   * card's place. If the card hasn't been moved into the column yet (a column
   * change waits a frame, see above), it goes in at the card it's over, or at the end.
   */
  function landing(id: number, overId: UniqueIdentifier, current: Order) {
    const to = columnOf(overId, current);
    if (!to) return undefined;
    let list = current[to];
    const oldIndex = list.indexOf(id);
    const overIndex = list.indexOf(Number(overId));
    if (oldIndex < 0) {
      list = [...list];
      list.splice(overIndex >= 0 ? overIndex : list.length, 0, id);
    } else if (overIndex >= 0 && oldIndex !== overIndex) {
      list = arrayMove(list, oldIndex, overIndex);
    }
    return { to, list, index: list.indexOf(id) };
  }

  // Where the last drop landed, for its announcement, which runs after `handleEnd`
  // has already put the card in its new place.
  const dropped = useRef<ReturnType<typeof landing>>(undefined);

  function handleEnd({ active, over }: DragEndEvent) {
    setActiveId(null);
    const current = heldRef.current ?? saved;
    const id = Number(active.id);
    const landed = over ? landing(id, over.id, current) : undefined;
    dropped.current = landed;
    if (!landed) {
      setHeld(null);
      return;
    }
    const { to, list, index } = landed;
    const deal = dealsById.get(id)!;
    const unchanged = deal.stage === to && saved[to].indexOf(id) === index;
    if (unchanged) {
      setHeld(null);
      return;
    }
    const from = columnOf(id, current);
    setHeld({
      ...current,
      ...(from && from !== to ? { [from]: current[from].filter((other) => other !== id) } : {}),
      [to]: list,
    });
    onDrop(deal, to, index);
  }

  // Announcements run straight after the drag handlers, before React redraws, so
  // they read the held order from the ref and work out where the card would land.
  const name = (id: UniqueIdentifier) => dealsById.get(Number(id))?.name ?? 'The deal';
  const describe = (landed: ReturnType<typeof landing>) =>
    landed
      ? `${STAGES[landed.to].label}, position ${landed.index + 1} of ${landed.list.length}`
      : 'no column';
  const where = (id: UniqueIdentifier, overId: UniqueIdentifier) =>
    describe(landing(Number(id), overId, heldRef.current ?? saved));
  const announcements: Announcements = {
    onDragStart: ({ active }) =>
      `Picked up ${name(active.id)}. Use the arrow keys to move it, Space to drop it, Escape to cancel.`,
    onDragOver: ({ active, over }) =>
      over
        ? `${name(active.id)} is over ${where(active.id, over.id)}.`
        : `${name(active.id)} is not over a column.`,
    onDragEnd: ({ active, over }) =>
      over
        ? `${name(active.id)} dropped in ${describe(dropped.current)}.`
        : `${name(active.id)} was put back.`,
    onDragCancel: ({ active }) =>
      `Moving ${name(active.id)} was cancelled. It's back where it was.`,
  };

  const query = search.trim().toLowerCase();
  const matches = (deal: Deal) =>
    !query ||
    [deal.name, deal.organization_name, deal.contact_name ?? ''].some((text) =>
      text.toLowerCase().includes(query),
    );
  const active = activeId !== null ? dealsById.get(activeId) : undefined;

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={collisionDetection}
      onDragStart={handleStart}
      onDragOver={handleOver}
      onDragEnd={handleEnd}
      onDragCancel={() => {
        setActiveId(null);
        setHeld(null);
      }}
      accessibility={{
        announcements,
        screenReaderInstructions: {
          draggable:
            'To move a deal, press Space, then use the arrow keys, and press Space again to drop it. Press Enter to open it.',
        },
      }}
    >
      <div className="board">
        {board.columns.map((figures) => (
          <Column
            key={figures.stage}
            figures={figures}
            deals={order[figures.stage]
              .map((id) => dealsById.get(id)!)
              .filter(Boolean)
              .filter(matches)}
            dragDisabled={!!query}
            onAdd={onAdd}
            onMove={onMove}
            onEdit={onEdit}
            onDelete={onDelete}
          />
        ))}
      </div>
      <DragOverlay>
        {active ? (
          <article className={`card overlay${active.is_late ? ' is-late' : ''}`}>
            <CardBody deal={active} />
          </article>
        ) : null}
      </DragOverlay>
    </DndContext>
  );
}
