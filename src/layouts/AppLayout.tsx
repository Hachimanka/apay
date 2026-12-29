import { Suspense, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import * as DM from '@radix-ui/react-dropdown-menu'
import { AnimatePresence, motion } from 'motion/react'
import { ChevronDown, ChevronLeft, Ellipsis, LogOut, Moon, ShieldCheck, Sun } from 'lucide-react'
import { Logo, LogoMark } from '@/components/brand/Logo'
import { ApayLoader } from '@/components/shared/ApayLoader'
import { useWorkspaceReveal } from '@/components/shared/WorkspaceReveal'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Breadcrumbs, Skeleton, type Crumb } from '@/components/ui/Misc'
import { InstallButton } from '@/components/pwa/InstallButton'
import { useAuth } from '@/store/auth'
import { applyTheme, toggleThemeFromElement, useTheme } from '@/store/theme'
import { useBreadcrumb } from '@/store/breadcrumb'
import { canAny, roleLabels } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { mobileTabs, navGroups, type NavItem } from './nav'
import { useRefreshPermissions } from '@/services/platform'
import { useLeaves, useOvertime, useRequests } from '@/services/queries'
import { useCompany } from '@/store/company'
import { CompanySwitcher } from './CompanySwitcher'

function usePendingRequestsCount() {
  const { data: leaves } = useLeaves()
  const { data: overtime } = useOvertime()
  const { data: requests } = useRequests()
  return useMemo(() => {
    const pendingLeaves = (leaves ?? []).filter((l) => l.status === 'pending').length
    const pendingOt = (overtime ?? []).filter((o) => !o.requestId && o.status === 'pending').length
    const pendingReqs = (requests ?? []).filter((r) => r.status === 'pending').length
    return pendingLeaves + pendingOt + pendingReqs
  }, [leaves, overtime, requests])
}

function useVisibleGroups() {
  const role = useAuth((s) => s.session?.user.role)
  useAuth((s) => s.session?.user.permissions) // re-render when access rights change
  return navGroups.map((g) => ({ ...g, items: g.items.filter((i) => !i.permission || canAny(role, i.permission)) })).filter((g) => g.items.length > 0)
}

export function AppLayout() {
  const location = useLocation()
  const company = useCompany((s) => s.company)
  const revealPhase = useWorkspaceReveal((s) => s.phase)
  useApplyTheme()
  useRefreshPermissions()
  return (
    // Sidebar runs the full height (logo on top); the top bar only spans the content column beside it. Same shell as AZONE.
    <div
      className={cn(
        'flex min-h-dvh bg-bg',
        revealPhase !== 'idle' && 'transition-transform duration-[850ms] ease-[cubic-bezier(0.16,1,0.3,1)] will-change-transform',
        revealPhase === 'loading' && 'scale-[0.955]',
        revealPhase === 'opening' && 'scale-100',
      )}
    >
      <Sidebar />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar />
        <main className="relative flex min-w-0 flex-1 flex-col px-3.5 pt-4 pb-24 sm:px-5 sm:pt-5 lg:px-5 lg:pt-5 lg:pb-8 xl:px-6">
          <motion.div
            // Switching company remounts every screen, so nothing of the previous company stays on screen
            key={`${company}:${location.pathname}`}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.2 }}
            className="flex w-full flex-1 flex-col"
          >
            <Suspense fallback={<ModuleSkeleton />}>
              <Outlet />
            </Suspense>
          </motion.div>
        </main>
      </div>
      <BottomNav />
    </div>
  )
}

const allNavItems = navGroups.flatMap((g) => g.items)

/** Dashboard › section (from the nav) › record name (supplied by detail pages via useDetailCrumb). Desktop top bar only, like AZONE. */
function PageBreadcrumbs() {
  const { pathname } = useLocation()
  const detail = useBreadcrumb((s) => s.detail)
  const path = pathname.replace(/\/+$/, '')
  const section = allNavItems.find((i) => !i.end && (path === i.to || path.startsWith(`${i.to}/`)))

  const items: Crumb[] = [{ label: 'Dashboard', to: '/app' }]
  if (section && path === section.to) items.push({ label: section.label })
  else if (section) items.push({ label: section.label, to: section.to }, { label: detail ?? '…' })
  return <Breadcrumbs items={items} className="hidden lg:block" />
}

const SIGNOUT_LOADING_MS = 5000

function Topbar() {
  const user = useAuth((s) => s.session?.user)
  const logout = useAuth((s) => s.logout)
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [confirmSignOut, setConfirmSignOut] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const signOutTimer = useRef<number | null>(null)

  useEffect(() => {
    return () => {
      if (signOutTimer.current !== null) window.clearTimeout(signOutTimer.current)
    }
  }, [])

  const handleConfirmSignOut = () => {
    if (signingOut) return
    setConfirmSignOut(false)
    setSigningOut(true)
    signOutTimer.current = window.setTimeout(() => {
      queryClient.clear()
      logout()
      navigate('/login', { replace: true })
    }, SIGNOUT_LOADING_MS)
  }

  return (
    <>
      <AnimatePresence>{signingOut && <ApayLoader key="apay-signout-loader" fullscreen message="Signing you out…" />}</AnimatePresence>

      <header className="safe-top sticky top-0 z-40 border-b border-line bg-surface/85 backdrop-blur-xl print:hidden">
        <div className="flex h-14 items-center justify-between px-3.5 sm:px-5 lg:h-[clamp(48px,6.5vh,66px)] lg:px-5 xl:px-6">
          {/* The logo lives in the sidebar on desktop; phones/tablets have no sidebar, so it stays here. */}
          <div className="flex items-center gap-1 lg:hidden">
            <Logo to="/app" className="origin-left scale-90" />
            <CompanySwitcher variant="compact" />
          </div>
          <PageBreadcrumbs />

          <div className="flex items-center gap-1 sm:gap-2.5">
            <InstallButton className="hidden md:inline-flex" />
            <ThemeToggle />
            {user && (
              <DM.Root>
                <DM.Trigger className="flex items-center gap-2.5 rounded-full p-1 transition hover:bg-primary-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100 sm:rounded-2xl sm:pr-2.5">
                  <Avatar name={user.name} className="size-8 text-xs ring-2" />
                  <span className="hidden text-left sm:block">
                    <span className="block text-[13px] leading-tight font-semibold text-navy">{user.name}</span>
                    <span className="block text-[11px] leading-tight text-muted">{roleLabels[user.role]}</span>
                  </span>
                  <ChevronDown className="hidden size-3.5 text-muted sm:block" />
                </DM.Trigger>
                <DM.Portal>
                  <DM.Content align="end" sideOffset={8} className="z-50 w-60 rounded-2xl border border-line bg-surface p-1.5 shadow-float">
                    <DM.Label className="px-3 py-2">
                      <span className="block text-sm font-semibold text-navy">{user.name}</span>
                      <span className="block text-xs text-muted">{user.email}</span>
                      <Badge size="sm" className="mt-2">
                        <ShieldCheck className="size-3" /> {roleLabels[user.role]}
                      </Badge>
                    </DM.Label>
                    <DM.Separator className="my-1 h-px bg-line" />
                    <DM.Item
                      onSelect={() => setConfirmSignOut(true)}
                      className="flex cursor-pointer items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium text-danger outline-none data-highlighted:bg-danger-50"
                    >
                      <LogOut className="size-4" /> Sign out
                    </DM.Item>
                  </DM.Content>
                </DM.Portal>
              </DM.Root>
            )}
          </div>
        </div>
      </header>

      <Dialog
        open={confirmSignOut}
        onOpenChange={setConfirmSignOut}
        title="Sign out of APAY?"
        description="You’ll need to sign in again with your HR account to access payroll."
      >
        <div className="flex items-center gap-3.5 rounded-2xl border border-line bg-bg/70 p-3.5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-danger-50 text-danger">
            <LogOut className="size-5" aria-hidden />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-navy">{user?.name}</p>
            <p className="truncate text-xs text-muted">{user?.email}</p>
          </div>
        </div>

        <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          <Button type="button" variant="outline" className="rounded-full sm:min-w-28" onClick={() => setConfirmSignOut(false)}>
            Cancel
          </Button>
          <Button
            type="button"
            onClick={handleConfirmSignOut}
            className="rounded-full bg-danger text-white shadow-[0_10px_24px_-10px_rgb(220_38_38/0.6)] hover:bg-danger/90 sm:min-w-32"
          >
            <LogOut className="size-4" aria-hidden />
            Sign out
          </Button>
        </div>
      </Dialog>
    </>
  )
}

function ModuleSkeleton() {
  return (
    <div className="space-y-3.5" aria-label="Loading module">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-2">
          <Skeleton className="h-3 w-20" />
          <Skeleton className="h-7 w-44" />
          <Skeleton className="h-3.5 w-72 max-w-full" />
        </div>
        <Skeleton className="h-9 w-32 rounded-xl" />
      </div>
      <Skeleton className="h-14 w-full rounded-2xl" />
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {Array.from({ length: 8 }, (_, i) => (
          <Skeleton key={i} className="h-36 w-full rounded-2xl" />
        ))}
      </div>
    </div>
  )
}

const COLLAPSED_KEY = 'apay-sidebar-collapsed'

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/**
 * Spreads the sidebar links to exactly fill the screen height: no scrollbar on short screens, no empty gap on tall ones.
 * Measures the nav's fixed content (icons, text, labels) and gives the leftover height to link padding and group gaps.
 */
const MIN_PAD = 1
const MAX_PAD = 14
function useFitPadding(itemCount: number, groupCount: number, collapsed: boolean) {
  const boxRef = useRef<HTMLDivElement>(null)
  const navRef = useRef<HTMLElement>(null)
  const [pad, setPad] = useState(5)
  // Each item has padding above and below; each gap between groups is 1.5× the padding
  const k = 2 * itemCount + 1.5 * Math.max(0, groupCount - 1)

  useLayoutEffect(() => {
    const box = boxRef.current
    const nav = navRef.current
    if (!box || !nav) return
    const fit = () => {
      const cs = getComputedStyle(box)
      const avail = box.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)
      const cur = Number(nav.dataset.pad)
      const fixed = nav.offsetHeight - cur * k
      const next = Math.floor(Math.max(MIN_PAD, Math.min(MAX_PAD, (avail - fixed) / k)) * 4) / 4
      if (Math.abs(next - cur) >= 0.25) setPad(next)
    }
    fit()
    const ro = new ResizeObserver(fit)
    ro.observe(box)
    ro.observe(nav)
    return () => ro.disconnect()
  }, [k, collapsed])

  return { boxRef, navRef, pad }
}

function Sidebar() {
  const groups = useVisibleGroups()
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const pendingRequests = usePendingRequestsCount()
  const fit = useFitPadding(groups.reduce((n, g) => n + g.items.length, 0), groups.length, collapsed)

  const toggle = () =>
    setCollapsed((c) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, c ? '0' : '1')
      } catch {
        // Storage unavailable (private mode); the toggle still works for this visit.
      }
      return !c
    })

  const user = useAuth((s) => s.session?.user)
  const company = useCompany((s) => s.company)

  return (
    <div
      className={cn(
        'relative z-50 hidden shrink-0 border-r border-line bg-surface transition-[width] duration-300 ease-out lg:block print:hidden',
        collapsed ? 'w-[72px]' : 'w-[228px] xl:w-[244px] 2xl:w-[260px]',
      )}
    >
      <aside className="sticky top-0 flex h-dvh flex-col">
        {/* Same height as the top bar so the logo row lines up with it */}
        <div className={cn('flex h-[clamp(48px,6.5vh,66px)] shrink-0 items-center', collapsed ? 'justify-center' : 'pl-5')}>
          {collapsed ? (
            <Link to="/app" aria-label="APay home" className="transition hover:scale-105">
              <LogoMark animate className="size-8" />
            </Link>
          ) : (
            <Logo to="/app" className="origin-left scale-[0.84] xl:scale-[0.9] 2xl:scale-95" />
          )}
        </div>

        {/* The company APAY is working in, with the switch menu */}
        <div className={cn('shrink-0 px-3 pt-1 pb-1', collapsed && 'flex justify-center px-2')}>
          <CompanySwitcher variant={collapsed ? 'collapsed' : 'sidebar'} />
        </div>

        <button
          type="button"
          onClick={toggle}
          aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          className="absolute top-[clamp(12px,calc(3.25vh-12px),21px)] -right-3 z-10 flex size-6 items-center justify-center rounded-full bg-gradient-to-br from-primary to-primary-700 text-white shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--color-primary)_70%,transparent)] ring-4 ring-bg transition hover:scale-110 focus:outline-none focus-visible:ring-primary-200"
        >
          <ChevronLeft className={cn('size-3.5 transition-transform duration-300', collapsed && 'rotate-180')} strokeWidth={2.5} />
        </button>

        {/* Fluid vertical rhythm adapts cleanly to any screen height without awkward gaps or scrollbars */}
        <div
          ref={fit.boxRef}
          className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto px-3 pt-3 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        >
          <nav ref={fit.navRef} data-pad={fit.pad} className="flex flex-col" style={{ gap: fit.pad * 1.5 }}>
            {groups.map((g, i) => (
              <div key={g.label}>
                {collapsed ? (
                  i > 0 && <div className="mx-auto mb-2 h-px w-7 bg-line" />
                ) : (
                  <p className="truncate px-3 pb-1 text-[10px] leading-none font-bold tracking-wider text-muted/70 uppercase 2xl:text-[11px]">
                    {g.label}
                  </p>
                )}
                <div>
                  {g.items.map((item) => (
                    <SideLink
                      key={item.to}
                      {...item}
                      collapsed={collapsed}
                      pad={fit.pad}
                      badge={item.to === '/app/requests' ? pendingRequests : 0}
                    />
                  ))}
                </div>
              </div>
            ))}
          </nav>
        </div>

        {/* Subtle pinned footer anchors the bottom of the sidebar cleanly on tall screens */}
        {user && (
          <div className={cn('mt-auto shrink-0 border-t border-line px-3 py-2', collapsed && 'flex justify-center px-2')}>
            {collapsed ? (
              <span
                title={`${user.name} · ${roleLabels[user.role]}`}
                className="flex size-8 items-center justify-center rounded-xl bg-primary-50 text-primary"
              >
                <ShieldCheck className="size-4" />
              </span>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-xl bg-bg/80 px-2.5 py-1.5">
                <div className="min-w-0">
                  <p className="truncate text-[11.5px] font-semibold text-navy">
                    {company ?? ''} · {roleLabels[user.role]} Workspace
                  </p>
                  <p className="truncate text-[10px] text-muted">Synced with AZONE</p>
                </div>
                <span className="size-2 shrink-0 rounded-full bg-success" title="Live connection" />
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}

function SideLink({ to, label, icon: Icon, end, collapsed, pad, badge = 0 }: NavItem & { collapsed?: boolean; pad: number; badge?: number }) {
  const title = collapsed ? (badge > 0 ? `${label} (${badge} pending)` : label) : undefined
  return (
    <NavLink
      to={to}
      end={end}
      title={title}
      aria-label={title}
      style={{ paddingBlock: pad }}
      className={({ isActive }) =>
        cn(
          'group flex items-center gap-2.5 rounded-lg text-[12.5px] leading-[17px] font-medium transition-[background-color,color,transform,box-shadow] duration-200 xl:text-[13px] xl:leading-[18px] 2xl:text-[13.5px] 2xl:leading-5',
          collapsed ? 'justify-center px-0' : 'px-3',
          isActive
            ? 'bg-primary text-white shadow-[0_6px_16px_-6px_color-mix(in_srgb,var(--color-primary)_60%,transparent)]'
            : cn('text-ink hover:bg-primary-50 hover:text-primary', !collapsed && 'hover:translate-x-0.5'),
        )
      }
    >
      {({ isActive }) => (
        <>
          <span className="relative shrink-0">
            <Icon className="size-4 shrink-0 2xl:size-[17px]" />
            {collapsed && badge > 0 && (
              <span className="absolute -top-1 -right-1.5 flex h-3.5 min-w-3.5 items-center justify-center rounded-full bg-warning px-0.5 text-[9px] leading-none font-bold text-white ring-2 ring-surface tabular-nums dark:text-slate-950">
                {badge > 9 ? '9+' : badge}
              </span>
            )}
          </span>
          {!collapsed && <span className="min-w-0 flex-1 truncate">{label}</span>}
          {!collapsed && badge > 0 && (
            <span
              className={cn(
                'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums',
                isActive ? 'bg-white/25 text-white' : 'bg-warning text-white dark:text-slate-950',
              )}
            >
              {badge > 99 ? '99+' : badge}
            </span>
          )}
        </>
      )}
    </NavLink>
  )
}

function BottomNav() {
  const [moreOpen, setMoreOpen] = useState(false)
  const location = useLocation()
  const groups = useVisibleGroups()
  const pendingRequests = usePendingRequestsCount()
  const inMore = !mobileTabs.some((t) => (t.end ? location.pathname === t.to : location.pathname.startsWith(t.to)))

  return (
    <>
      <nav className="safe-bottom fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 backdrop-blur-xl lg:hidden print:hidden">
        <div className="mx-auto grid h-16 max-w-md grid-cols-4">
          {mobileTabs.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cn('flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition', isActive ? 'text-primary' : 'text-muted')
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
          <button
            onClick={() => setMoreOpen(true)}
            className={cn('flex flex-col items-center justify-center gap-1 text-[11px] font-semibold', inMore ? 'text-primary' : 'text-muted')}
          >
            <span className="relative">
              <Ellipsis className="size-5" />
              {pendingRequests > 0 && (
                <span className="absolute -top-1 -right-2 flex h-4 min-w-4 items-center justify-center rounded-full bg-warning px-1 text-[9px] leading-none font-bold text-white tabular-nums dark:text-slate-950">
                  {pendingRequests > 99 ? '99+' : pendingRequests}
                </span>
              )}
            </span>
            More
          </button>
        </div>
      </nav>

      <Dialog open={moreOpen} onOpenChange={setMoreOpen} title="All modules">
        <div className="space-y-5">
          {groups.map((g) => (
            <div key={g.label}>
              <p className="mb-2 text-[11px] font-bold tracking-wider text-muted uppercase">{g.label}</p>
              <div className="grid grid-cols-3 gap-2">
                {g.items.map(({ to, label, icon: Icon }) => {
                  const badge = to === '/app/requests' ? pendingRequests : 0
                  return (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setMoreOpen(false)}
                      className="card card-hover relative flex flex-col items-center gap-2 p-3 text-center text-[11px] font-semibold text-navy"
                    >
                      {badge > 0 && (
                        <span className="absolute top-2 right-2 rounded-full bg-warning px-1.5 py-0.5 text-[10px] leading-none font-bold text-white tabular-nums dark:text-slate-950">
                          {badge > 99 ? '99+' : badge}
                        </span>
                      )}
                      <span className="flex size-9 items-center justify-center rounded-full bg-primary-50 text-primary">
                        <Icon className="size-4" />
                      </span>
                      {label}
                    </Link>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
        <InstallButton variant="soft" size="md" className="mt-5 w-full" label="Install APAY on this device" />
      </Dialog>
    </>
  )
}

/** Keep `html.dark` in sync with the persisted theme preference. */
function useApplyTheme() {
  const theme = useTheme((s) => s.theme)
  useEffect(() => {
    applyTheme(theme, true)
  }, [theme])
}

function ThemeToggle() {
  const theme = useTheme((s) => s.theme)
  const dark = theme === 'dark'
  const icon = 'absolute inset-0 m-auto size-[18px] transition-all duration-300 ease-out'

  return (
    <button
      type="button"
      onClick={(e) => toggleThemeFromElement(e.currentTarget)}
      aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      className="relative size-9 shrink-0 rounded-full text-ink transition-colors hover:bg-primary-50 hover:text-primary focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
    >
      <Sun
        className={cn(icon, 'text-amber-400', dark ? 'rotate-0 scale-100 opacity-100' : '-rotate-90 scale-50 opacity-0')}
        aria-hidden="true"
      />
      <Moon
        className={cn(icon, dark ? 'rotate-90 scale-50 opacity-0' : 'rotate-0 scale-100 opacity-100')}
        aria-hidden="true"
      />
    </button>
  )
}
