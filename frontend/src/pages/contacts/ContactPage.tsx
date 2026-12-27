import { ChevronLeft, Pencil, Trash } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useContact, useDeleteContact } from '../../api/contacts';
import { RecordAuthors } from '../../components/AddedBy';
import { LateTag, StageChip, StatusChip } from '../../components/Chips';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { EmptyState, LoadError, Loading } from '../../components/EmptyState';
import { LogActivityForm } from '../../components/LogActivityForm';
import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { Timeline } from '../../components/Timeline';
import { useToast } from '../../components/Toaster';
import { longDate, money } from '../../lib/format';
import { ContactForm } from './ContactForm';

export function ContactPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const toast = useToast();
  const query = useContact(id);
  const remove = useDeleteContact();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const back = (
    <Link to="/contacts" className="back">
      <ChevronLeft size={14} aria-hidden="true" /> Contacts
    </Link>
  );

  if (query.isPending)
    return (
      <>
        <PageHeader />
        <Loading what="the contact" />
      </>
    );
  if (query.error)
    return (
      <>
        <PageHeader before={back} />
        <LoadError error={query.error} />
      </>
    );
  const contact = query.data;

  return (
    <>
      <PageHeader
        before={back}
        title={
          <>
            {contact.name} <StatusChip status={contact.status} />
          </>
        }
        sub={
          [contact.job_title, contact.organization_name].filter(Boolean).join(' at ') || undefined
        }
        actions={
          <>
            <button type="button" className="btn btn-secondary" onClick={() => setEditing(true)}>
              <Pencil size={15} aria-hidden="true" /> Edit
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setDeleting(true)}>
              <Trash size={15} aria-hidden="true" /> Delete
            </button>
          </>
        }
      />
      <div className="record">
        <div className="stack">
          <Panel title="Details">
            <dl className="details">
              <dt>Organization</dt>
              <dd>
                {contact.organization_id ? (
                  <Link to={`/organizations/${contact.organization_id}`}>
                    {contact.organization_name}
                  </Link>
                ) : (
                  '—'
                )}
              </dd>
              <dt>Job title</dt>
              <dd>{contact.job_title ?? '—'}</dd>
              <dt>Email</dt>
              <dd>
                {contact.email ? <a href={`mailto:${contact.email}`}>{contact.email}</a> : '—'}
              </dd>
              <dt>Phone</dt>
              <dd>{contact.phone ?? '—'}</dd>
              <RecordAuthors addedBy={contact.added_by} changedBy={contact.changed_by} />
            </dl>
          </Panel>
          <Panel title="Deals" hint={`${contact.deals.length}`}>
            {contact.deals.length === 0 ? (
              <EmptyState>Not the main contact on any deals.</EmptyState>
            ) : (
              <ul className="list-rows">
                {contact.deals.map((deal) => (
                  <li key={deal.id}>
                    <div>
                      <Link to={`/deals/${deal.id}`} className="title">
                        {deal.name}
                      </Link>
                      <div className="meta">
                        <span className="mono">{money(deal.value)}</span> ·{' '}
                        {longDate(deal.close_date)}
                      </div>
                    </div>
                    <span className="actions">
                      {deal.is_late && <LateTag />}
                      <StageChip stage={deal.stage} />
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Panel>
        </div>
        <Panel title="Timeline">
          <LogActivityForm contactId={contact.id} />
          <Timeline activities={contact.timeline} showDeals />
        </Panel>
      </div>
      {editing && <ContactForm contact={contact} onClose={() => setEditing(false)} />}
      <ConfirmDeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        kind="contact"
        id={contact.id}
        name={contact.name}
        onConfirm={async () => {
          await remove.mutateAsync(contact.id);
          toast({ title: 'Contact deleted' });
          navigate('/contacts');
        }}
      />
    </>
  );
}
