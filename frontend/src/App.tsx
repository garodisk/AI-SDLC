import { Route, Routes } from 'react-router';
import { useStoredTheme } from './api/settings';
import { AppShell } from './components/AppShell';
import { PageHeader } from './components/PageHeader';
import { ContactPage } from './pages/contacts/ContactPage';
import { ContactsPage } from './pages/contacts/ContactsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { DealPage } from './pages/deals/DealPage';
import { DealsPage } from './pages/deals/DealsPage';
import { OrganizationPage } from './pages/organizations/OrganizationPage';
import { OrganizationsPage } from './pages/organizations/OrganizationsPage';
import { PipelinePage } from './pages/pipeline/PipelinePage';

function PageNotFound() {
  return (
    <>
      <PageHeader />
      <p className="empty">That page doesn't exist.</p>
    </>
  );
}

/** The routes from the spec, inside the app shell. */
export function App() {
  useStoredTheme();
  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={<DashboardPage />} />
        <Route path="pipeline" element={<PipelinePage />} />
        <Route path="deals" element={<DealsPage />} />
        <Route path="deals/:id" element={<DealPage />} />
        <Route path="contacts" element={<ContactsPage />} />
        <Route path="contacts/:id" element={<ContactPage />} />
        <Route path="organizations" element={<OrganizationsPage />} />
        <Route path="organizations/:id" element={<OrganizationPage />} />
        <Route path="*" element={<PageNotFound />} />
      </Route>
    </Routes>
  );
}
