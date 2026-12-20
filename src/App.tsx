import { lazy, Suspense, useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import { AnimatePresence } from 'motion/react'
import { buttonVariants } from '@/components/ui/Button'
import { useAuth } from '@/store/auth'
import { can, type Permission } from '@/lib/permissions'
import { AppLayout } from '@/layouts/AppLayout'
import { AuthShell } from '@/components/auth/AuthLayout'
import { ApayLoader } from '@/components/shared/ApayLoader'
import { WorkspaceReveal } from '@/components/shared/WorkspaceReveal'
import { LoginPage } from '@/pages/LoginPage'
import { ForgotPasswordPage } from '@/pages/ForgotPasswordPage'
import { ResetPasswordPage } from '@/pages/ResetPasswordPage'
import { ChangePasswordPage } from '@/pages/ChangePasswordPage'
import { UpdateToast } from '@/components/pwa/UpdateToast'

const BOOT_SPLASH_MS = 3000

// Route-level code splitting: app modules load on demand
const DashboardPage = lazy(() => import('@/pages/DashboardPage').then((m) => ({ default: m.DashboardPage })))
const EmployeesPage = lazy(() => import('@/pages/EmployeesPage').then((m) => ({ default: m.EmployeesPage })))
const EmployeeDetailPage = lazy(() => import('@/pages/EmployeeDetailPage').then((m) => ({ default: m.EmployeeDetailPage })))
const AddEmployeePage = lazy(() => import('@/pages/AddEmployeePage').then((m) => ({ default: m.AddEmployeePage })))
const AttendancePage = lazy(() => import('@/pages/AttendancePage').then((m) => ({ default: m.AttendancePage })))
const RequestsPage = lazy(() => import('@/pages/RequestsPage').then((m) => ({ default: m.RequestsPage })))
const PeriodsPage = lazy(() => import('@/pages/PeriodsPage').then((m) => ({ default: m.PeriodsPage })))
const PeriodDetailPage = lazy(() => import('@/pages/PeriodDetailPage').then((m) => ({ default: m.PeriodDetailPage })))
const PayslipsPage = lazy(() => import('@/pages/PayslipsPage').then((m) => ({ default: m.PayslipsPage })))
const RecruitmentPage = lazy(() => import('@/pages/RecruitmentPage').then((m) => ({ default: m.RecruitmentPage })))
const SpecialPayPage = lazy(() => import('@/pages/SpecialPayPage').then((m) => ({ default: m.SpecialPayPage })))
const AdjustmentsPage = lazy(() => import('@/pages/AdjustmentsPage').then((m) => ({ default: m.AdjustmentsPage })))
const GovernmentPage = lazy(() => import('@/pages/GovernmentPage').then((m) => ({ default: m.GovernmentPage })))
const ReportsPage = lazy(() => import('@/pages/ReportsPage').then((m) => ({ default: m.ReportsPage })))
const AnnouncementsPage = lazy(() => import('@/pages/AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage })))
const FleetCrewPage = lazy(() => import('@/pages/FleetCrewPage').then((m) => ({ default: m.FleetCrewPage })))
const SettingsPage = lazy(() => import('@/pages/SettingsPage').then((m) => ({ default: m.SettingsPage })))

function RequireAuth() {
  const session = useAuth((s) => s.session)
  const location = useLocation()
  if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />
  // Signed in with a temporary password: nothing else opens until they choose their own (the API enforces it too)
  if (session.mustChangePassword) return <Navigate to="/change-password" replace />
  return <Outlet />
}

function Guard({ permission, children }: { permission: Permission; children: ReactNode }) {
  const role = useAuth((s) => s.session?.user.role)
  return can(role, permission) ? children : <NoAccess />
}

/** Root redirects straight into the app when signed in, or to the sign-in screen otherwise. */
function Home() {
  const session = useAuth((s) => s.session)
  return <Navigate to={session ? '/app' : '/login'} replace />
}

export default function App() {
  const [booting, setBooting] = useState(true)

  useEffect(() => {
    const t = window.setTimeout(() => setBooting(false), BOOT_SPLASH_MS)
    return () => clearTimeout(t)
  }, [])

  return (
    <>
      <AnimatePresence>
        {booting && <ApayLoader key="apay-boot-loader" fullscreen immediate message="Loading APAY" />}
      </AnimatePresence>
      <Suspense fallback={<ApayLoader fullscreen message="Loading APAY" />}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route element={<AuthShell ready={!booting} />}>
            <Route path="/login" element={<LoginPage />} />
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
            <Route path="/reset-password" element={<ResetPasswordPage />} />
            <Route path="/change-password" element={<ChangePasswordPage />} />
          </Route>
          <Route element={<RequireAuth />}>
            <Route path="/app" element={<AppLayout />}>
              <Route index element={<DashboardPage />} />
              <Route path="employees" element={<EmployeesPage />} />
              <Route
                path="employees/new"
                element={
                  <Guard permission="employees.manage">
                    <AddEmployeePage />
                  </Guard>
                }
              />
              <Route path="employees/:id" element={<EmployeeDetailPage />} />
              <Route path="attendance" element={<AttendancePage />} />
              <Route path="fleet" element={<FleetCrewPage />} />
              <Route path="requests" element={<RequestsPage />} />
              <Route path="recruitment" element={<RecruitmentPage />} />
              {/* Overtime and Leave Impact were merged into Requests */}
              <Route path="overtime" element={<Navigate to="/app/requests" replace />} />
              <Route path="leave-impact" element={<Navigate to="/app/requests" replace />} />
              <Route path="periods" element={<PeriodsPage />} />
              <Route path="periods/:id" element={<PeriodDetailPage />} />
              <Route path="payslips" element={<PayslipsPage />} />
              <Route path="adjustments" element={<AdjustmentsPage />} />
              <Route path="special-pay" element={<SpecialPayPage />} />
              <Route path="government" element={<GovernmentPage />} />
              <Route
                path="reports"
                element={
                  <Guard permission="reports.view">
                    <ReportsPage />
                  </Guard>
                }
              />
              <Route path="announcements" element={<AnnouncementsPage />} />
              <Route
                path="settings"
                element={
                  <Guard permission="settings.manage">
                    <SettingsPage />
                  </Guard>
                }
              />
            </Route>
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
      <WorkspaceReveal />
      <UpdateToast />
    </>
  )
}

function NoAccess() {
  return (
    <div className="flex min-h-[50dvh] flex-col items-center justify-center gap-3 text-center">
      <p className="text-5xl font-extrabold text-primary-100">403</p>
      <h1 className="text-xl font-bold">You don’t have access to this module</h1>
      <p className="text-sm text-muted">Ask a Payroll Admin if you need this permission.</p>
      <Link to="/app" className={buttonVariants({ size: 'sm' })}>
        Back to dashboard
      </Link>
    </div>
  )
}

function NotFound() {
  return (
    <div className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6 text-center">
      <p className="text-7xl font-extrabold text-primary-100">404</p>
      <h1 className="text-2xl font-bold">Page not found</h1>
      <Link to="/" className={buttonVariants()}>
        Go home
      </Link>
    </div>
  )
}
