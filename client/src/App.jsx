import { Suspense, lazy } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastContainer } from './components/common/ToastContainer';
import { AppLayout } from './components/layout/AppLayout';
import { PublicLayout } from './components/layout/PublicLayout';
import { AuthProvider } from './contexts/AuthContext';
import { SocketProvider } from './contexts/SocketContext';
import { ThemeProvider } from './contexts/ThemeContext';
import { ToastProvider } from './contexts/ToastContext';
import { ProtectedRoute } from './routes/ProtectedRoute';
import { ROLES } from './utils/constants';

const lazyNamed = (loader, name) =>
  lazy(() => loader().then((m) => ({ default: m[name] })));

const LandingPage = lazyNamed(() => import('./pages/public/LandingPage'), 'LandingPage');
const AboutPage = lazyNamed(() => import('./pages/public/AboutPage'), 'AboutPage');
const FeaturesPage = lazyNamed(() => import('./pages/public/FeaturesPage'), 'FeaturesPage');
const LoginPage = lazyNamed(() => import('./pages/auth/LoginPage'), 'LoginPage');
const RegisterPage = lazyNamed(() => import('./pages/auth/RegisterPage'), 'RegisterPage');
const ForgotPasswordPage = lazyNamed(() => import('./pages/auth/ForgotPasswordPage'), 'ForgotPasswordPage');

const NotificationsPage = lazyNamed(() => import('./pages/shared/NotificationsPage'), 'NotificationsPage');
const ProfilePage = lazyNamed(() => import('./pages/shared/ProfilePage'), 'ProfilePage');

const SuperAdminDashboard = lazyNamed(() => import('./pages/superadmin/SuperAdminDashboard'), 'SuperAdminDashboard');
const OrganizationsPage = lazyNamed(() => import('./pages/superadmin/OrganizationsPage'), 'OrganizationsPage');
const UsersManagementPage = lazyNamed(() => import('./pages/superadmin/UsersManagementPage'), 'UsersManagementPage');
const AuditLogsPage = lazyNamed(() => import('./pages/superadmin/AuditLogsPage'), 'AuditLogsPage');
const SystemSettingsPage = lazyNamed(() => import('./pages/superadmin/SystemSettingsPage'), 'SystemSettingsPage');

const OrgAdminDashboard = lazyNamed(() => import('./pages/admin/OrgAdminDashboard'), 'OrgAdminDashboard');
const OrgSettingsPage = lazyNamed(() => import('./pages/admin/OrgSettingsPage'), 'OrgSettingsPage');
const CommunityPage = lazyNamed(() => import('./pages/admin/CommunityPage'), 'CommunityPage');
const BuildingsPage = lazyNamed(() => import('./pages/admin/BuildingsPage'), 'BuildingsPage');
const HouseholdsPage = lazyNamed(() => import('./pages/admin/HouseholdsPage'), 'HouseholdsPage');
const WaterMetersPage = lazyNamed(() => import('./pages/admin/WaterMetersPage'), 'WaterMetersPage');
const MeterReadingsPage = lazyNamed(() => import('./pages/admin/MeterReadingsPage'), 'MeterReadingsPage');
const TanksPage = lazyNamed(() => import('./pages/admin/TanksPage'), 'TanksPage');
const DistributionPage = lazyNamed(() => import('./pages/admin/DistributionPage'), 'DistributionPage');
const TankerRequestsPage = lazyNamed(() => import('./pages/admin/TankerRequestsPage'), 'TankerRequestsPage');
const ShortagePage = lazyNamed(() => import('./pages/admin/ShortagePage'), 'ShortagePage');
const ConsumptionAnalyticsPage = lazyNamed(() => import('./pages/admin/ConsumptionAnalyticsPage'), 'ConsumptionAnalyticsPage');
const LeakageAlertsPage = lazyNamed(() => import('./pages/admin/LeakageAlertsPage'), 'LeakageAlertsPage');
const AnalyticsReportsPage = lazyNamed(() => import('./pages/admin/AnalyticsReportsPage'), 'AnalyticsReportsPage');
const ComplaintsPage = lazyNamed(() => import('./pages/admin/ComplaintsPage'), 'ComplaintsPage');
const BillingPaymentsPage = lazyNamed(() => import('./pages/admin/BillingPaymentsPage'), 'BillingPaymentsPage');
const SimulationEnginePage = lazyNamed(() => import('./pages/admin/SimulationEnginePage'), 'SimulationEnginePage');
const InfrastructureMapPage = lazyNamed(() => import('./pages/admin/InfrastructureMapPage'), 'InfrastructureMapPage');

const WaterManagerDashboard = lazyNamed(() => import('./pages/manager/WaterManagerDashboard'), 'WaterManagerDashboard');
const MaintenanceDashboard = lazyNamed(() => import('./pages/maintenance/MaintenanceDashboard'), 'MaintenanceDashboard');
const MaintenanceTasksPage = lazyNamed(() => import('./pages/maintenance/MaintenanceTasksPage'), 'MaintenanceTasksPage');
const ResidentDashboard = lazyNamed(() => import('./pages/resident/ResidentDashboard'), 'ResidentDashboard');
const ResidentHouseholdPage = lazyNamed(() => import('./pages/resident/ResidentHouseholdPage'), 'ResidentHouseholdPage');
const ResidentBillsPage = lazyNamed(() => import('./pages/resident/ResidentBillsPage'), 'ResidentBillsPage');

const PageLoader = () => (
  <div className="flex min-h-[40vh] items-center justify-center">
    <div className="h-8 w-8 animate-spin rounded-full border-4 border-sky-600 border-t-transparent" />
  </div>
);

export const App = () => (
  <ThemeProvider>
    <ToastProvider>
      <AuthProvider>
        <SocketProvider>
          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Public & Auth Routes */}
              <Route element={<PublicLayout />}>
                <Route path="/" element={<LandingPage />} />
                <Route path="/about" element={<AboutPage />} />
                <Route path="/features" element={<FeaturesPage />} />
                <Route path="/login" element={<LoginPage />} />
                <Route path="/register" element={<RegisterPage />} />
                <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              </Route>

              {/* Shared Authenticated Routes */}
              <Route element={<ProtectedRoute />}>
                <Route element={<AppLayout />}>
                  <Route path="/profile" element={<ProfilePage />} />
                  <Route path="/notifications" element={<NotificationsPage />} />
                </Route>
              </Route>

              {/* Super Admin Routes */}
              <Route element={<ProtectedRoute allowedRoles={[ROLES.SUPER_ADMIN]} />}>
                <Route element={<AppLayout />}>
                  <Route path="/super-admin" element={<SuperAdminDashboard />} />
                  <Route path="/super-admin/organizations" element={<OrganizationsPage />} />
                  <Route path="/super-admin/users" element={<UsersManagementPage />} />
                  <Route path="/super-admin/activity" element={<AuditLogsPage title="Platform Activity" />} />
                  <Route path="/super-admin/settings" element={<SystemSettingsPage />} />
                </Route>
              </Route>

              {/* Organization Admin Routes */}
              <Route element={<ProtectedRoute allowedRoles={[ROLES.ORG_ADMIN]} />}>
                <Route element={<AppLayout />}>
                  <Route path="/admin" element={<OrgAdminDashboard />} />
                  <Route path="/admin/community" element={<CommunityPage />} />
                  <Route path="/admin/buildings" element={<CommunityPage initialTab="buildings" />} />
                  <Route path="/admin/households" element={<CommunityPage initialTab="households" />} />
                  <Route path="/admin/maintenance-tasks" element={<MaintenanceTasksPage />} />
                  <Route path="/admin/staff" element={<UsersManagementPage staffMode />} />
                  <Route path="/admin/meters" element={<WaterMetersPage />} />
                  <Route path="/admin/readings" element={<MeterReadingsPage />} />
                  <Route path="/admin/tanks" element={<TanksPage />} />
                  <Route path="/admin/distribution" element={<DistributionPage />} />
                  <Route path="/admin/alerts" element={<LeakageAlertsPage />} />
                  <Route path="/admin/shortages" element={<ShortagePage />} />
                  <Route path="/admin/tankers" element={<TankerRequestsPage />} />
                  <Route path="/admin/complaints" element={<ComplaintsPage />} />
                  <Route path="/admin/billing" element={<BillingPaymentsPage />} />
                  <Route path="/admin/analytics" element={<AnalyticsReportsPage />} />
                  <Route path="/admin/map" element={<InfrastructureMapPage />} />
                  <Route path="/admin/simulation" element={<SimulationEnginePage />} />
                  <Route path="/admin/audit-logs" element={<AuditLogsPage title="Organization Audit Logs" />} />
                  <Route path="/admin/settings" element={<OrgSettingsPage />} />
                </Route>
              </Route>

              {/* Water Manager Routes */}
              <Route element={<ProtectedRoute allowedRoles={[ROLES.WATER_MANAGER]} />}>
                <Route element={<AppLayout />}>
                  <Route path="/manager" element={<WaterManagerDashboard />} />
                  <Route path="/manager/readings" element={<MeterReadingsPage />} />
                  <Route path="/manager/tanks" element={<TanksPage />} />
                  <Route path="/manager/distribution" element={<DistributionPage />} />
                  <Route path="/manager/alerts" element={<LeakageAlertsPage />} />
                  <Route path="/manager/shortages" element={<ShortagePage />} />
                  <Route path="/manager/tankers" element={<TankerRequestsPage />} />
                  <Route path="/manager/analytics" element={<AnalyticsReportsPage />} />
                  <Route path="/manager/map" element={<InfrastructureMapPage />} />
                </Route>
              </Route>

              {/* Maintenance Staff Routes */}
              <Route element={<ProtectedRoute allowedRoles={[ROLES.MAINTENANCE_STAFF]} />}>
                <Route element={<AppLayout />}>
                  <Route path="/maintenance" element={<MaintenanceDashboard />} />
                  <Route path="/maintenance/tasks" element={<MaintenanceTasksPage />} />
                  <Route path="/maintenance/complaints" element={<ComplaintsPage />} />
                  <Route path="/maintenance/completed" element={<MaintenanceTasksPage completedOnly />} />
                  <Route path="/maintenance/map" element={<InfrastructureMapPage />} />
                </Route>
              </Route>

              {/* Resident Routes */}
              <Route element={<ProtectedRoute allowedRoles={[ROLES.RESIDENT]} />}>
                <Route element={<AppLayout />}>
                  <Route path="/resident" element={<ResidentDashboard />} />
                  <Route path="/resident/household" element={<ResidentHouseholdPage />} />
                  <Route path="/resident/consumption" element={<ConsumptionAnalyticsPage residentMode />} />
                  <Route path="/resident/bills" element={<ResidentBillsPage />} />
                  <Route path="/resident/complaints" element={<ComplaintsPage />} />
                  <Route path="/resident/tankers" element={<TankerRequestsPage />} />
                </Route>
              </Route>

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </Suspense>
          <ToastContainer />
        </SocketProvider>
      </AuthProvider>
    </ToastProvider>
  </ThemeProvider>
);

export default App;
