import { Plus } from 'lucide-react';
import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router';
import { useContacts, useDeleteContact, type Contact, type Status } from '../../api/contacts';
import { StatusChip } from '../../components/Chips';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { columnsFor, DataTable } from '../../components/DataTable';
import { LoadError, Loading } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { useToast } from '../../components/Toaster';
import { STATUSES, STATUS_ORDER } from '../../lib/stages';
import { ContactForm } from './ContactForm';

const column = columnsFor<Contact>();
const columns = [
  column.accessor('name', { header: 'Name' }),
  column.accessor((contact) => contact.organization_name ?? '', {
    id: 'organization',
    header: 'Organization',
  }),
  column.accessor((contact) => contact.job_title ?? '', { id: 'job_title', header: 'Job title' }),
  column.accessor((contact) => contact.email ?? '', { id: 'email', header: 'Email' }),
  column.accessor((contact) => contact.phone ?? '', { id: 'phone', header: 'Phone' }),
  column.accessor((contact) => STATUSES[contact.status].label, {
    id: 'status',
    header: 'Status',
    cell: (info) => <StatusChip status={info.row.original.status} />,
  }),
];

export function ContactsPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const contacts = useContacts();
  const remove = useDeleteContact();
  const [params, setParams] = useSearchParams();
  const status = (params.get('status') as Status | null) ?? null;
  const [form, setForm] = useState<{ contact?: Contact } | null>(null);
  const [deleting, setDeleting] = useState<Contact | null>(null);
  const [highlight, setHighlight] = useState<number | null>(null);

  const all = contacts.data ?? [];
  const shown = status ? all.filter((contact) => contact.status === status) : all;
  const choices: { key: Status | null; label: string; count: number }[] = [
    { key: null, label: 'All', count: all.length },
    ...STATUS_ORDER.map((key) => ({
      key,
      label: STATUSES[key].label,
      count: all.filter((c) => c.status === key).length,
    })),
  ];

  const filter = (
    <div className="segmented" role="group" aria-label="Filter by status">
      {choices.map((choice) => (
        <button
          key={choice.label}
          type="button"
          aria-pressed={status === choice.key}
          onClick={() => setParams(choice.key ? { status: choice.key } : {}, { replace: true })}
        >
          {choice.label} <span className="count">{choice.count}</span>
        </button>
      ))}
    </div>
  );

  return (
    <>
      <PageHeader
        title="Contacts"
        sub="The people you deal with: leads, qualified contacts and customers"
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setForm({})}>
            <Plus size={16} aria-hidden="true" /> New contact
          </button>
        }
      />
      {contacts.isPending ? (
        <Loading what="contacts" />
      ) : contacts.error ? (
        <LoadError error={contacts.error} />
      ) : (
        <DataTable
          label="Contacts"
          data={shown}
          columns={columns}
          initialSort={[{ id: 'name', desc: false }]}
          searchPlaceholder="Search contacts"
          toolbar={filter}
          rowLabel={(contact) => contact.name}
          highlightId={highlight}
          onOpen={(contact) => navigate(`/contacts/${contact.id}`)}
          onEdit={(contact) => setForm({ contact })}
          onDelete={setDeleting}
        />
      )}
      {form && (
        <ContactForm
          contact={form.contact}
          onClose={() => setForm(null)}
          onSaved={(saved) => !form.contact && setHighlight(saved.id)}
        />
      )}
      <ConfirmDeleteDialog
        open={!!deleting}
        onOpenChange={(open) => !open && setDeleting(null)}
        kind="contact"
        id={deleting?.id}
        name={deleting?.name}
        onConfirm={async () => {
          await remove.mutateAsync(deleting!.id);
          toast({ title: 'Contact deleted' });
        }}
      />
    </>
  );
}
