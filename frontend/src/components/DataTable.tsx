import {
  columnFilteringFeature,
  createColumnHelper,
  createFilteredRowModel,
  createSortedRowModel,
  filterFn_includesString,
  globalFilteringFeature,
  rowSortingFeature,
  sortFn_alphanumeric,
  sortFn_basic,
  sortFn_text,
  tableFeatures,
  useTable,
  type ColumnHelper,
  type RowData,
  type SortFn,
  type SortingState,
} from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, Pencil, Search, Trash } from 'lucide-react';
import { useState, type ReactNode } from 'react';

/** The table features every Accountable table uses: sorting and one search box. */
export const tableFeaturesUsed = tableFeatures({
  rowSortingFeature,
  columnFilteringFeature,
  globalFilteringFeature,
  sortedRowModel: createSortedRowModel(),
  filteredRowModel: createFilteredRowModel(),
  sortFns: { alphanumeric: sortFn_alphanumeric, text: sortFn_text, basic: sortFn_basic },
  filterFns: { includesString: filterFn_includesString },
});

type Features = typeof tableFeaturesUsed;

/**
 * A column of any value type, so text, number and date columns can share one array.
 * A column's type depends on its value type in both directions, so no single one
 * fits them all; this is the type TanStack's own `columns` helper gives them.
 */
export type TableColumn<Row extends RowData> = ReturnType<
  ColumnHelper<Features, Row>['columns']
>[number];

/** A column's own sorting, comparing two rows. */
export type RowSortFn<Row extends RowData> = SortFn<Features, Row>;

/** Build columns with `columnsFor<Row>().accessor(...)`. */
export function columnsFor<Row extends RowData>() {
  return createColumnHelper<Features, Row>();
}

/** Column options for a right-aligned number column that sorts as a number. */
export const numeric = { sortFn: 'basic', meta: { numeric: true } } as const;

/**
 * Every table: a search box that matches any text column, sortable headings
 * (with arrows and aria-sort), a sticky header, clickable rows, and Edit and
 * Delete on each row.
 */
export function DataTable<Row extends { id: number }>({
  data,
  columns,
  label,
  initialSort,
  onOpen,
  onEdit,
  onDelete,
  rowLabel,
  highlightId,
  toolbar,
  searchPlaceholder = 'Search',
}: {
  data: Row[];
  columns: TableColumn<Row>[];
  label: string;
  initialSort: SortingState;
  onOpen: (row: Row) => void;
  onEdit: (row: Row) => void;
  onDelete: (row: Row) => void;
  rowLabel: (row: Row) => string;
  highlightId?: number | null;
  toolbar?: ReactNode;
  searchPlaceholder?: string;
}) {
  const [sorting, setSorting] = useState<SortingState>(initialSort);
  const [globalFilter, setGlobalFilter] = useState('');
  const table = useTable({
    features: tableFeaturesUsed,
    columns,
    data,
    state: { sorting, globalFilter },
    onSortingChange: setSorting,
    onGlobalFilterChange: setGlobalFilter,
    globalFilterFn: 'includesString',
    getColumnCanGlobalFilter: (column) =>
      !(column.columnDef.meta as { numeric?: boolean } | undefined)?.numeric,
    enableSortingRemoval: false,
    sortDescFirst: false, // every column sorts A–Z, smallest or soonest first, on the first click
    getRowId: (row) => String(row.id),
  });
  const rows = table.getRowModel().rows;

  return (
    <>
      <div className="toolbar">
        <label className="search">
          <Search size={16} aria-hidden="true" />
          <span className="visually-hidden">Search {label.toLowerCase()}</span>
          <input
            type="search"
            value={globalFilter}
            onChange={(event) => setGlobalFilter(event.target.value)}
            placeholder={searchPlaceholder}
          />
        </label>
        {toolbar}
      </div>
      <div className="panel table-panel">
        <div className="table-scroll">
          <table className="data" aria-label={label}>
            <thead>
              {table.getHeaderGroups().map((group) => (
                <tr key={group.id}>
                  {group.headers.map((header) => {
                    const sorted = header.column.getIsSorted();
                    const numericColumn = (
                      header.column.columnDef.meta as { numeric?: boolean } | undefined
                    )?.numeric;
                    return (
                      <th
                        key={header.id}
                        className={numericColumn ? 'num' : undefined}
                        aria-sort={
                          sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : 'none'
                        }
                      >
                        <button type="button" onClick={header.column.getToggleSortingHandler()}>
                          <table.FlexRender header={header} />
                          {sorted === 'asc' ? (
                            <ArrowUp size={13} aria-hidden="true" />
                          ) : sorted === 'desc' ? (
                            <ArrowDown size={13} aria-hidden="true" />
                          ) : (
                            <ArrowUpDown size={13} aria-hidden="true" style={{ opacity: 0.4 }} />
                          )}
                        </button>
                      </th>
                    );
                  })}
                  <th>
                    <span className="visually-hidden">Actions</span>
                  </th>
                </tr>
              ))}
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.id}
                  className={row.original.id === highlightId ? 'highlight' : undefined}
                  onClick={() => onOpen(row.original)}
                >
                  {row.getAllCells().map((cell, index) => {
                    const numericColumn = (
                      cell.column.columnDef.meta as { numeric?: boolean } | undefined
                    )?.numeric;
                    return (
                      <td
                        key={cell.id}
                        className={
                          [numericColumn ? 'num' : '', index === 0 ? 'primary' : '']
                            .join(' ')
                            .trim() || undefined
                        }
                      >
                        {index === 0 ? (
                          <a
                            href="#open"
                            onClick={(event) => {
                              event.preventDefault();
                              event.stopPropagation();
                              onOpen(row.original);
                            }}
                            style={{ color: 'inherit' }}
                          >
                            <table.FlexRender cell={cell} />
                          </a>
                        ) : (
                          <table.FlexRender cell={cell} />
                        )}
                      </td>
                    );
                  })}
                  <td className="row-actions" onClick={(event) => event.stopPropagation()}>
                    <button
                      type="button"
                      className="icon-btn"
                      aria-label={`Edit ${rowLabel(row.original)}`}
                      onClick={() => onEdit(row.original)}
                    >
                      <Pencil size={15} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn danger"
                      aria-label={`Delete ${rowLabel(row.original)}`}
                      onClick={() => onDelete(row.original)}
                    >
                      <Trash size={15} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length === 0 && (
            <div className="no-matches" role="status">
              {globalFilter ? (
                <>
                  <span>No matches for “{globalFilter}”</span>
                  <button
                    type="button"
                    className="btn btn-secondary btn-small"
                    onClick={() => setGlobalFilter('')}
                  >
                    Clear search
                  </button>
                </>
              ) : (
                <span>Nothing here yet.</span>
              )}
            </div>
          )}
        </div>
      </div>
    </>
  );
}
