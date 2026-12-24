import { useSortable } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { CalendarDays } from 'lucide-react';
import type { ReactNode, SyntheticEvent } from 'react';
import { useNavigate } from 'react-router';
import type { Deal } from '../../api/deals';
import { LateTag } from '../../components/Chips';
import { money, shortDate } from '../../lib/format';

function initials(name: string | null) {
  if (!name) return null;
  return name
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

/** What a card shows; used on the board and for the lifted card while dragging. */
export function CardBody({ deal, menu }: { deal: Deal; menu?: ReactNode }) {
  const contactInitials = initials(deal.contact_name);
  return (
    <>
      <div className="card-top">
        <h3>{deal.name}</h3>
        {menu}
      </div>
      <div className="card-org">{deal.organization_name}</div>
      <div className="card-figs">
        <span className="mono card-val">{money(deal.value)}</span>
        <span className="mono card-prob">{deal.probability}%</span>
      </div>
      <div className="card-foot">
        <span className="card-date mono">
          <CalendarDays size={13} aria-hidden="true" />
          {shortDate(deal.close_date)}
        </span>
        {deal.is_late && <LateTag />}
        {contactInitials && (
          <span
            className="avatar"
            title={deal.contact_name!}
            aria-label={`Main contact: ${deal.contact_name}`}
          >
            {contactInitials}
          </span>
        )}
      </div>
    </>
  );
}

/**
 * A draggable card. Space picks it up and drops it (arrow keys move it while
 * held); Enter or a click opens the deal.
 */
export function DealCard({
  deal,
  menu,
  dragDisabled,
}: {
  deal: Deal;
  menu: ReactNode;
  dragDisabled: boolean;
}) {
  const navigate = useNavigate();
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: deal.id,
    disabled: dragDisabled,
  });
  const open = () => navigate(`/deals/${deal.id}`);
  // The card's menu renders in a portal, and React still passes its events up to
  // the card. Only events that start on the card itself should open or drag it.
  const onCard = (event: SyntheticEvent) => event.currentTarget.contains(event.target as Node);
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={[
        'card',
        deal.is_late ? 'is-late' : '',
        isDragging ? 'dragging' : '',
        dragDisabled ? 'searching' : '',
      ]
        .join(' ')
        .trim()}
      data-deal-id={deal.id}
      {...attributes}
      {...listeners}
      // dnd-kit's attributes already set the button role and tab stop; they're repeated here
      // so the markup shows it's an interactive element.
      role="button"
      tabIndex={0}
      aria-roledescription="deal card"
      aria-label={`${deal.name}, ${deal.organization_name}, ${money(deal.value)}${deal.is_late ? ', late' : ''}`}
      onClick={(event) => {
        if (onCard(event)) open();
      }}
      onPointerDown={(event) => {
        if (onCard(event)) listeners?.onPointerDown?.(event);
      }}
      onKeyDown={(event) => {
        if (!onCard(event)) return;
        if (event.key === 'Enter') {
          event.preventDefault();
          open();
          return;
        }
        listeners?.onKeyDown?.(event);
      }}
    >
      <CardBody deal={deal} menu={menu} />
    </div>
  );
}
