// A small, believable company's worth of API answers, for tests that load whole pages.
import type { Contact, ContactDetail } from '../api/contacts';
import type { Dashboard } from '../api/dashboard';
import type { DealDetail } from '../api/deals';
import type { Organization, OrganizationDetail } from '../api/organizations';
import { activity, board, deal } from './fixtures';
import type { Routes } from './render';

export const quietDashboard: Dashboard = {
  today: '2026-12-23',
  headline: {
    revenue_this_month: 0,
    revenue_last_month: 0,
    open_count: 0,
    open_value: 0,
    expected_revenue: 0,
    late_count: 0,
    won_count: 0,
    lost_count: 0,
    win_rate: null,
  },
  months: [],
  by_stage: [],
  funnel: [],
  follow_ups: [],
  recent_activity: [],
};

const renewal = deal({ id: 3, name: 'Annual renewal', contact_id: 2, contact_name: 'Maya Chen' });

const mayaRow: Contact = {
  id: 2,
  name: 'Maya Chen',
  email: 'maya@northwind.example',
  phone: null,
  job_title: 'Head of Sales',
  status: 'qualified',
  organization_id: 1,
  organization_name: 'Northwind Labs',
  added_by: null,
  changed_by: null,
  created_at: '2026-12-01T09:00:00',
  updated_at: '2026-12-01T09:00:00',
};

const maya: ContactDetail = {
  ...mayaRow,
  deals: [renewal],
  timeline: [activity({ contact_id: 2, description: 'Called about the budget' })],
};

const northwindRow: Organization = {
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
  created_at: '2026-12-01T09:00:00',
  updated_at: '2026-12-01T09:00:00',
};

const northwind: OrganizationDetail = {
  ...northwindRow,
  contacts: [mayaRow],
  deals: [renewal],
};

const renewalPage: DealDetail = { ...renewal, timeline: [] };

/** Every page the app has, answered with the same company. */
export const APP_ROUTES: Routes = {
  'GET /api/dashboard': () => quietDashboard,
  'GET /api/pipeline': () => board([renewal]),
  'GET /api/deals?filter=all': () => [renewal],
  'GET /api/deals/3': () => renewalPage,
  'GET /api/contacts': () => [mayaRow],
  'GET /api/contacts/2': () => maya,
  'GET /api/organizations': () => [northwindRow],
  'GET /api/organizations/1': () => northwind,
  'GET /api/settings': () => ({ theme: 'light' }),
};
