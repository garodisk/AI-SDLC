import { Plus, Search, TrendingUp } from 'lucide-react';
import type { Board } from '../../api/pipeline';
import { ThemeToggle } from '../../components/ThemeToggle';
import { money, plural } from '../../lib/format';

/** The Midnight band: title, search, New deal, and the four headline figures. */
export function PipelineBand({
  board,
  search,
  onSearch,
  onNew,
}: {
  board?: Board;
  search: string;
  onSearch: (value: string) => void;
  onNew: () => void;
}) {
  return (
    <section className="band" aria-label="Pipeline summary">
      <div className="band-top">
        <h1>Pipeline</h1>
        <div className="actions" style={{ marginLeft: 'auto' }}>
          <label className="search">
            <Search size={16} aria-hidden="true" />
            <span className="visually-hidden">Search the board</span>
            <input
              type="search"
              value={search}
              onChange={(event) => onSearch(event.target.value)}
              placeholder="Search the board"
            />
          </label>
          <button type="button" className="btn btn-primary" onClick={onNew}>
            <Plus size={16} aria-hidden="true" /> New deal
          </button>
          <ThemeToggle />
        </div>
      </div>
      {board && (
        <div className="band-kpis">
          <div className="band-kpi">
            <div className="lbl">Open value</div>
            <div className="num" data-testid="open-value">
              {money(board.open_value)}
            </div>
            <div className="cap">{plural(board.open_count, 'open deal')}</div>
          </div>
          <div className="band-kpi">
            <div className="lbl">Expected revenue</div>
            <div className="num" data-testid="expected-revenue">
              {money(board.expected_revenue)}
            </div>
            <div className="cap">Value × probability of close</div>
          </div>
          <div className="band-kpi">
            <div className="lbl">Late deals</div>
            <div className="num" data-testid="late-count">
              {board.late_count}
            </div>
            <div className="cap">Past their expected close date</div>
          </div>
          <div className="band-kpi">
            <div className="lbl">Won this month</div>
            <div className="num" data-testid="won-this-month">
              {money(board.won_this_month_value)}
            </div>
            <div className={`cap${board.won_this_month_count ? ' up' : ''}`}>
              {board.won_this_month_count > 0 && <TrendingUp size={14} aria-hidden="true" />}
              {plural(board.won_this_month_count, 'deal')}
            </div>
          </div>
        </div>
      )}
      {search && (
        <p className="board-note">
          Showing cards that match “{search}”. Clear the search to drag cards.
        </p>
      )}
    </section>
  );
}
