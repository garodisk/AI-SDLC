import * as Menu from '@radix-ui/react-dropdown-menu';
import { Ellipsis, Pencil, Trash } from 'lucide-react';
import type { Deal, Stage } from '../../api/deals';
import { STAGES, STAGE_ORDER } from '../../lib/stages';

/** "⋯" on a card: Move to stage, Edit and Delete, so everything works by keyboard. */
export function CardMenu({
  deal,
  onMove,
  onEdit,
  onDelete,
}: {
  deal: Deal;
  onMove: (stage: Stage) => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  return (
    <Menu.Root>
      <Menu.Trigger asChild>
        <button
          type="button"
          className="icon-btn"
          aria-label={`Actions for ${deal.name}`}
          // Keep clicks and keys on the menu button from opening or dragging the card.
          onClick={(event) => event.stopPropagation()}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => event.stopPropagation()}
        >
          <Ellipsis size={16} />
        </button>
      </Menu.Trigger>
      <Menu.Portal>
        <Menu.Content
          className="menu"
          align="end"
          sideOffset={4}
          onClick={(event) => event.stopPropagation()}
        >
          <Menu.Label className="menu-label">Move to stage</Menu.Label>
          {STAGE_ORDER.filter((stage) => stage !== deal.stage).map((stage) => (
            <Menu.Item key={stage} className="menu-item" onSelect={() => onMove(stage)}>
              <span
                className="menu-dot"
                style={{ background: STAGES[stage].fill }}
                aria-hidden="true"
              />
              {STAGES[stage].label}
            </Menu.Item>
          ))}
          <Menu.Separator className="menu-sep" />
          <Menu.Item className="menu-item" onSelect={onEdit}>
            <Pencil size={14} aria-hidden="true" /> Edit
          </Menu.Item>
          <Menu.Item className="menu-item danger" onSelect={onDelete}>
            <Trash size={14} aria-hidden="true" /> Delete
          </Menu.Item>
        </Menu.Content>
      </Menu.Portal>
    </Menu.Root>
  );
}
