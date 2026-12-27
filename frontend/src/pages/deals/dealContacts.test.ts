import type { Contact } from '../../api/contacts';
import { deal } from '../../test/fixtures';
import { contactsOfOrganization, contactStaysWithOrganization } from './dealContacts';

const contact = (id: number, organization_id: number | null): Contact => ({
  id,
  name: `Contact ${id}`,
  organization_id,
  organization_name: null,
  email: null,
  phone: null,
  job_title: null,
  status: 'lead',
  added_by: null,
  changed_by: null,
  created_at: '',
  updated_at: '',
});
const everyone = [contact(11, 1), contact(12, 1), contact(21, 2), contact(31, null)];
const ids = (contacts: Contact[]) => contacts.map((c) => c.id);

describe('contactsOfOrganization', () => {
  it("lists the organization's own contacts", () => {
    expect(ids(contactsOfOrganization(everyone, 1))).toEqual([11, 12]);
    expect(ids(contactsOfOrganization(everyone, 2))).toEqual([21]);
  });

  it('lists nobody when no organization is chosen yet', () => {
    expect(ids(contactsOfOrganization([contact(11, 1)], null))).toEqual([]);
  });

  it("also lists the deal's contact who has since moved, but only for the deal's own organization", () => {
    const existing = deal({ organization_id: 1, contact_id: 21 });
    expect(ids(contactsOfOrganization(everyone, 1, existing))).toEqual([11, 12, 21]);
    expect(ids(contactsOfOrganization(everyone, 3, existing))).toEqual([]);
  });
});

describe('contactStaysWithOrganization', () => {
  it('keeps a contact who works at the newly chosen organization', () => {
    expect(contactStaysWithOrganization(everyone, 2, 21)).toBe(true);
  });

  it("drops a contact who doesn't, and a contact who isn't set", () => {
    expect(contactStaysWithOrganization(everyone, 2, 11)).toBe(false);
    expect(contactStaysWithOrganization(everyone, 2, null)).toBe(false);
  });

  it("keeps the deal's contact who has moved while the deal's own organization is chosen", () => {
    const existing = deal({ organization_id: 1, contact_id: 21 });
    expect(contactStaysWithOrganization(everyone, 1, 21, existing)).toBe(true);
    expect(contactStaysWithOrganization(everyone, 3, 21, existing)).toBe(false);
  });

  it("drops a contact who isn't in the list at all", () => {
    expect(contactStaysWithOrganization(everyone, 1, 999)).toBe(false);
  });
});
