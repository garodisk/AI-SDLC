// Builders and a router for testing the contacts and organizations pages.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { vi } from 'vitest';
import type { Contact, ContactDetail } from '../api/contacts';
import type { DeleteImpact, Organization, OrganizationDetail } from '../api/organizations';
import { Toaster } from '../components/Toaster';
import { ContactPage } from '../pages/contacts/ContactPage';
import { ContactsPage } from '../pages/contacts/ContactsPage';
import { OrganizationPage } from '../pages/organizations/OrganizationPage';
import { OrganizationsPage } from '../pages/organizations/OrganizationsPage';

const STAMP = '2026-12-01T09:00:00';

export function contactRow(fields: Partial<Contact> = {}): Contact {
  return {
    id: 2,
    name: 'Maya Chen',
    email: 'maya@northwind.example',
    phone: '555 0100',
    job_title: 'Head of Sales',
    status: 'qualified',
    organization_id: 1,
    organization_name: 'Northwind Labs',
    added_by: null,
    changed_by: null,
    created_at: STAMP,
    updated_at: STAMP,
    ...fields,
  };
}

export function contactDetail(fields: Partial<ContactDetail> = {}): ContactDetail {
  return { ...contactRow(), deals: [], timeline: [], ...fields };
}

export function organizationRow(fields: Partial<Organization> = {}): Organization {
  return {
    id: 1,
    name: 'Northwind Labs',
    website: 'https://northwind.example',
    industry: 'Software',
    notes: null,
    contact_count: 1,
    open_deal_count: 1,
    open_value: 10000,
    added_by: null,
    changed_by: null,
    created_at: STAMP,
    updated_at: STAMP,
    ...fields,
  };
}

export function organizationDetail(fields: Partial<OrganizationDetail> = {}): OrganizationDetail {
  return { ...organizationRow(), contacts: [], deals: [], ...fields };
}

export function deleteImpact(fields: Partial<DeleteImpact> = {}): DeleteImpact {
  return { activities: 0, contacts: 0, deals: 0, ...fields };
}

/** A fixed day, so "3 days ago" and "Late" read the same on every run. Only Date is faked, so waiting still works. */
export function pinToday(now = '2026-12-23T12:00:00') {
  beforeEach(() => vi.useFakeTimers({ toFake: ['Date'], now: new Date(now) }));
  afterEach(() => vi.useRealTimers());
}

/** The Details panel of a record's page as { 'Added by': 'Maya Chen', ... }. */
export function detailsList() {
  const panel = within(screen.getByRole('region', { name: 'Details' }));
  const values = panel.getAllByRole('definition');
  return Object.fromEntries(
    panel.getAllByRole('term').map((term, index) => [term.textContent, values[index].textContent]),
  );
}

/** Renders the four pages this area owns at their routes, starting at `path`. */
export function renderPagesAt(path: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[path]}>
        <Toaster>
          <Routes>
            <Route path="contacts" element={<ContactsPage />} />
            <Route path="contacts/:id" element={<ContactPage />} />
            <Route path="organizations" element={<OrganizationsPage />} />
            <Route path="organizations/:id" element={<OrganizationPage />} />
          </Routes>
        </Toaster>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}
