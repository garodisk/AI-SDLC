import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import {
  useDeleteOrganization,
  useOrganizations,
  type Organization,
} from '../../api/organizations';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { columnsFor, DataTable, numeric } from '../../components/DataTable';
import { LoadError, Loading } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../components/Toaster';
import { money } from '../../lib/format';
import { OrganizationForm } from './OrganizationForm';

const column = columnsFor<Organization>();
const columns = [
  column.accessor('name', { header: 'Name' }),
  column.accessor((org) => org.industry ?? '', { id: 'industry', header: 'Industry' }),
  column.accessor((org) => org.website ?? '', {
    id: 'website',
    header: 'Website',
    cell: (info) => {
      const website = info.getValue();
      return website ? (
        <a
          href={website}
          target="_blank"
          rel="noreferrer"
          onClick={(event) => event.stopPropagation()}
        >
          {website.replace(/^https?:\/\//, '')}
        </a>
      ) : (
        ''
      );
    },
  }),
  column.accessor('contact_count', {
    header: 'Contacts',
    ...numeric,
    cell: (info) => <span className="mono">{info.getValue()}</span>,
  }),
  column.accessor('open_deal_count', {
    header: 'Open deals',
    ...numeric,
    cell: (info) => <span className="mono">{info.getValue()}</span>,
  }),
  column.accessor('open_value', {
    header: 'Open value (USD)',
    ...numeric,
    cell: (info) => <span className="mono">{money(info.getValue())}</span>,
  }),
];

export function OrganizationsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const organizations = useOrganizations();
  const remove = useDeleteOrganization();
  const [form, setForm] = useState<{ organization?: Organization } | null>(null);
  const [deleting, setDeleting] = useState<Organization | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);

  return (
    <>
      <PageHeader
        title="Organizations"
        sub="The companies you do business with"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setForm({})}>
            <Plus size={16} aria-hidden="true" /> New organization
          </button>
        }
      />
      {organizations.isPending ? (
        <Loading what="organizations" />
      ) : organizations.error ? (
        <LoadError error={organizations.error} />
      ) : (
        <DataTable
          label="Organizations"
          data={organizations.data}
          columns={columns}
          initialSort={[{ id: 'name', desc: false }]}
          searchPlaceholder="Search organizations"
          rowLabel={(org) => org.name}
          highlightId={highlight}
          onOpen={(org) => navigate(`/organizations/${org.id}`)}
          onEdit={(org) => setForm({ organization: org })}
          onDelete={setDeleting}
        />
      )}
      {form && (
        <OrganizationForm
          organization={form.organization}
          onClose={() => setForm(null)}
          onSaved={(saved) => !form.organization && setHighlight(saved.id)}
        />
      )}
      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        kind="organization"
        id={deleting?.id}
        name={deleting?.name}
        onConfirm={async () => {
          await remove.mutateAsync(deleting!.id);
          toast({ title: 'Organization deleted' });
        }}
      />
    </>
  );
}
