export const SAMPLE_DATA = 'Sample data';

/**
 * A person's name, or "Sample data" for records and activities that came with the app.
 * `announce` adds "Added by" for screen readers, where no visible label sits next to it.
 */
export function AddedBy({ name, announce = false }: { name: string | null; announce?: boolean }) {
  return (
    <span>
      {announce && <span className="visually-hidden">Added by </span>}
      {name ?? SAMPLE_DATA}
    </span>
  );
}

/** The last two rows of a record's Details list: who added it and who last changed it. */
export function RecordAuthors({
  addedBy,
  changedBy,
}: {
  addedBy: string | null;
  changedBy: string | null;
}) {
  return (
    <>
      <dt>Added by</dt>
      <dd>
        <AddedBy name={addedBy} />
      </dd>
      <dt>Last changed by</dt>
      <dd>
        <AddedBy name={changedBy} />
      </dd>
    </>
  );
}
