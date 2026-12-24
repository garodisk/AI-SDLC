import type { Contact } from '../../api/contacts';
import type { Deal, DealDetail } from '../../api/deals';

/**
 * The contacts a deal in this organization can have as its main contact: the
 * organization's own, plus, while the deal's own organization is chosen, the
 * deal's current contact even if they've since moved to another organization
 * (concern 8).
 */
export function contactsOfOrganization(
  contacts: Contact[],
  organizationId: number | null,
  deal?: Deal | DealDetail,
): Contact[] {
  const isKept = (contact: Contact) =>
    deal !== undefined && contact.id === deal.contact_id && organizationId === deal.organization_id;
  return contacts.filter(
    (contact) => contact.organization_id === organizationId || isKept(contact),
  );
}

/** Whether the chosen main contact can stay when the deal's organization changes. */
export function contactStaysWithOrganization(
  contacts: Contact[],
  organizationId: number | null,
  contactId: number | null,
  deal?: Deal | DealDetail,
): boolean {
  return contactsOfOrganization(contacts, organizationId, deal).some(
    (contact) => contact.id === contactId,
  );
}
