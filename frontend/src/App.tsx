import { useQueryClient } from '@tanstack/react-query';
import { useEffect } from 'react';
import { Route, Routes } from 'react-router';
import { useStoredTheme } from './api/settings';
import { AppShell } from './components/AppShell';
import { PageHeader } from './components/PageHeader';
import { startSession, useSession } from './lib/session';
import { ContactPage } from './pages/contacts/ContactPage';
import { ContactsPage } from './pages/contacts/ContactsPage';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { DealPage } from './pages/deals/DealPage';
import { DealsPage } from './pages/deals/DealsPage';
import { OrganizationPage } from './pages/organizations/OrganizationPage';
import { OrganizationsPage } from './pages/organizations/OrganizationsPage';
import { PipelinePage } from './pages/pipeline/PipelinePage';
import { SignInPage } from './pages/sign-in/SignInPage';

function PageNotFound() {
  return (
    <>
      <PageHeader />
      <p className="empty">That page doesn't exist.</p>
    </>
  );
}

/** The routes from the spec, inside the app shell. Only a signed-in person gets here. */
function SignedInApp() {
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

/**
 * The sign-in screen at every address until someone is signed in, then the routes. While the
 * session is being found out, only the page background shows, so no one sees the sign-in screen
 * flash.
 */
export function App() {
  const status = useSession();
  const queryClient = useQueryClient();
  useEffect(() => startSession(), []);
  useEffect(() => {
    // What one person loaded must never show for the next person to sign in here.
    if (status === 'signed-out') queryClient.clear();
  }, [status, queryClient]);

  if (status === 'loading') return null;
  return status === 'signed-in' ? <SignedInApp /> : <SignInPage />;
}
