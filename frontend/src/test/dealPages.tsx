// For testing the Deals page and a deal's page together: the pages inside their routes, and a
// small fake server that keeps the deals, so what is saved or deleted shows up when they reload.
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import type { Activity } from '../api/activities';
import type { Contact } from '../api/contacts';
import type { Deal, DealIn } from '../api/deals';
import type { Organization } from '../api/organizations';
import { Toaster } from '../components/Toaster';
import { isLate, isOpen, USUAL_PROBABILITY } from '../lib/stages';
import { DealPage } from '../pages/deals/DealPage';
import { DealsPage } from '../pages/deals/DealsPage';
import { deal } from './fixtures';
import { failure, type Routes as FakeRoutes } from './render';

const NOT_FOUND = "That deal doesn't exist.";

/** The day the fake server says it is, for the close date of a deal that is won or lost. */
export const TODAY = '2026-12-23';

function WhereWeAre() {
  const { pathname, search } = useLocation();
  return <output aria-label="Location">{pathname + search}</output>;
}

/** The app's deal routes, opened at `url`. "Location" shows the path and query we are at. */
export function renderDealPages(url: string) {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter initialEntries={[url]}>
        <Toaster>
          <Routes>
            <Route path="/deals" element={<DealsPage />} />
            <Route path="/deals/:id" element={<DealPage />} />
            <Route path="*" element={<p>Some other page</p>} />
          </Routes>
          <WhereWeAre />
        </Toaster>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

export function organization(fields: Partial<Organization> = {}): Organization {
  return {
    id: 1,
    name: 'Northwind Labs',
    website: null,
    industry: null,
    notes: null,
    contact_count: 0,
    open_deal_count: 0,
    open_value: 0,
    added_by: null,
    changed_by: null,
    created_at: '2026-12-01T09:00:00',
    updated_at: '2026-12-01T09:00:00',
    ...fields,
  };
}

export function contact(fields: Partial<Contact> = {}): Contact {
  return {
    id: 1,
    name: 'Maya Chen',
    organization_id: 1,
    organization_name: 'Northwind Labs',
    email: null,
    phone: null,
    job_title: null,
    status: 'lead',
    added_by: null,
    changed_by: null,
    created_at: '2026-12-01T09:00:00',
    updated_at: '2026-12-01T09:00:00',
    ...fields,
  };
}

/** What the server makes of a saved deal: the stage's usual probability, and today for a close. */
function afterSave(current: Deal, input: DealIn): Deal {
  const stageChanged = input.stage !== current.stage;
  const probability =
    input.probability ?? (stageChanged ? USUAL_PROBABILITY[input.stage] : current.probability);
  const closeDate = stageChanged && !isOpen(input.stage) ? TODAY : input.close_date;
  return {
    ...current,
    ...input,
    probability,
    close_date: closeDate,
    expected_revenue: (input.value * probability) / 100,
    is_late: isLate(input.stage, closeDate, TODAY),
  };
}

/**
 * The deal routes of the API, over `initial` deals. A saved or deleted deal shows in the
 * routes' next answers. Give each deal's timeline in `timelines`, by deal id.
 */
export function dealsServer(
  initial: Deal[],
  timelines: Record<number, Activity[]> = {},
): FakeRoutes {
  let deals = initial;
  let nextId = 900;
  const timelineOf = (id: number) => timelines[id] ?? [];
  const routes: FakeRoutes = {
    'GET /api/deals?filter=all': () => deals,
    'POST /api/deals': (body) => {
      const created = afterSave(deal({ id: nextId++ }), body as DealIn);
      deals = [...deals, created];
      return { ...created, timeline: [] };
    },
  };
  for (const { id } of initial) {
    const current = () => deals.find((candidate) => candidate.id === id);
    // Like the API, a deal that was deleted is a 404. A page still on screen may ask once more.
    routes[`GET /api/deals/${id}`] = () => {
      const found = current();
      return found ? { ...found, timeline: timelineOf(id) } : failure(404, NOT_FOUND);
    };
    routes[`PUT /api/deals/${id}`] = (body) => {
      const found = current();
      if (!found) return failure(404, NOT_FOUND);
      const saved = afterSave(found, body as DealIn);
      deals = deals.map((candidate) => (candidate.id === id ? saved : candidate));
      return { ...saved, timeline: timelineOf(id) };
    };
    routes[`DELETE /api/deals/${id}`] = () => {
      deals = deals.filter((candidate) => candidate.id !== id);
      return undefined;
    };
    routes[`GET /api/deals/${id}/delete-impact`] = () => ({
      contacts: 0,
      deals: 0,
      activities: timelineOf(id).length,
    });
  }
  return routes;
}
