import { createBrowserRouter, Navigate } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { RequireAuth } from '../features/auth/RequireAuth';
import { LandingPage } from '../features/landing/LandingPage';
import { PrivacyPage } from '../features/legal/PrivacyPage';
import { TermsPage } from '../features/legal/TermsPage';
import { PricingPage } from '../features/pricing/PricingPage';
import { ResetPasswordPage } from '../features/auth/ResetPasswordPage';
import { ContactPage } from '../features/contact/ContactPage';
import { SignInPage } from '../features/auth/SignInPage';
import { DashboardPage } from '../features/dashboard/DashboardPage';
import { LogsPage } from '../features/logs/LogsPage';
import { BrowserPage } from '../features/browser/BrowserPage';
import { CvPage } from '../features/cv/CvPage';
import { CvCreationPage } from '../features/cv/CvCreationPage';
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

export const router = createBrowserRouter([
  { path: '/', element: <LandingPage /> },
  { path: '/sign-in', element: <SignInPage /> },
  { path: '/reset-password', element: <ResetPasswordPage /> },
  { path: '/privacy', element: <PrivacyPage /> },
  { path: '/terms', element: <TermsPage /> },
  { path: '/contact', element: <ContactPage /> },
  { path: '/pricing', element: <PricingPage /> },
  {
    path: '/app',
    element: <RequireAuth><AppLayout /></RequireAuth>,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', element: <DashboardPage /> },
      { path: 'logs', element: <LogsPage /> },
      { path: 'browser', element: <BrowserPage /> },
      { path: 'cv', element: <CvPage /> },
      { path: 'cv/creation', element: <CvCreationPage /> },
      { path: 'database', element: <DatabasePage /> },
      { path: 'account', element: <AccountPage /> },
      { path: 'account/password', element: <ChangePasswordPage /> },
      { path: 'settings/personal', element: <PersonalInfoPage /> },
      { path: 'settings/storage', element: <StoragePage /> },
      { path: 'settings', element: <SettingsPage /> },
      { path: 'settings/applications', element: <ApplicationsSettings /> },
      { path: 'settings/email', element: <EmailConnectorSettings /> },
    ],
  },
  {
    path: '/admin',
    element: <AdminLayout />,
    children: [
      { index: true, element: <Navigate to="dashboard" replace /> },
      { path: 'dashboard', element: <AdminDashboardPage /> },
      { path: 'workflow', element: <AdminWorkflowPage /> },
      { path: 'users', element: <AdminUsersPage /> },
      { path: 'settings', element: <AdminSettingsPage /> },
    ],
  },
  { path: '*', element: <Navigate to="/" replace /> },
]);
