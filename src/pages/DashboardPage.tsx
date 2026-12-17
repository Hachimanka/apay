import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { motion } from 'motion/react'
import { formatDistanceToNowStrict } from 'date-fns'
import {
  AlertCircle,
  ArrowRight,
  BadgeAlert,
  Banknote,
  Building2,
  CalendarRange,
  ChartColumn,
  CheckCircle2,
  Clock,
  FileText,
  History,
  Inbox,
  Landmark,
  Plane,
  TrendingDown,
  TrendingUp,
  Users,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { buttonVariants } from '@/components/ui/Button'
import { Skeleton } from '@/components/ui/Misc'
import { PesoBarChart } from '@/components/charts/Charts'
import { PeriodStatusBadge } from '@/components/shared/StatusBadges'
import { PayrollStepper } from '@/components/shared/PayrollStepper'
import {
  useAudit,
  useEmployees,
  useLeaves,
  useLicenses,
  useOvertime,
  usePayrollLines,
  usePeriods,
  useRequests,
} from '@/services/queries'
import { useAuth } from '@/store/auth'
import { formatDate, formatPeso, greeting } from '@/lib/format'
import { roleLabels } from '@/lib/permissions'
import { sum } from '@/lib/payroll'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'

const rise = {
  hidden: { opacity: 0, y: 12 },
  show: (i: number) => ({ opacity: 1, y: 0, transition: { delay: i * 0.05, duration: 0.3 } }),
}

const DEPT_DOTS = ['bg-primary', 'bg-emerald-500', 'bg-violet-500', 'bg-amber-500', 'bg-rose-500', 'bg-sky-500']

function daysBetweenIso(fromIso: string, toIso: string) {
  const [fy, fm, fd] = fromIso.split('-').map(Number)
  const [ty, tm, td] = toIso.split('-').map(Number)
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / 86_400_000)
}

function titleCase(s: string) {
  return s
    .replaceAll('_', ' ')
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ')
}

type PendingItem = {
  id: string
  employeeName: string
  department: string
  badge: string
  badgeCls: string
  detail: string
  icon: LucideIcon
}

export function DashboardPage() {
  const user = useAuth((s) => s.session?.user)
  const periods = usePeriods()
  const employees = useEmployees()
  const overtime = useOvertime()
  const leaves = useLeaves()
  const requests = useRequests()
  const audit = useAudit()

  const today = useMemo(() => manilaToday(), [])
  const current = periods.data?.find((p) => p.status !== 'released')
  const releasedPeriods = useMemo(() => (periods.data ?? []).filter((p) => p.status === 'released'), [periods.data])
  const lastReleased = releasedPeriods[0]
  const prevReleased = releasedPeriods[1]
  const lines = usePayrollLines(lastReleased?.id ?? '')

  // Period-over-period delta for last released net payroll
  const netDeltaPct = useMemo(() => {
    if (!lastReleased || !prevReleased) return null
    const prev = Number(prevReleased.net)
    if (prev <= 0) return null
    return Math.round(((Number(lastReleased.net) - prev) / prev) * 1000) / 10
  }, [lastReleased, prevReleased])

  // Active workforce stats
  const workforce = useMemo(() => {
    if (!employees.data) return null
    const activeList = employees.data.filter((e) => e.status !== 'resigned')
    const onLeave = activeList.filter((e) => e.status === 'on_leave').length
    const deptCount = new Set(activeList.map((e) => e.department).filter(Boolean)).size
    return { active: activeList.length, onLeave, deptCount }
  }, [employees.data])

  // Pending inbox breakdown & live preview items
  const inbox = useMemo(() => {
    if (!overtime.data || !leaves.data || !requests.data) return null
    const pendingLeaves = leaves.data.filter((l) => l.status === 'pending')
    const pendingOt = overtime.data.filter((o) => o.status === 'pending' && !o.requestId)
    const pendingReqs = requests.data.filter((r) => r.status === 'pending')
    const total = pendingLeaves.length + pendingOt.length + pendingReqs.length

    const parts: string[] = []
    if (pendingLeaves.length) parts.push(`${pendingLeaves.length} leave${pendingLeaves.length === 1 ? '' : 's'}`)
    if (pendingOt.length) parts.push(`${pendingOt.length} OT`)
    if (pendingReqs.length) parts.push(`${pendingReqs.length} other`)

    const items: PendingItem[] = [
      ...pendingLeaves.map((l) => ({
        id: `lv-${l.id}`,
        employeeName: l.employeeName,
        department: l.department,
        badge: `${titleCase(l.type)} leave`,
        badgeCls: 'bg-primary-50 text-primary',
        detail: `${l.days}d · ${formatDate(l.start)}${l.end !== l.start ? ` – ${formatDate(l.end)}` : ''}`,
        icon: Plane,
      })),
      ...pendingOt.map((o) => ({
        id: `ot-${o.id}`,
        employeeName: o.employeeName,
        department: o.department,
        badge: 'Overtime',
        badgeCls: 'bg-warning-50 text-warning',
        detail: `${o.hours}h · ${formatDate(o.date)}`,
        icon: Clock,
      })),
      ...pendingReqs.map((r) => ({
        id: `rq-${r.id}`,
        employeeName: r.employeeName,
        department: r.department,
        badge: titleCase(r.kind),
        badgeCls: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
        detail: r.title,
        icon: FileText,
      })),
    ]

    return { total, subtitle: parts.length ? parts.join(' · ') : 'All caught up', items }
  }, [overtime.data, leaves.data, requests.data])

  // Stacked payroll trend across released cut-offs
  const trend = useMemo(
    () =>
      [...releasedPeriods].reverse().map((p) => ({
        period: p.label.replace(/, \d{4}$/, ''),
        net: Number(p.net),
        deductions: Math.max(0, Math.round((Number(p.gross) - Number(p.net)) * 100) / 100),
        employer: Number(p.employerContributions),
      })),
    [releasedPeriods],
  )

  const ytdNet = useMemo(() => sum(releasedPeriods.map((p) => p.net)), [releasedPeriods])

  // Gross pay by department with headcount & share
  const byDept = useMemo(() => {
    const map = new Map<string, { gross: string[]; heads: number }>()
    for (const l of lines.data ?? []) {
      const d = l.department || 'Other'
      const cur = map.get(d) ?? { gross: [], heads: 0 }
      cur.gross.push(l.grossPay)
      cur.heads += 1
      map.set(d, cur)
    }
    const list = [...map.entries()]
      .map(([department, d]) => ({ department, gross: Number(sum(d.gross)), heads: d.heads }))
      .sort((a, b) => b.gross - a.gross)
    const totalGross = list.reduce((s, x) => s + x.gross, 0)
    return list.map((x) => ({
      ...x,
      share: totalGross > 0 ? Math.round((x.gross / totalGross) * 1000) / 10 : 0,
    }))
  }, [lines.data])

  const govTotal = useMemo(
    () => (lines.data ? sum(lines.data.flatMap((l) => [l.sss, l.philhealth, l.pagibig, l.withholdingTax])) : null),
    [lines.data],
  )

  const daysToPayDate = current?.payDate ? daysBetweenIso(today, current.payDate) : null
  const maxDeptGross = Math.max(...byDept.map((d) => d.gross), 1)

  return (
    <div className="space-y-5">
      {/* Executive Greeting Header + Quick Actions */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">
            {greeting()} · {formatDate(today, 'EEEE, MMMM d, yyyy')}
          </p>
          <div className="mt-1 flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-extrabold tracking-tight text-navy sm:text-[28px]">{user?.name}</h1>
            {user && (
              <span className="rounded-full bg-primary-50 px-2.5 py-0.5 text-[11px] font-bold text-primary">
                {roleLabels[user.role]}
              </span>
            )}
          </div>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
            Payroll operations, workforce snapshot, and items waiting for your review.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {inbox && inbox.total > 0 && (
            <Link
              to="/app/requests"
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-warning/35 bg-warning-50/75 px-3.5 text-xs font-bold text-warning transition hover:border-warning hover:bg-warning-50"
            >
              <Inbox className="size-3.5" />
              <span>Review requests</span>
              <span className="rounded-full bg-warning px-1.5 py-0.25 text-[10px] font-extrabold text-white tabular-nums">
                {inbox.total}
              </span>
            </Link>
          )}

          {current && (
            <Link to={`/app/periods/${current.id}`} className={cn(buttonVariants({ size: 'sm' }), 'h-10 px-4 text-xs')}>
              <CalendarRange className="size-4" /> Open {current.label}
            </Link>
          )}
        </div>
      </div>

      <LicenseAlert />

      {/* 4 Semantic Executive KPI Cards */}
      <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-4">
        {/* Card 1: Last Net Payroll */}
        <motion.div custom={0} variants={rise} initial="hidden" animate="show">
          <Link
            to="/app/periods"
            className="group card flex h-full flex-col justify-between p-4.5 transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <Banknote className="size-4.5" />
              </span>
              {netDeltaPct !== null && Math.abs(netDeltaPct) >= 0.1 && (
                <span
                  className={cn(
                    'inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums',
                    netDeltaPct > 0 ? 'bg-primary-50 text-primary' : 'bg-success-50 text-success',
                  )}
                >
                  {netDeltaPct > 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                  {netDeltaPct > 0 ? `+${netDeltaPct}%` : `${netDeltaPct}%`}
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="text-xs font-semibold text-muted">Last net payroll</p>
              <div className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy tabular-nums">
                {lastReleased ? formatPeso(lastReleased.net) : <Skeleton className="mt-1 h-7 w-28" />}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] text-muted">
              <span className="truncate">{lastReleased?.label ?? 'No released cut-off yet'}</span>
              <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
          </Link>
        </motion.div>

        {/* Card 2: Active Employees */}
        <motion.div custom={1} variants={rise} initial="hidden" animate="show">
          <Link
            to="/app/employees"
            className="group card flex h-full flex-col justify-between p-4.5 transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-success-50 text-success">
                <Users className="size-4.5" />
              </span>
              {workforce && workforce.onLeave > 0 && (
                <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[10.5px] font-bold text-warning tabular-nums">
                  {workforce.onLeave} on leave
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="text-xs font-semibold text-muted">Active employees</p>
              <div className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy tabular-nums">
                {workforce ? workforce.active : <Skeleton className="mt-1 h-7 w-16" />}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] text-muted">
              <span className="truncate">
                {workforce ? `${workforce.deptCount} departments on payroll` : 'Loading workforce…'}
              </span>
              <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
          </Link>
        </motion.div>

        {/* Card 3: Gov't & Tax Withheld */}
        <motion.div custom={2} variants={rise} initial="hidden" animate="show">
          <Link
            to="/app/government"
            className="group card flex h-full flex-col justify-between p-4.5 transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md"
          >
            <div className="flex items-center justify-between gap-2">
              <span className="flex size-9 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
                <Landmark className="size-4.5" />
              </span>
              <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-bold tracking-wide text-muted uppercase">
                Statutory
              </span>
            </div>
            <div className="mt-3">
              <p className="text-xs font-semibold text-muted">Gov’t &amp; tax withheld</p>
              <div className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy tabular-nums">
                {govTotal ? formatPeso(govTotal) : <Skeleton className="mt-1 h-7 w-28" />}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] text-muted">
              <span className="truncate">SSS · PhilHealth · Pag-IBIG · Tax</span>
              <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
          </Link>
        </motion.div>

        {/* Card 4: Pending Requests */}
        <motion.div custom={3} variants={rise} initial="hidden" animate="show">
          <Link
            to="/app/requests"
            className={cn(
              'group card flex h-full flex-col justify-between p-4.5 transition hover:-translate-y-0.5 hover:shadow-md',
              inbox && inbox.total > 0 ? 'border-warning/35 hover:border-warning' : 'hover:border-primary/45',
            )}
          >
            <div className="flex items-center justify-between gap-2">
              <span
                className={cn(
                  'flex size-9 items-center justify-center rounded-xl',
                  inbox && inbox.total > 0 ? 'bg-warning-50 text-warning' : 'bg-success-50 text-success',
                )}
              >
                <Inbox className="size-4.5" />
              </span>
              {inbox && (
                <span
                  className={cn(
                    'rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                    inbox.total > 0 ? 'bg-warning-50 text-warning' : 'bg-success-50 text-success',
                  )}
                >
                  {inbox.total > 0 ? 'Action needed' : 'Clear'}
                </span>
              )}
            </div>
            <div className="mt-3">
              <p className="text-xs font-semibold text-muted">Pending requests</p>
              <div className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy tabular-nums">
                {inbox ? inbox.total : <Skeleton className="mt-1 h-7 w-12" />}
              </div>
            </div>
            <div className="mt-3 flex items-center justify-between border-t border-line pt-2.5 text-[11.5px] text-muted">
              <span className="truncate">{inbox ? inbox.subtitle : 'Checking AZONE inbox…'}</span>
              <ArrowRight className="size-3.5 shrink-0 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
            </div>
          </Link>
        </motion.div>
      </div>

      {/* Current Cut-Off Command Card */}
      <motion.div custom={4} variants={rise} initial="hidden" animate="show">
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8.5 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <CalendarRange className="size-4" />
              </span>
              <div>
                <h2 className="text-[14.5px] font-extrabold text-navy">
                  {current ? `Current cut-off · ${current.label}` : 'Current cut-off'}
                </h2>
                {current && (
                  <p className="text-[11.5px] text-muted">
                    Pay date <b className="font-semibold text-ink">{formatDate(current.payDate, 'MMMM d, yyyy')}</b>
                    {current.headcount ? ` · ${current.headcount} employees computed` : ' · Ready to collect attendance & compute'}
                  </p>
                )}
              </div>
            </div>

            {current && (
              <div className="flex items-center gap-2">
                {daysToPayDate !== null && (
                  <span
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold tabular-nums',
                      daysToPayDate < 0
                        ? 'bg-danger-50 text-danger'
                        : daysToPayDate <= 3
                          ? 'bg-warning-50 text-warning'
                          : 'bg-bg text-muted',
                    )}
                  >
                    <Clock className="size-3" />
                    {daysToPayDate === 0
                      ? 'Pay day today'
                      : daysToPayDate > 0
                        ? `${daysToPayDate}d until pay day`
                        : `${Math.abs(daysToPayDate)}d past pay date`}
                  </span>
                )}
                <PeriodStatusBadge status={current.status} />
              </div>
            )}
          </div>

          {current ? (
            <>
              <div className="px-5 py-5 sm:px-6">
                <PayrollStepper status={current.status} />
              </div>

              <div className="flex flex-col gap-2.5 border-t border-line bg-bg/45 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
                  {current.headcount > 0 ? (
                    <span className="tabular-nums">
                      Computed net: <b className="font-bold text-navy">{formatPeso(current.net)}</b>
                    </span>
                  ) : (
                    <span>No payslips computed yet for this cut-off.</span>
                  )}
                  {inbox && inbox.total > 0 && (
                    <Link
                      to="/app/requests"
                      className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2.5 py-0.5 text-[11px] font-semibold text-warning hover:underline"
                    >
                      <AlertCircle className="size-3" />
                      {inbox.total} pending request{inbox.total === 1 ? '' : 's'} to review
                    </Link>
                  )}
                </div>

                <Link
                  to={`/app/periods/${current.id}`}
                  className="group inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
                >
                  <span>Continue processing</span>
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>
              </div>
            </>
          ) : (
            <div className="p-5">
              <Skeleton className="h-20" />
            </div>
          )}
        </div>
      </motion.div>

      {/* Analytics Row: Payroll Trend + Department Cost Breakdown */}
      <div className="grid gap-5 xl:grid-cols-12">
        <motion.div custom={5} variants={rise} initial="hidden" animate="show" className="xl:col-span-7">
          <div className="card flex h-full flex-col overflow-hidden">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                  <ChartColumn className="size-4" />
                </span>
                <div>
                  <h2 className="text-[14px] font-extrabold text-navy">Payroll cost per cut-off</h2>
                  <p className="text-[11px] text-muted tabular-nums">
                    {releasedPeriods.length} released cut-offs · YTD net {formatPeso(ytdNet)}
                  </p>
                </div>
              </div>
              <Link to="/app/reports" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                Reports <ArrowRight className="size-3.5" />
              </Link>
            </div>
            <div className="flex-1 p-4 sm:p-5">
              {periods.isLoading ? (
                <Skeleton className="h-60" />
              ) : (
                <PesoBarChart
                  data={trend}
                  xKey="period"
                  height={240}
                  series={[
                    { key: 'net', name: 'Net pay' },
                    { key: 'deductions', name: 'Tax & deductions' },
                    { key: 'employer', name: 'Employer contrib' },
                  ]}
                />
              )}
            </div>
          </div>
        </motion.div>

        <motion.div custom={6} variants={rise} initial="hidden" animate="show" className="xl:col-span-5">
          <div className="card flex h-full flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
                  <Building2 className="size-4" />
                </span>
                <div>
                  <h2 className="text-[14px] font-extrabold text-navy">Gross pay by department</h2>
                  <p className="text-[11px] text-muted">{lastReleased?.label ?? 'Latest released cut-off'}</p>
                </div>
              </div>
              <Link to="/app/reports" className="text-xs font-semibold text-primary hover:underline">
                Cost center
              </Link>
            </div>

            <div className="flex-1 p-4 sm:p-5">
              {lines.isLoading ? (
                <div className="space-y-3">
                  {Array.from({ length: 5 }, (_, i) => (
                    <Skeleton key={i} className="h-9 w-full" />
                  ))}
                </div>
              ) : !byDept.length ? (
                <p className="py-10 text-center text-xs text-muted">No released payroll lines yet.</p>
              ) : (
                <ul className="space-y-3">
                  {byDept.map((d, idx) => {
                    const widthPct = Math.max(6, Math.round((d.gross / maxDeptGross) * 100))
                    const dotCls = DEPT_DOTS[idx % DEPT_DOTS.length]
                    return (
                      <li key={d.department} className="space-y-1">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="flex min-w-0 items-center gap-2 font-semibold text-navy">
                            <span className={cn('size-2 shrink-0 rounded-full', dotCls)} />
                            <span className="truncate">{d.department}</span>
                            <span className="shrink-0 font-normal text-muted tabular-nums">({d.heads})</span>
                          </span>
                          <span className="shrink-0 tabular-nums">
                            <b className="font-bold text-navy">{formatPeso(d.gross.toFixed(2))}</b>
                            <span className="ml-1 text-[11px] text-muted">({d.share}%)</span>
                          </span>
                        </div>
                        <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
                          <div className={cn('h-full rounded-full', dotCls)} style={{ width: `${widthPct}%` }} />
                        </div>
                      </li>
                    )
                  })}
                </ul>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {/* Bottom Operational Row: Waiting for HR Inbox + Recent Activity */}
      <div className="grid gap-5 xl:grid-cols-12">
        {/* Left: Waiting for HR */}
        <motion.div custom={7} variants={rise} initial="hidden" animate="show" className="xl:col-span-6">
          <div className="card flex h-full flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span
                  className={cn(
                    'flex size-8 shrink-0 items-center justify-center rounded-xl',
                    inbox && inbox.total > 0 ? 'bg-warning-50 text-warning' : 'bg-success-50 text-success',
                  )}
                >
                  <Inbox className="size-4" />
                </span>
                <div>
                  <h2 className="text-[14px] font-extrabold text-navy">Waiting for HR</h2>
                  <p className="text-[11px] text-muted">Pending AZONE leaves, overtime, and employee requests</p>
                </div>
              </div>
              <Link to="/app/requests" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                Open inbox <ArrowRight className="size-3.5" />
              </Link>
            </div>

            {!inbox ? (
              <div className="space-y-2.5 p-5">
                {Array.from({ length: 4 }, (_, i) => (
                  <Skeleton key={i} className="h-11 w-full" />
                ))}
              </div>
            ) : inbox.items.length === 0 ? (
              <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <span className="flex size-10 items-center justify-center rounded-2xl bg-success-50 text-success">
                  <CheckCircle2 className="size-5" />
                </span>
                <p className="mt-2.5 text-sm font-bold text-navy">Inbox is clear</p>
                <p className="mt-0.5 text-xs text-muted">No pending leave, overtime, or employee requests waiting.</p>
              </div>
            ) : (
              <ul className="divide-y divide-line">
                {inbox.items.slice(0, 5).map((item) => {
                  const Icon = item.icon
                  return (
                    <li key={item.id}>
                      <Link
                        to="/app/requests"
                        className="flex items-center justify-between gap-3 px-5 py-3 transition hover:bg-primary-50/30"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={item.employeeName} className="size-8 shrink-0 text-[10.5px] ring-2" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-bold text-navy">{item.employeeName}</p>
                            <p className="truncate text-[11.5px] text-muted">{item.detail}</p>
                          </div>
                        </div>
                        <span
                          className={cn(
                            'inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                            item.badgeCls,
                          )}
                        >
                          <Icon className="size-3" />
                          {item.badge}
                        </span>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </motion.div>

        {/* Right: Recent Activity */}
        <motion.div custom={8} variants={rise} initial="hidden" animate="show" className="xl:col-span-6">
          <div className="card flex h-full flex-col overflow-hidden">
            <div className="flex items-center justify-between gap-2 border-b border-line px-5 py-3.5">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                  <History className="size-4" />
                </span>
                <div>
                  <h2 className="text-[14px] font-extrabold text-navy">Recent activity</h2>
                  <p className="text-[11px] text-muted">Latest payroll, HR, and settings updates</p>
                </div>
              </div>
              <Link to="/app/settings" className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline">
                Audit trail <ArrowRight className="size-3.5" />
              </Link>
            </div>

            {audit.isLoading ? (
              <div className="space-y-2.5 p-5">
                {Array.from({ length: 5 }, (_, i) => (
                  <Skeleton key={i} className="h-10 w-full" />
                ))}
              </div>
            ) : !audit.data?.length ? (
              <p className="p-8 text-center text-xs text-muted">No recent activity recorded yet.</p>
            ) : (
              <ul className="divide-y divide-line">
                {audit.data.slice(0, 5).map((a) => {
                  const isDanger = /delet|remov|deactivat|void|reject/i.test(a.action)
                  const isSuccess = /publish|approv|releas|add|creat/i.test(a.action)
                  return (
                    <li key={a.id} className="flex items-center justify-between gap-3 px-5 py-3">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={a.actor} className="size-7.5 shrink-0 text-[10px] ring-2" />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5 text-xs">
                            <span className="font-bold text-navy">{a.actor}</span>
                            <span
                              className={cn(
                                'rounded-md px-1.5 py-0.25 text-[10.5px] font-semibold',
                                isDanger
                                  ? 'bg-danger-50 text-danger'
                                  : isSuccess
                                    ? 'bg-success-50 text-success'
                                    : 'bg-bg text-ink',
                              )}
                            >
                              {a.action}
                            </span>
                          </div>
                          {a.target && <p className="mt-0.5 truncate text-[11px] text-muted">{a.target}</p>}
                        </div>
                      </div>
                      <span className="shrink-0 text-[11px] font-medium text-muted tabular-nums">
                        {formatDistanceToNowStrict(new Date(a.at), { addSuffix: true })}
                      </span>
                    </li>
                  )
                })}
              </ul>
            )}
          </div>
        </motion.div>
      </div>
    </div>
  )
}

/** Licenses expired or expiring within 30 days (checklist #87); hidden when there are none. */
function LicenseAlert() {
  const { data } = useLicenses(30)
  if (!data?.length) return null
  const expired = data.filter((l) => l.daysLeft < 0).length
  return (
    <Link
      to="/app/employees"
      className="flex items-center gap-3 rounded-2xl border border-warning/30 bg-warning-50 px-5 py-3 text-xs transition hover:shadow-card sm:text-sm"
    >
      <BadgeAlert className="size-5 shrink-0 text-warning" />
      <span className="flex-1 text-ink">
        <b className="text-navy">
          {data.length} license{data.length === 1 ? '' : 's'}
        </b>{' '}
        {expired
          ? `need attention — ${expired} expired, ${data.length - expired} expiring within 30 days.`
          : 'expire within 30 days.'}
      </span>
      <ArrowRight className="size-4 text-warning" />
    </Link>
  )
}
