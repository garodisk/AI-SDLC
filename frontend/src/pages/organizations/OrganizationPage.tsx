import { ChevronLeft, Pencil, Plus, Trash } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';
import { useDeleteOrganization, useOrganization } from '../../api/organizations';
import { RecordAuthors } from '../../components/AddedBy';
import { LateTag, StageChip, StatusChip } from '../../components/Chips';
import { ConfirmDeleteDialog } from '../../components/ConfirmDeleteDialog';
import { EmptyState, LoadError, Loading } from '../../components/EmptyState';
import { PageHeader } from '../../components/PageHeader';
import { Panel } from '../../components/Panel';
import { useToast } from '../../components/Toaster';
import { longDate, money } from '../../lib/format';
import { ContactForm } from '../contacts/ContactForm';
import { DealForm } from '../deals/DealForm';
import { OrganizationForm } from './OrganizationForm';

export function OrganizationPage() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const toast = useToast();
  const organization = useOrganization(id);
  const remove = useDeleteOrganization();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [adding, setAdding] = useState<'contact' | 'deal' | null>(null);
  const back = (
    <Link to="/organizations" className="back">
      <ChevronLeft size={14} aria-hidden="true" /> Organizations
    </Link>
  );

  if (organization.isPending)
    return (
      <>
        <PageHeader />
        <Loading what="the organization" />
      </>
    );
  if (organization.error)
    return (
      <>
        <PageHeader before={back} />
        <LoadError error={organization.error} />
      </>
    );
  const org = organization.data;

  return (
    <>
      <PageHeader
        before={back}
        title={org.name}
        sub={org.industry ?? undefined}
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
      <div className="record-three">
        <Panel title="Details">
          <dl className="details">
            <dt>Website</dt>
            <dd>
              {org.website ? (
                <a href={org.website} target="_blank" rel="noreferrer">
                  {org.website.replace(/^https?:\/\//, '')}
                </a>
              ) : (
                '—'
              )}
            </dd>
            <dt>Industry</dt>
            <dd>{org.industry ?? '—'}</dd>
            <dt>Notes</dt>
            <dd style={{ whiteSpace: 'pre-wrap' }}>{org.notes || '—'}</dd>
            <RecordAuthors addedBy={org.added_by} changedBy={org.changed_by} />
          </dl>
        </Panel>
        <Panel
          title="Contacts"
          hint={`${org.contacts.length}`}
          actions={
            <button
              type="button"
              className="btn btn-secondary btn-small"
              onClick={() => setAdding('contact')}
            >
              <Plus size={14} aria-hidden="true" /> Add contact
            </button>
          }
        >
          {org.contacts.length === 0 ? (
            <EmptyState>No contacts yet.</EmptyState>
          ) : (
            <ul className="list-rows">
              {org.contacts.map((contact) => (
                <li key={contact.id}>
                  <div>
                    <Link to={`/contacts/${contact.id}`} className="title">
                      {contact.name}
                    </Link>
                    <div className="meta">{contact.job_title ?? ''}</div>
                  </div>
                  <StatusChip status={contact.status} />
                </li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel
          title="Deals"
          hint={`${org.deals.length}`}
          actions={
            <button
              type="button"
              className="btn btn-secondary btn-small"
              onClick={() => setAdding('deal')}
            >
              <Plus size={14} aria-hidden="true" /> Add deal
            </button>
          }
        >
          {org.deals.length === 0 ? (
            <EmptyState>No deals yet.</EmptyState>
          ) : (
            <ul className="list-rows">
              {org.deals.map((deal) => (
                <li key={deal.id}>
                  <div>
                    <Link to={`/deals/${deal.id}`} className="title">
                      {deal.name}
                    </Link>
                    <div className="meta">
                      <span className="mono">{money(deal.value)}</span> ·{' '}
                      {deal.is_late ? (
                        <span className="late-date">{longDate(deal.close_date)}</span>
                      ) : (
                        longDate(deal.close_date)
                      )}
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
      {editing && <OrganizationForm organization={org} onClose={() => setEditing(false)} />}
      {adding === 'contact' && (
        <ContactForm organizationId={org.id} onClose={() => setAdding(null)} />
      )}
      {adding === 'deal' && <DealForm organizationId={org.id} onClose={() => setAdding(null)} />}
      <ConfirmDeleteDialog
        open={deleting}
        onOpenChange={setDeleting}
        kind="organization"
        id={org.id}
        name={org.name}
        onConfirm={async () => {
          await remove.mutateAsync(org.id);
          toast({ title: 'Organization deleted' });
          navigate('/organizations');
        }}
      />
    </>
  );
}
