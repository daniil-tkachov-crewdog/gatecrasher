import type { ReactNode } from 'react';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import type { UiPageId } from '@gatecrasher/scripts/contracts';
import { AppIndex, PageGuard } from '../lib/ui';
import { BlockPage } from '../features/site/Blocks';
import { AppLayout } from './AppLayout';
import { RequireAuth } from '../features/auth/RequireAuth';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { SignInPage } from '../features/auth/SignInPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { LogsPage } from '../features/logs/LogsPage';
import { BrowserPage } from '../features/browser/BrowserPage';
import { CvPage } from '../features/cv/CvPage';
import { DatabasePage } from '../features/database/DatabasePage';
import { AccountPage } from '../features/account/AccountPage';
import { ChangePasswordPage } from '../features/account/ChangePasswordPage';
import { PersonalInfoPage } from '../features/settings/components/PersonalInfoPage';
import { StoragePage } from '../features/settings/components/StoragePage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { ApplicationsSettings } from '../features/settings/components/ApplicationsSettings';
import { EmailConnectorSettings } from '../features/settings/components/EmailConnectorSettings';
import { AdminLayout } from '../features/admin/AdminLayout';
import { AdminDashboardPage, AdminSettingsPage, AdminUsersPage } from '../features/admin/AdminPages';
import { AdminWorkflowPage } from '../features/admin/AdminWorkflow';
import { AdminUiPage } from '../features/admin/ui/AdminUiPage';
import { AdminExtensionPage } from '../features/admin/AdminExtension';
import { ExtensionPage } from '../features/extension/ExtensionPage';

/** Every user page goes through PageGuard: hidden in Admin → UI = redirected away. */
const page = (id: UiPageId, element: ReactNode) => <PageGuard id={id}>{element}</PageGuard>;

export const router = createBrowserRouter([
  { path: '/', element: <BlockPage page="home" /> },
  { path: '/sign-in', element: <SignInPage /> },
  { path: '/reset-password', element: page('resetPassword', <ResetPasswordPage />) },
  { path: '/privacy', element: page('privacy', <BlockPage page="privacy" />) },
  { path: '/terms', element: page('terms', <BlockPage page="terms" />) },
  { path: '/contact', element: page('contact', <BlockPage page="contact" />) },
  { path: '/pricing', element: page('pricing', <BlockPage page="pricing" />) },
  {
    path: '/app',
    element: <RequireAuth><AppLayout /></RequireAuth>,
    children: [
      { index: true, element: <AppIndex /> },
      { path: 'dashboard', element: page('dashboard', <DashboardPage />) },
      { path: 'extension', element: page('extension', <ExtensionPage />) },
      { path: 'logs', element: page('logs', <LogsPage />) },
      { path: 'browser', element: page('browser', <BrowserPage />) },
      { path: 'cv', element: page('cv', <CvPage />) },
      { path: 'database', element: page('database', <DatabasePage />) },
      { path: 'account', element: page('account', <AccountPage />) },
      { path: 'account/password', element: page('changePassword', <ChangePasswordPage />) },
      { path: 'settings/personal', element: page('personal', <PersonalInfoPage />) },
      { path: 'settings/storage', element: page('storage', <StoragePage />) },
      { path: 'settings', element: page('settings', <SettingsPage />) },
      { path: 'settings/applications', element: page('applications', <ApplicationsSettings />) },
      { path: 'settings/email', element: page('email', <EmailConnectorSettings />) },
    ],
  },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', element: <AdminDashboardPage /> },
      { path: 'workflow', element: <AdminWorkflowPage /> },
      { path: 'extension', element: <AdminExtensionPage /> },
      { path: 'ui', element: <AdminUiPage /> },
      { path: 'users', element: <AdminUsersPage /> },
      { path: 'settings', element: <AdminSettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
