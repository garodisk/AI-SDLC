import { Briefcase, Building, Search, User, type LucideIcon } from 'lucide-react';
import { useEffect, useId, useMemo, useState, type FocusEvent, type KeyboardEvent } from 'react';
import { Link, useNavigate } from 'react-router';
import type { Stage } from '../api/deals';
import { useSearch, type SearchResults } from '../api/search';
import { plural } from '../lib/format';
import { StageChip } from './Chips';

interface Match {
  path: string; // the record's page, which also tells one match from another
  name: string;
  detail: string; // the muted second line
  stage?: Stage; // a deal's stage, shown as a chip beside its second line
}

interface Group<T> {
  heading: string;
  icon: LucideIcon;
  hits: T[];
}

/** A match with its place in the whole list, counting from 0 across the groups. */
interface Hit extends Match {
  position: number;
}

function groupsOf(results: SearchResults): Group<Match>[] {
  const groups: Group<Match>[] = [
    {
      heading: 'Organizations',
      icon: Building,
      hits: results.organizations.map((row) => ({
        path: `/organizations/${row.id}`,
        name: row.name,
        detail: row.industry ?? '',
      })),
    },
    {
      heading: 'Contacts',
      icon: User,
      hits: results.contacts.map((row) => ({
        path: `/contacts/${row.id}`,
        name: row.name,
        detail: [row.job_title, row.organization_name].filter(Boolean).join(' · '),
      })),
    },
    {
      heading: 'Deals',
      icon: Briefcase,
      hits: results.deals.map((row) => ({
        path: `/deals/${row.id}`,
        name: row.name,
        detail: row.organization_name,
        stage: row.stage,
      })),
    },
  ];
  return groups.filter((group) => group.hits.length > 0);
}

/** The groups' hits, numbered one after another so the arrow keys can move across groups. */
function numbered(groups: Group<Match>[]): Group<Hit>[] {
  let position = 0;
  return groups.map((group) => ({
    ...group,
    hits: group.hits.map((hit) => ({ ...hit, position: position++ })),
  }));
}

function optionIdOf(listId: string, position: number): string {
  return `${listId}-option-${position}`;
}

/** Where an arrow key goes from `current` (-1 for none) among `count` results, wrapping round. */
function stepFrom(current: number, step: 1 | -1, count: number): number {
  if (current < 0) return step === 1 ? 0 : count - 1;
  return (current + step + count) % count;
}

interface PanelProps {
  id: string;
  term: string;
  error: Error | null;
  groups: Group<Hit>[];
  total: number;
  activeIndex: number;
  optionId: (position: number) => string;
  onOpened: () => void;
  onHighlight: (hit: Hit) => void;
}

function ResultList({
  id,
  groups,
  total,
  activeIndex,
  optionId,
  onOpened,
  onHighlight,
}: Omit<PanelProps, 'term' | 'error'>) {
  return (
    <div id={id} role="listbox" aria-label="Search results">
      {groups.map(({ heading, icon: Icon, hits }) => (
        <div key={heading} role="group" aria-labelledby={`${id}-${heading}`}>
          <div className="search-group-head" id={`${id}-${heading}`}>
            {heading}
          </div>
          {hits.map((hit) => (
            <Link
              key={hit.path}
              to={hit.path}
              id={optionId(hit.position)}
              role="option"
              tabIndex={-1}
              aria-selected={hit.position === activeIndex}
              aria-posinset={hit.position + 1}
              aria-setsize={total}
              className="search-option"
              onClick={onOpened}
              onMouseMove={() => onHighlight(hit)}
            >
              <Icon size={16} className="search-option-icon" aria-hidden="true" />
              <span className="search-option-text">
                <span className="search-option-name">{hit.name}</span>
                <span className="search-option-detail">
                  {hit.detail && <span className="search-option-detail-text">{hit.detail}</span>}
                  {hit.stage && <StageChip stage={hit.stage} />}
                </span>
              </span>
            </Link>
          ))}
        </div>
      ))}
    </div>
  );
}

/** What opens under the box: the results, a line saying nothing matched, or why the search failed. */
function SearchPanel({ term, error, ...list }: PanelProps) {
  let body = <ResultList {...list} />;
  if (error) {
    body = (
      <p className="search-empty" role="alert">
        {error.message}
      </p>
    );
  } else if (list.total === 0) {
    body = (
      <p id={list.id} className="search-empty">
        No matches for “{term}”
      </p>
    );
  }
  return (
    // Pressing in the panel must not take focus from the box, or the panel would close. Its
    // tab index stops Chrome making a long, scrolling panel a stop of its own for the Tab key.
    <div
      className="search-panel"
      role="presentation"
      tabIndex={-1}
      onMouseDown={(event) => event.preventDefault()}
    >
      {body}
    </div>
  );
}

/**
 * The top bar's search box: finds an organization, contact or deal by part of its name. A
 * combobox, so focus stays in the box while the arrow keys move a highlight through the list.
 */
export function SearchBox() {
  const [typed, setTyped] = useState('');
  const [open, setOpen] = useState(false);
  const [highlighted, setHighlighted] = useState<string | null>(null);
  const { term, results, isStale, error } = useSearch(typed);
  const navigate = useNavigate();
  const id = useId();
  const optionId = (position: number) => optionIdOf(id, position);

  const groups = useMemo(() => numbered(results ? groupsOf(results) : []), [results]);
  const hits = useMemo(() => groups.flatMap((group) => group.hits), [groups]);
  // The last answer can't say "no matches" for a newer search, so that waits for the answer.
  const listed = open && results !== undefined && !(isStale && hits.length === 0);
  const showPanel = listed || (open && error !== null);
  const activeIndex = hits.findIndex((hit) => hit.path === highlighted);

  useEffect(() => {
    document.getElementById(optionIdOf(id, activeIndex))?.scrollIntoView({ block: 'nearest' });
  }, [id, activeIndex]);

  function startOver() {
    setTyped('');
    setOpen(false);
    setHighlighted(null);
  }

  function moveHighlight(step: 1 | -1) {
    setOpen(true);
    if (hits.length > 0) setHighlighted(hits[stepFrom(activeIndex, step, hits.length)].path);
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      moveHighlight(event.key === 'ArrowDown' ? 1 : -1);
    } else if (event.key === 'Enter' && showPanel && activeIndex >= 0) {
      event.preventDefault();
      navigate(hits[activeIndex].path);
      startOver();
    } else if (event.key === 'Escape') {
      setOpen(false);
    }
  }

  function closeWhenFocusLeaves(event: FocusEvent<HTMLDivElement>) {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
  }

  return (
    <div className="top-search" role="search" onBlur={closeWhenFocusLeaves}>
      <Search size={16} className="top-search-icon" aria-hidden="true" />
      <input
        className="input top-search-input"
        type="text"
        role="combobox"
        aria-label="Search all records"
        aria-autocomplete="list"
        aria-expanded={showPanel}
        aria-controls={showPanel ? `${id}-panel` : undefined}
        aria-activedescendant={showPanel && activeIndex >= 0 ? optionId(activeIndex) : undefined}
        placeholder="Search all records"
        autoComplete="off"
        spellCheck={false}
        value={typed}
        onChange={(event) => {
          setTyped(event.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(typed.trim() !== '')}
        onKeyDown={onKeyDown}
      />
      <div className="visually-hidden" role="status">
        {listed ? plural(hits.length, 'result') : ''}
      </div>
      {showPanel && (
        <SearchPanel
          id={`${id}-panel`}
          term={term}
          error={listed ? null : error}
          groups={groups}
          total={hits.length}
          activeIndex={activeIndex}
          optionId={optionId}
          onOpened={startOver}
          onHighlight={(hit) => setHighlighted(hit.path)}
        />
      )}
    </div>
  );
}
