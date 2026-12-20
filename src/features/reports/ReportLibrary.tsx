import { useEffect, useMemo, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as RD from '@radix-ui/react-dialog'
import {
  Anchor,
  ArrowLeft,
  ArrowRight,
  BadgeAlert,
  BadgeCheck,
  Building2,
  CalendarDays,
  CalendarX,
  Check,
  ChevronDown,
  Clock,
  Download,
  FileText,
  GraduationCap,
  Hourglass,
  Info,
  Landmark,
  LayoutGrid,
  List,
  Network,
  PieChart,
  Plane,
  Printer,
  Search,
  Ship,
  Timer,
  TrendingDown,
  UserSquare,
  Wallet,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { useReport, useReportCatalog } from '@/services/queries'
import type { Report, ReportCell, ReportColumn, ReportInfo, ReportParams } from '@/services/types'
import { useDetailCrumb } from '@/store/breadcrumb'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatPeso } from '@/lib/format'
import { manilaToday, shiftDay } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'
import { OrgChart } from './OrgChart'
import { Bir2316 } from './Bir2316'
import { Bir2316View } from './Bir2316View'
import { AbsencesView } from './AbsencesView'
import { AttritionView } from './AttritionView'
import { CostCenterView } from './CostCenterView'
import { DemographicsView } from './DemographicsView'
import { EmployeeProfileView } from './EmployeeProfileView'
import { OvertimeCostView } from './OvertimeCostView'
import { PayrollCostView } from './PayrollCostView'
import { RemittanceView } from './RemittanceView'
import { TenureView } from './TenureView'

/** Card text for each report (titles also come back from the API) */
export const reportMeta: Record<string, { title: string; text: string; icon: LucideIcon }> = {
  demographics: { title: 'Manpower demographics', text: 'Headcount by department, gender, civil status, type, level and age.', icon: PieChart },
  'org-chart': { title: 'Organizational chart', text: 'Who reports to whom, by department.', icon: Network },
  attrition: { title: 'Attrition rate', text: 'Hires, separations and attrition per month.', icon: TrendingDown },
  'employee-profile': { title: 'Employee profile', text: 'Master list with personal, job and government details.', icon: UserSquare },
  tenure: { title: 'Tenure', text: 'Years of service and tenure bands.', icon: Hourglass },
  absences: { title: 'Absences', text: 'Absences and leave without pay, with dates.', icon: CalendarX },
  'perfect-attendance': { title: 'Perfect attendance', text: 'No absence, late or undertime in the range.', icon: BadgeCheck },
  'leave-monitoring': { title: 'Leave monitoring', text: 'Leave used, converted and left per employee.', icon: Plane },
  tardiness: { title: 'Tardiness', text: 'Times and minutes late, and undertime.', icon: Clock },
  'bir-2316': { title: 'BIR Form 2316', text: 'Compensation and tax withheld for the year; printable per employee.', icon: FileText },
  'sss-remittance': { title: 'SSS contributions & loans', text: 'Monthly remittance list with MSC and EC.', icon: Landmark },
  'philhealth-remittance': { title: 'PhilHealth contributions', text: 'Monthly remittance list.', icon: Landmark },
  'pagibig-remittance': { title: 'Pag-IBIG contributions & loans', text: 'Monthly remittance list.', icon: Landmark },
  'cost-center': { title: 'Cost center', text: 'Payroll cost by department.', icon: Building2 },
  'payroll-cost': { title: 'Payroll cost', text: 'Gross pay plus employer contributions per cut-off.', icon: Wallet },
  'overtime-cost': { title: 'Overtime cost', text: 'Overtime, holiday and night pay per employee.', icon: Timer },
  'crew-movement': { title: 'Crew movement', text: 'Every stint aboard, per seafarer, across vessels.', icon: Anchor },
  'vessel-manning': { title: 'Vessel manning', text: 'Crew aboard each vessel against its complement.', icon: Ship },
  'license-expiry': { title: 'License expiry', text: 'Licenses expired or expiring within 90 days.', icon: BadgeAlert },
  cadets: { title: 'Cadetship', text: 'Cadets by stage with sea-service progress.', icon: GraduationCap },
}

const activeGroups = ['Workforce', 'Attendance', 'Government', 'Payroll', 'Shipping'] as const
/** License expiry lives in FleetWatch */
const hiddenReports = new Set(['license-expiry'])
type GroupFilter = 'All' | (typeof activeGroups)[number]
const PAGE_SIZE = 20

const groupStyle: Record<string, { iconBg: string; pill: string }> = {
  Workforce: { iconBg: 'bg-primary-50 text-primary', pill: 'bg-primary-50 text-primary' },
  Attendance: { iconBg: 'bg-success-50 text-success', pill: 'bg-success-50 text-success' },
  Government: {
    iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300',
    pill: 'bg-violet-50 text-violet-700 dark:bg-violet-950/40 dark:text-violet-300',
  },
  Payroll: { iconBg: 'bg-warning-50 text-warning', pill: 'bg-warning-50 text-warning' },
  Shipping: { iconBg: 'bg-danger-50 text-danger', pill: 'bg-danger-50 text-danger' },
}

export function formatCell(v: ReportCell, type: ReportColumn['type']) {
  if (v === null || v === '') return '—'
  if (type === 'money') return formatPeso(String(v))
  if (type === 'percent') return `${v}%`
  if (type === 'date' && typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)) return formatDate(v)
  if (type === 'number' && typeof v === 'number') return v.toLocaleString('en-PH')
  return String(v)
}

/** CSV rows with the column labels as headers */
export function reportCsv(r: Report) {
  const rows = r.totals ? [...r.rows, r.totals] : r.rows
  return rows.map((row) => Object.fromEntries(r.columns.map((c) => [c.label, row[c.key] ?? ''])))
}

/** Report catalog with unified category tabs, search, 4-col responsive cards, and inline ReportViewer (keeps navbar/sidebar visible). */
export function ReportLibrary() {
  const { data, isLoading } = useReportCatalog()
  const [group, setGroup] = useState<GroupFilter>('All')
  const [search, setSearch] = useState('')
  const [open, setOpen] = useState<ReportInfo | null>(null)

  useDetailCrumb(open ? (reportMeta[open.key]?.title ?? open.key) : undefined)

  const catalog = useMemo(
    () => (data ?? []).filter((r) => (activeGroups as readonly string[]).includes(r.group) && !hiddenReports.has(r.key)),
    [data],
  )

  const groupCounts = useMemo(() => {
    const map: Record<string, number> = { All: catalog.length }
    for (const g of activeGroups) map[g] = catalog.filter((r) => r.group === g).length
    return map
  }, [catalog])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return catalog.filter((r) => {
      if (group !== 'All' && r.group !== group) return false
      if (!q) return true
      const m = reportMeta[r.key]
      return `${r.key} ${r.group} ${m?.title ?? ''} ${m?.text ?? ''}`.toLowerCase().includes(q)
    })
  }, [catalog, group, search])

  // Render selected report inline inside the workspace so sidebar and topbar stay visible
  if (open) {
    return <ReportViewer key={open.key} info={open} catalog={catalog} onSelect={setOpen} onClose={() => setOpen(null)} />
  }

  return (
    <div className="space-y-4">
      {/* Unified Category Filter Pills + Search */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1">
          {(['All', ...activeGroups] as const).map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                group === g ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
              )}
            >
              <span>{g}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  group === g ? 'bg-white/20 text-white' : 'bg-bg text-muted',
                )}
              >
                {groupCounts[g] ?? 0}
              </span>
            </button>
          ))}
        </div>

        <div className="relative w-full lg:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Find a report…"
            className="h-9.5 w-full rounded-xl border border-line bg-surface pr-8 pl-9 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 sm:text-[13px]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-muted hover:bg-bg hover:text-navy"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* 4-per-row responsive cards (5+ fluid on 2xl screens), no orphan single-card rows */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="card space-y-3 p-4">
              <div className="flex items-center justify-between">
                <Skeleton className="size-9 rounded-xl" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-4 w-36" />
              <Skeleton className="h-8 w-full" />
            </div>
          ))}
        </div>
      ) : !filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={Search}
            title="No matching reports"
            description="Try a different keyword or switch back to All categories."
          />
          <Button
            size="sm"
            variant="outline"
            className="mt-2"
            onClick={() => {
              setGroup('All')
              setSearch('')
            }}
          >
            Reset filters
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {filtered.map((r) => {
            const m = reportMeta[r.key] ?? { title: r.key, text: '', icon: FileText }
            const Icon = m.icon
            const style = groupStyle[r.group] ?? groupStyle.Workforce
            return (
              <button
                key={r.key}
                type="button"
                onClick={() => setOpen(r)}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', style.iconBg)}>
                      <Icon className="size-4" />
                    </span>
                    <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase', style.pill)}>
                      {r.group}
                    </span>
                  </div>
                  <p className="mt-3 text-[13.5px] font-bold text-navy transition group-hover:text-primary">{m.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-muted">{m.text}</p>
                </div>

                <div className="mt-3.5 flex items-center justify-between border-t border-line pt-2.5 text-[11px] font-semibold text-muted transition group-hover:text-primary">
                  <span>Open report</span>
                  <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

function defaults(): Required<ReportParams> {
  const today = manilaToday()
  return { year: today.slice(0, 4), month: today.slice(0, 7), from: shiftDay(today, -30), to: today }
}

function ReportViewer({
  info,
  catalog,
  onSelect,
  onClose,
}: {
  info: ReportInfo
  catalog: ReportInfo[]
  onSelect: (next: ReportInfo) => void
  onClose: () => void
}) {
  const [params, setParams] = useState(defaults)
  const used = useMemo(() => Object.fromEntries(info.params.map((p) => [p, params[p]])) as ReportParams, [info.params, params])
  const { data: r, isLoading, error } = useReport(info.key, used)
  const [view, setView] = useState<'table' | 'chart'>(info.key === 'org-chart' ? 'chart' : 'table')
  const [absenceMode, setAbsenceMode] = useState<'calendar' | 'table'>('calendar')
  const [demoMode, setDemoMode] = useState<'cards' | 'table'>('cards')
  const [profileMode, setProfileMode] = useState<'table' | 'cards'>('table')
  const [tenureMode, setTenureMode] = useState<'visual' | 'table'>('visual')
  const [attritionMode, setAttritionMode] = useState<'visual' | 'table'>('visual')
  const [payrollMode, setPayrollMode] = useState<'visual' | 'table'>('visual')
  const [rowSearch, setRowSearch] = useState('')
  const [cert, setCert] = useState<Record<string, ReportCell> | null>(null)
  const meta = reportMeta[info.key]
  const Icon = meta?.icon ?? FileText
  const style = groupStyle[info.group] ?? groupStyle.Workforce

  // Press Escape to return to the report library (when no sub-modal is open)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !cert && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cert, onClose])

  const filteredReport = useMemo(() => {
    if (!r) return null
    const q = rowSearch.trim().toLowerCase()
    if (!q) return r
    return {
      ...r,
      rows: r.rows.filter((row) => Object.values(row).some((v) => String(v ?? '').toLowerCase().includes(q))),
    }
  }, [r, rowSearch])

  return (
    <div className="space-y-4">
      {/* Inline Report Command Card (keeps APAY sidebar & top navbar visible, clean 2-row layout) */}
      <div className="card overflow-hidden">
        {/* Row 1: Identity left · Actions right (no awkward wrapping) */}
        <div className="flex flex-col gap-3 p-4 md:flex-row md:items-center md:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-line bg-bg/60 px-3 text-xs font-semibold text-navy transition hover:border-primary/45 hover:bg-primary-50/50 hover:text-primary print:hidden"
            >
              <ArrowLeft className="size-3.5" />
              <span>All reports</span>
            </button>

            <span className={cn('hidden size-9 shrink-0 items-center justify-center rounded-xl sm:flex', style.iconBg)}>
              <Icon className="size-4" />
            </span>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="truncate text-base font-extrabold tracking-tight text-navy sm:text-lg">
                  {r?.title ?? meta?.title}
                </h2>
                <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide uppercase', style.pill)}>
                  {info.group}
                </span>
                {r && (
                  <span className="text-[11px] font-semibold text-muted tabular-nums">
                    {filteredReport?.rows.length ?? 0}
                    {rowSearch.trim() ? ` of ${r.rows.length}` : ''} row{(r.rows.length ?? 0) === 1 ? '' : 's'}
                  </span>
                )}
              </div>
              <p className="mt-0.5 truncate text-xs text-muted">
                {r?.description ?? meta?.text}
                {info.key === 'bir-2316' && ' · Click any row to view & print BIR Form 2316.'}
              </p>
            </div>
          </div>

          {/* Primary Actions */}
          <div className="flex shrink-0 flex-wrap items-center gap-2 print:hidden">
            {catalog.length > 1 && (
              <DropdownMenu.Root>
                <DropdownMenu.Trigger asChild>
                  <button
                    type="button"
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-ink transition outline-none hover:border-primary/45 hover:text-primary"
                  >
                    <span>Switch report</span>
                    <ChevronDown className="size-3.5 text-muted" />
                  </button>
                </DropdownMenu.Trigger>
                <DropdownMenu.Portal>
                  <DropdownMenu.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 max-h-80 w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
                  >
                    {activeGroups.map((g, gi) => {
                      const items = catalog.filter((item) => item.group === g)
                      if (!items.length) return null
                      return (
                        <div key={g}>
                          {gi > 0 && <DropdownMenu.Separator className="my-1 h-px bg-line" />}
                          <p className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-muted uppercase">{g}</p>
                          {items.map((item) => {
                            const active = item.key === info.key
                            const m = reportMeta[item.key]
                            return (
                              <DropdownMenu.Item
                                key={item.key}
                                onSelect={() => onSelect(item)}
                                className={cn(
                                  'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                                  active ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                                )}
                              >
                                <span className="truncate">{m?.title ?? item.key}</span>
                                {active && <Check className="size-3.5 shrink-0 text-primary" />}
                              </DropdownMenu.Item>
                            )
                          })}
                        </div>
                      )
                    })}
                  </DropdownMenu.Content>
                </DropdownMenu.Portal>
              </DropdownMenu.Root>
            )}

            <Button
              variant="soft"
              size="sm"
              className="h-9 text-xs"
              disabled={!r?.rows.length}
              onClick={() => r && downloadCsv(`${r.key}${info.params.length ? `-${Object.values(used).join('_')}` : ''}.csv`, reportCsv(r))}
            >
              <Download className="size-3.5" /> Export CSV
            </Button>

            <Button variant="outline" size="sm" className="h-9 text-xs" onClick={() => window.print()}>
              <Printer className="size-3.5" /> Print
            </Button>
          </div>
        </div>

        {/* Row 2: Parameter Pickers left · View Switcher & Row Search right */}
        <div className="flex flex-col gap-2.5 border-t border-line bg-bg/40 px-4 py-3 lg:flex-row lg:items-center lg:justify-between print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            {info.params.includes('year') && (
              <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-muted">
                Year
                <input
                  type="number"
                  min={2000}
                  max={2100}
                  value={params.year}
                  onChange={(e) => setParams((p) => ({ ...p, year: e.target.value }))}
                  className="w-16 bg-transparent font-semibold text-navy outline-none tabular-nums"
                />
              </label>
            )}
            {info.params.includes('month') && (
              <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-muted">
                Month
                <input
                  type="month"
                  value={params.month}
                  onChange={(e) => setParams((p) => ({ ...p, month: e.target.value }))}
                  className="bg-transparent font-semibold text-navy outline-none"
                />
              </label>
            )}
            {info.params.includes('from') && (
              <div className="flex flex-wrap items-center gap-2">
                <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-muted">
                  From
                  <input
                    type="date"
                    value={params.from}
                    onChange={(e) => setParams((p) => ({ ...p, from: e.target.value }))}
                    className="bg-transparent font-semibold text-navy outline-none"
                  />
                </label>
                <label className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-muted">
                  To
                  <input
                    type="date"
                    value={params.to}
                    onChange={(e) => setParams((p) => ({ ...p, to: e.target.value }))}
                    className="bg-transparent font-semibold text-navy outline-none"
                  />
                </label>
              </div>
            )}
            {!info.params.length && (
              <span className="text-xs font-medium text-muted">Live snapshot across active records</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {info.key === 'demographics' && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setDemoMode('cards')}
                  aria-pressed={demoMode === 'cards'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    demoMode === 'cards' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <LayoutGrid className="size-3.5" /> Visual
                </button>
                <button
                  type="button"
                  onClick={() => setDemoMode('table')}
                  aria-pressed={demoMode === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    demoMode === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
              </div>
            )}

            {info.key === 'absences' && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setAbsenceMode('calendar')}
                  aria-pressed={absenceMode === 'calendar'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    absenceMode === 'calendar' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <CalendarDays className="size-3.5" /> Calendars
                </button>
                <button
                  type="button"
                  onClick={() => setAbsenceMode('table')}
                  aria-pressed={absenceMode === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    absenceMode === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
              </div>
            )}

            {info.key === 'employee-profile' && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setProfileMode('table')}
                  aria-pressed={profileMode === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    profileMode === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
                <button
                  type="button"
                  onClick={() => setProfileMode('cards')}
                  aria-pressed={profileMode === 'cards'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    profileMode === 'cards' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <LayoutGrid className="size-3.5" /> Cards
                </button>
              </div>
            )}

            {info.key === 'tenure' && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setTenureMode('visual')}
                  aria-pressed={tenureMode === 'visual'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    tenureMode === 'visual' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <LayoutGrid className="size-3.5" /> Visual
                </button>
                <button
                  type="button"
                  onClick={() => setTenureMode('table')}
                  aria-pressed={tenureMode === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    tenureMode === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
              </div>
            )}

            {info.key === 'attrition' && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setAttritionMode('visual')}
                  aria-pressed={attritionMode === 'visual'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    attritionMode === 'visual' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <LayoutGrid className="size-3.5" /> Visual
                </button>
                <button
                  type="button"
                  onClick={() => setAttritionMode('table')}
                  aria-pressed={attritionMode === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    attritionMode === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
              </div>
            )}

            {(info.key === 'cost-center' || info.key === 'payroll-cost' || info.key === 'overtime-cost') && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setPayrollMode('visual')}
                  aria-pressed={payrollMode === 'visual'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    payrollMode === 'visual' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <LayoutGrid className="size-3.5" /> Visual
                </button>
                <button
                  type="button"
                  onClick={() => setPayrollMode('table')}
                  aria-pressed={payrollMode === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    payrollMode === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
              </div>
            )}

            {info.key === 'org-chart' && (
              <div className="inline-flex h-9 items-center rounded-xl border border-line bg-surface p-0.5">
                <button
                  type="button"
                  onClick={() => setView('chart')}
                  aria-pressed={view === 'chart'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    view === 'chart' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <Network className="size-3.5" /> Chart
                </button>
                <button
                  type="button"
                  onClick={() => setView('table')}
                  aria-pressed={view === 'table'}
                  className={cn(
                    'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    view === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <List className="size-3.5" /> Table
                </button>
              </div>
            )}

            {(r?.rows.length ?? 0) > 0 && (
              <div className="relative w-full sm:w-60">
                <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  type="search"
                  value={rowSearch}
                  onChange={(e) => setRowSearch(e.target.value)}
                  placeholder="Filter rows…"
                  className="h-9 w-full rounded-xl border border-line bg-surface pr-7 pl-8.5 text-xs text-ink outline-none focus:border-primary"
                />
                {rowSearch && (
                  <button
                    type="button"
                    onClick={() => setRowSearch('')}
                    aria-label="Clear filter"
                    className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-navy"
                  >
                    <X className="size-3.5" />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Report Content */}
      {error ? (
        <p className="rounded-xl bg-danger-50 px-4 py-3 text-sm font-medium text-danger">{error.message}</p>
      ) : isLoading || !filteredReport ? (
        <div className="card space-y-2.5 p-4">
          {Array.from({ length: 10 }, (_, i) => (
            <Skeleton key={i} className="h-9 w-full" />
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {info.key === 'demographics' ? (
            <DemographicsView report={filteredReport} mode={demoMode} />
          ) : info.key === 'employee-profile' ? (
            <EmployeeProfileView report={filteredReport} mode={profileMode} />
          ) : info.key === 'tenure' ? (
            <TenureView report={filteredReport} mode={tenureMode} />
          ) : info.key === 'attrition' ? (
            <AttritionView report={filteredReport} year={params.year} mode={attritionMode} />
          ) : info.key === 'absences' ? (
            <AbsencesView report={filteredReport} from={params.from} to={params.to} mode={absenceMode} />
          ) : info.key === 'bir-2316' ? (
            <Bir2316View report={filteredReport} year={params.year} onOpenCert={setCert} />
          ) : info.key === 'sss-remittance' ? (
            <RemittanceView report={filteredReport} kind="sss" month={params.month} />
          ) : info.key === 'philhealth-remittance' ? (
            <RemittanceView report={filteredReport} kind="philhealth" month={params.month} />
          ) : info.key === 'pagibig-remittance' ? (
            <RemittanceView report={filteredReport} kind="pagibig" month={params.month} />
          ) : info.key === 'cost-center' ? (
            <CostCenterView report={filteredReport} mode={payrollMode} />
          ) : info.key === 'payroll-cost' ? (
            <PayrollCostView report={filteredReport} mode={payrollMode} />
          ) : info.key === 'overtime-cost' ? (
            <OvertimeCostView report={filteredReport} mode={payrollMode} />
          ) : view === 'chart' && info.key === 'org-chart' ? (
            <OrgChart rows={r?.rows ?? filteredReport.rows} search={rowSearch} />
          ) : (
            <ReportTable report={filteredReport} onRowClick={info.key === 'bir-2316' ? setCert : undefined} />
          )}

          {filteredReport.notes && filteredReport.notes.length > 0 && (
            <div className="flex items-start gap-2 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs text-muted">
              <Info className="mt-0.5 size-3.5 shrink-0 text-primary" />
              <div className="space-y-1">
                {filteredReport.notes.map((n) => (
                  <p key={n}>{n}</p>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Executive BIR Form 2316 Modal */}
      <RD.Root open={!!cert} onOpenChange={(o) => !o && setCert(null)}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            {cert && (
              <>
                <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
                  <div>
                    <RD.Title className="text-base font-bold text-navy sm:text-lg">BIR Form 2316 Summary</RD.Title>
                    <RD.Description className="mt-0.5 text-xs text-muted">
                      {String(cert.name)} · Tax Year {params.year}
                    </RD.Description>
                  </div>
                  <RD.Close aria-label="Close" className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy">
                    <X className="size-5" />
                  </RD.Close>
                </div>
                <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
                  <Bir2316 row={cert} year={params.year} />
                </div>
              </>
            )}
          </RD.Content>
        </RD.Portal>
      </RD.Root>
    </div>
  )
}

export function ReportTable({ report, onRowClick }: { report: Report; onRowClick?: (row: Record<string, ReportCell>) => void }) {
  const [sort, setSort] = useState<{ key: string; desc: boolean } | null>(null)
  const [page, setPage] = useState(0)

  const rows = useMemo(() => {
    if (!sort) return report.rows
    const col = report.columns.find((c) => c.key === sort.key)
    const num = col?.type === 'money' || col?.type === 'number' || col?.type === 'percent'
    return [...report.rows].sort((a, b) => {
      const x = a[sort.key] ?? ''
      const y = b[sort.key] ?? ''
      const c = num ? Number(x) - Number(y) : String(x).localeCompare(String(y))
      return sort.desc ? -c : c
    })
  }, [report, sort])

  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => rows.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [rows, safePage])

  if (!report.rows.length) {
    return (
      <div className="card p-6">
        <EmptyState icon={FileText} title="No data for these dates" description="Adjust the date, month, or year range above to view records." />
      </div>
    )
  }

  const right = (c: ReportColumn) => c.type === 'money' || c.type === 'number' || c.type === 'percent'

  return (
    <div className="space-y-3">
      <div className="card overflow-x-auto print:shadow-none">
        <table className="w-full text-[13px]">
          <thead className="sticky top-0 bg-bg/90 text-[11px] font-bold tracking-wider text-muted uppercase backdrop-blur-xs">
            <tr className="border-b border-line">
              {report.columns.map((c) => (
                <th key={c.key} className={cn('px-3.5 py-3 whitespace-nowrap', right(c) ? 'text-right' : 'text-left')}>
                  <button
                    type="button"
                    className="inline-flex items-center gap-1 hover:text-primary"
                    onClick={() => {
                      setSort((s) => (s?.key === c.key ? { key: c.key, desc: !s.desc } : { key: c.key, desc: right(c) }))
                      setPage(0)
                    }}
                  >
                    <span>{c.label}</span>
                    {sort?.key === c.key && <span className="text-primary">{sort.desc ? '↓' : '↑'}</span>}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {visible.map((row, i) => (
              <tr
                key={i}
                className={cn('transition hover:bg-primary-50/35', onRowClick && 'cursor-pointer')}
                onClick={() => onRowClick?.(row)}
              >
                {report.columns.map((c) => (
                  <td
                    key={c.key}
                    className={cn(
                      'px-3.5 py-2.5',
                      right(c) ? 'text-right tabular-nums' : 'text-ink',
                      c === report.columns[0] && 'font-semibold text-navy',
                    )}
                  >
                    {formatCell(row[c.key] ?? null, c.type)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
          {report.totals && (
            <tfoot className="border-t-2 border-line bg-bg/70 font-bold text-navy">
              <tr>
                {report.columns.map((c) => (
                  <td key={c.key} className={cn('px-3.5 py-3', right(c) && 'text-right tabular-nums')}>
                    {report.totals![c.key] !== undefined ? formatCell(report.totals![c.key], c.type) : ''}
                  </td>
                ))}
              </tr>
            </tfoot>
          )}
        </table>
      </div>

      <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={rows.length} onPageChange={setPage} className="print:hidden" />
    </div>
  )
}
