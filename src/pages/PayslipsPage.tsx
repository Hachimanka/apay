import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as RD from '@radix-ui/react-dialog'
import {
  ArrowRight,
  ArrowUpDown,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  FileText,
  LayoutGrid,
  List,
  Printer,
  Search,
  Send,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { PayslipView } from '@/components/shared/PayslipView'
import { periodStatusLabel } from '@/components/shared/StatusBadges'
import { ResendPayslipButton } from '@/features/payroll/PayslipEmails'
import { usePayrollLines, usePeriod, usePeriods } from '@/services/queries'
import type { PayrollLine, PayrollPeriod, PeriodStatus } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatPeso } from '@/lib/format'
import { sum } from '@/lib/payroll'
import { cn } from '@/lib/cn'

type SortKey = 'name' | 'net-desc' | 'net-asc' | 'dept'
type ViewMode = 'cards' | 'table'

const PAGE_SIZE = 20

const sortOptions: { value: SortKey; label: string }[] = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'net-desc', label: 'Highest net pay' },
  { value: 'net-asc', label: 'Lowest net pay' },
  { value: 'dept', label: 'Department' },
]

const statusDot: Record<PeriodStatus, string> = {
  draft: 'bg-slate-400',
  computed: 'bg-sky-500',
  review: 'bg-amber-500',
  approved: 'bg-violet-500',
  released: 'bg-emerald-500',
}

export function PayslipsPage() {
  const role = useAuth((s) => s.session?.user.role)
  const periodsQuery = usePeriods()
  const computedPeriods = useMemo(() => (periodsQuery.data ?? []).filter((p) => p.headcount > 0), [periodsQuery.data])

  const [periodId, setPeriodId] = useState('')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('all')
  const [sort, setSort] = useState<SortKey>('name')
  const [view, setView] = useState<ViewMode>('cards')
  const [page, setPage] = useState(0)
  const [previewId, setPreviewId] = useState<string | null>(null)

  useEffect(() => {
    if (!periodId && computedPeriods.length) setPeriodId(computedPeriods[0].id)
  }, [periodId, computedPeriods])

  const period = usePeriod(periodId)
  const lines = usePayrollLines(periodId)
  const activePeriod = period.data ?? computedPeriods.find((p) => p.id === periodId)
  const released = activePeriod?.status === 'released'
  const allLines = lines.data ?? []

  // Department counts for custom dropdown
  const departments = useMemo(() => {
    const counts = new Map<string, number>()
    for (const l of allLines) counts.set(l.department, (counts.get(l.department) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [allLines])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = allLines.filter((l) => {
      if (department !== 'all' && l.department !== department) return false
      if (!q) return true
      return `${l.name} ${l.employeeNo} ${l.department}`.toLowerCase().includes(q)
    })
    return [...base].sort((a, b) => {
      if (sort === 'net-desc') return Number(b.netPay) - Number(a.netPay)
      if (sort === 'net-asc') return Number(a.netPay) - Number(b.netPay)
      if (sort === 'dept') return a.department.localeCompare(b.department) || a.name.localeCompare(b.name)
      return a.name.localeCompare(b.name)
    })
  }, [allLines, department, search, sort])

  const totals = useMemo(
    () => ({
      gross: sum(filtered.map((l) => l.grossPay)),
      deductions: sum(filtered.map((l) => l.totalDeductions)),
      net: sum(filtered.map((l) => l.netPay)),
    }),
    [filtered],
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const previewIndex = previewId ? filtered.findIndex((l) => l.employeeId === previewId) : -1
  const preview = previewIndex >= 0 ? filtered[previewIndex] : null
  const hasFilters = search.trim() !== '' || department !== 'all'
  const isInitialLoading = periodsQuery.isLoading || (!!periodId && lines.isLoading)

  const exportCsv = () => {
    if (!activePeriod || !filtered.length) return
    downloadCsv(
      `payslips-${activePeriod.id}.csv`,
      filtered.map((l) => ({
        'Employee No': l.employeeNo,
        Employee: l.name,
        Department: l.department,
        'Basic Pay': l.basicPay,
        Overtime: l.overtimePay,
        Allowances: l.allowances,
        'Gross Pay': l.grossPay,
        Deductions: l.totalDeductions,
        'Net Pay': l.netPay,
      })),
    )
  }

  return (
    <div className="flex flex-1 flex-col gap-4">
      {/* Compact Header with Custom Cut-off Picker & Export */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Payroll</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy sm:text-[26px]">Payslips</h1>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
            Every payslip generated per cut-off. Released payslips are visible to employees in AZONE.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PeriodDropdown
            periods={computedPeriods}
            value={periodId}
            loading={periodsQuery.isLoading}
            onChange={(id) => {
              setPeriodId(id)
              setDepartment('all')
              setPage(0)
            }}
          />
          {filtered.length > 0 && (
            <Button variant="outline" size="sm" className="h-9 px-3 text-xs" onClick={exportCsv}>
              <Download className="size-3.5" /> Export CSV
            </Button>
          )}
        </div>
      </div>

      {/* Unified Publication Banner + 4-Stat Hairline KPI Strip */}
      {isInitialLoading ? (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-4 p-4">
            <div className="flex items-center gap-3">
              <Skeleton className="size-9 rounded-xl" />
              <div className="space-y-1.5">
                <Skeleton className="h-4 w-56" />
                <Skeleton className="h-3 w-40" />
              </div>
            </div>
            <Skeleton className="h-6 w-24 rounded-full" />
          </div>
          <div className="grid grid-cols-2 divide-y divide-line border-t border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="space-y-2 p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-28" />
              </div>
            ))}
          </div>
        </div>
      ) : activePeriod ? (
        <div className="card overflow-hidden">
          {/* Publication status bar */}
          <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex min-w-0 items-center gap-3">
              <span
                className={cn(
                  'flex size-9 shrink-0 items-center justify-center rounded-xl',
                  released ? 'bg-success-50 text-success' : 'bg-warning-50 text-warning',
                )}
              >
                <Send className="size-4" />
              </span>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-[13px] font-semibold text-navy">
                    {released
                      ? `Published to AZONE${activePeriod.releasedAt ? ` on ${formatDate(activePeriod.releasedAt, 'MMM d, yyyy')}` : ''}`
                      : 'Not yet published to AZONE'}
                  </p>
                  <Badge tone={released ? 'success' : 'warning'} size="sm">
                    {released ? 'Published' : periodStatusLabel[activePeriod.status]}
                  </Badge>
                </div>
                <p className="mt-0.5 text-xs text-muted">
                  {released
                    ? `${activePeriod.headcount} employee payslips live for ${activePeriod.label} · Pay date ${formatDate(activePeriod.payDate, 'MMM d, yyyy')}`
                    : `Release ${activePeriod.label} in Payroll Periods to make these payslips visible to employees.`}
                </p>
              </div>
            </div>

            <Link
              to={`/app/periods/${activePeriod.id}`}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-bg/60 px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-primary/40 hover:bg-primary-50/50 hover:text-primary"
            >
              Open cut-off <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {/* 4-stat hairline KPI strip */}
          <div className="grid grid-cols-2 divide-y divide-line border-t border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            <div className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <Users className="size-3.5 text-primary" /> Payslips
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
                {filtered.length}
                {hasFilters && <span className="ml-1 text-xs font-medium text-muted">of {allLines.length}</span>}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Total gross</p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
                {filtered.length ? formatPeso(totals.gross) : '—'}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Total deductions</p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
                {filtered.length ? formatPeso(totals.deductions) : '—'}
              </p>
            </div>
            <div className="bg-primary-50/45 px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-primary uppercase">
                <Wallet className="size-3.5" /> Total net pay
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">
                {filtered.length ? formatPeso(totals.net) : '—'}
              </p>
            </div>
          </div>
        </div>
      ) : null}

      {/* Unified Search, Department, Sort & View Toolbar */}
      <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 lg:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            placeholder="Search employee name, ID or department…"
            className="h-9.5 w-full rounded-xl border border-line bg-surface pr-8 pl-9 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 sm:text-[13px]"
          />
          {search && (
            <button
              type="button"
              onClick={() => {
                setSearch('')
                setPage(0)
              }}
              aria-label="Clear search"
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-muted hover:bg-bg hover:text-navy"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Department Filter Dropdown */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex h-9.5 items-center gap-2 rounded-xl border bg-surface px-3 text-xs font-medium transition outline-none',
                  department !== 'all'
                    ? 'border-primary/40 bg-primary-50/40 text-primary'
                    : 'border-line text-ink hover:border-primary/40',
                )}
              >
                <Building2 className="size-3.5 shrink-0 text-muted" />
                <span className="max-w-36 truncate">{department === 'all' ? 'All departments' : department}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-56 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                <DropdownMenu.Item
                  onSelect={() => {
                    setDepartment('all')
                    setPage(0)
                  }}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs outline-none transition',
                    department === 'all' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                  )}
                >
                  <span>All departments</span>
                  <span className="flex items-center gap-1.5 text-[11px] text-muted tabular-nums">
                    {allLines.length}
                    {department === 'all' && <Check className="size-3.5 text-primary" />}
                  </span>
                </DropdownMenu.Item>
                {departments.length > 0 && <DropdownMenu.Separator className="my-1 h-px bg-line" />}
                {departments.map(([dept, count]) => (
                  <DropdownMenu.Item
                    key={dept}
                    onSelect={() => {
                      setDepartment(dept)
                      setPage(0)
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-xs outline-none transition',
                      department === dept ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span className="truncate">{dept}</span>
                    <span className="flex items-center gap-1.5 text-[11px] text-muted tabular-nums">
                      {count}
                      {department === dept && <Check className="size-3.5 text-primary" />}
                    </span>
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Sort Dropdown */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className="inline-flex h-9.5 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-medium text-ink transition outline-none hover:border-primary/40"
              >
                <ArrowUpDown className="size-3.5 shrink-0 text-muted" />
                <span>{sortOptions.find((o) => o.value === sort)?.label}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-44 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                {sortOptions.map((opt) => (
                  <DropdownMenu.Item
                    key={opt.value}
                    onSelect={() => {
                      setSort(opt.value)
                      setPage(0)
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs outline-none transition',
                      sort === opt.value ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span>{opt.label}</span>
                    {sort === opt.value && <Check className="size-3.5 text-primary" />}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Cards / Table Segmented Switcher */}
          <div className="inline-flex h-9.5 items-center rounded-xl border border-line bg-surface p-0.5">
            <button
              type="button"
              onClick={() => setView('cards')}
              aria-pressed={view === 'cards'}
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                view === 'cards' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
              )}
            >
              <LayoutGrid className="size-3.5" /> Cards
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
        </div>
      </div>

      {/* Content Area: Skeleton / Empty / Cards / Table */}
      {isInitialLoading ? (
        view === 'cards' ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="card space-y-3 p-4">
                <div className="flex items-center gap-3">
                  <Skeleton className="size-10 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-4 w-32" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <Skeleton className="h-3.5 w-24" />
                <div className="grid grid-cols-2 gap-2 border-t border-line pt-3">
                  <Skeleton className="h-8 w-full rounded-lg" />
                  <Skeleton className="h-8 w-full rounded-lg" />
                </div>
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          <div className="card space-y-2.5 p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        )
      ) : !computedPeriods.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={FileText}
            title="No computed payroll periods yet"
            description="Compute a payroll cut-off in Payroll Periods first to generate employee payslips."
          />
          <Link to="/app/periods" className="mt-2 inline-block">
            <Button size="sm">Go to Payroll Periods</Button>
          </Link>
        </div>
      ) : !filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={Search}
            title="No matching payslips"
            description="Try a different employee name, ID, or department filter."
          />
          {hasFilters && (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                setSearch('')
                setDepartment('all')
                setPage(0)
              }}
            >
              Reset filters
            </Button>
          )}
        </div>
      ) : view === 'cards' ? (
        /* 4-per-row responsive payslip cards (5+ fluid on 2xl big screens) */
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {visible.map((line) => (
            <PayslipCard key={line.employeeId} line={line} onOpen={() => setPreviewId(line.employeeId)} />
          ))}
        </div>
      ) : (
        /* Zero-clip Table View (desktop table + mobile cards) */
        <div className="card overflow-hidden">
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[11px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[30%] py-3 pr-3 pl-4">Employee</th>
                  <th className="w-[20%] px-3 py-3">Department</th>
                  <th className="w-[15%] px-3 py-3 text-right">Gross</th>
                  <th className="w-[15%] px-3 py-3 text-right">Deductions</th>
                  <th className="w-[15%] px-3 py-3 text-right">Net pay</th>
                  <th className="w-[5%] py-3 pr-4 pl-2 text-right">
                    <span className="sr-only">View</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((line) => (
                  <tr
                    key={line.employeeId}
                    onClick={() => setPreviewId(line.employeeId)}
                    className="group cursor-pointer transition hover:bg-primary-50/35"
                  >
                    <td className="py-3 pr-3 pl-4">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={line.name} className="size-8 shrink-0 text-[11px]" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-navy group-hover:text-primary">{line.name}</p>
                          <p className="truncate text-[11px] text-muted tabular-nums">{line.employeeNo}</p>
                        </div>
                      </div>
                    </td>
                    <td className="truncate px-3 py-3 text-ink">{line.department}</td>
                    <td className="px-3 py-3 text-right text-ink tabular-nums">{formatPeso(line.grossPay)}</td>
                    <td className="px-3 py-3 text-right text-muted tabular-nums">{formatPeso(line.totalDeductions)}</td>
                    <td className="px-3 py-3 text-right font-bold text-navy tabular-nums">{formatPeso(line.netPay)}</td>
                    <td className="py-3 pr-4 pl-2 text-right">
                      <span className="inline-flex size-7 items-center justify-center rounded-lg text-muted transition group-hover:bg-primary-50 group-hover:text-primary">
                        <Eye className="size-4" />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile table fallback: zero sideways scrolling */}
          <ul className="divide-y divide-line md:hidden">
            {visible.map((line) => (
              <li key={line.employeeId}>
                <button
                  type="button"
                  onClick={() => setPreviewId(line.employeeId)}
                  className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-primary-50/35"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={line.name} className="size-9 shrink-0 text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-navy">{line.name}</p>
                      <p className="truncate text-[11px] text-muted">
                        {line.employeeNo} · {line.department}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[13px] font-bold text-navy tabular-nums">{formatPeso(line.netPay)}</p>
                    <p className="text-[11px] text-muted tabular-nums">Gross {formatPeso(line.grossPay)}</p>
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Minimal Centered Pagination (20 per page) */}
      {!isInitialLoading && (
        <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />
      )}

      {/* Executive Payslip Preview Modal with Prev/Next Navigation */}
      <RD.Root open={!!preview && !!activePeriod} onOpenChange={(o) => !o && setPreviewId(null)}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            {preview && activePeriod && (
              <>
                {/* Pinned Header */}
                <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={preview.name} className="size-9 shrink-0 text-xs" />
                    <div className="min-w-0">
                      <RD.Title className="truncate text-base font-bold text-navy">{preview.name}</RD.Title>
                      <RD.Description className="truncate text-xs text-muted">
                        {preview.employeeNo} · {preview.department} · {activePeriod.label}
                      </RD.Description>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    {filtered.length > 1 && (
                      <div className="hidden items-center gap-1 rounded-xl border border-line bg-bg/60 px-1 py-0.5 sm:flex">
                        <button
                          type="button"
                          disabled={previewIndex <= 0}
                          onClick={() => setPreviewId(filtered[previewIndex - 1].employeeId)}
                          aria-label="Previous payslip"
                          className="rounded-lg p-1 text-muted transition hover:bg-surface hover:text-navy disabled:opacity-35"
                        >
                          <ChevronLeft className="size-4" />
                        </button>
                        <span className="px-1.5 text-[11px] font-semibold text-navy tabular-nums">
                          {previewIndex + 1} / {filtered.length}
                        </span>
                        <button
                          type="button"
                          disabled={previewIndex >= filtered.length - 1}
                          onClick={() => setPreviewId(filtered[previewIndex + 1].employeeId)}
                          aria-label="Next payslip"
                          className="rounded-lg p-1 text-muted transition hover:bg-surface hover:text-navy disabled:opacity-35"
                        >
                          <ChevronRight className="size-4" />
                        </button>
                      </div>
                    )}
                    <RD.Close
                      aria-label="Close payslip"
                      className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy"
                    >
                      <X className="size-5" />
                    </RD.Close>
                  </div>
                </div>

                {/* Scrollable Body */}
                <div className="flex-1 overflow-y-auto px-5 py-4 sm:px-6">
                  <PayslipView line={preview} period={activePeriod} />
                  {released && can(role, 'payroll.release') && (
                    <ResendPayslipButton periodId={activePeriod.id} employeeId={preview.employeeId} />
                  )}
                </div>

                {/* Pinned Footer */}
                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg/40 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
                  {filtered.length > 1 ? (
                    <div className="flex items-center gap-1.5 sm:hidden">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={previewIndex <= 0}
                        onClick={() => setPreviewId(filtered[previewIndex - 1].employeeId)}
                      >
                        <ChevronLeft className="size-4" />
                      </Button>
                      <span className="text-xs font-semibold text-navy tabular-nums">
                        {previewIndex + 1} / {filtered.length}
                      </span>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={previewIndex >= filtered.length - 1}
                        onClick={() => setPreviewId(filtered[previewIndex + 1].employeeId)}
                      >
                        <ChevronRight className="size-4" />
                      </Button>
                    </div>
                  ) : (
                    <span className="hidden text-xs text-muted sm:inline">
                      {released ? 'Published to employee in AZONE' : 'Draft preview · not yet released'}
                    </span>
                  )}

                  <div className="ml-auto flex items-center gap-2">
                    <Button variant="outline" size="sm" onClick={() => setPreviewId(null)}>
                      Close
                    </Button>
                    <Button size="sm" onClick={() => window.print()}>
                      <Printer className="size-3.5" /> Print / Save PDF
                    </Button>
                  </div>
                </div>
              </>
            )}
          </RD.Content>
        </RD.Portal>
      </RD.Root>
    </div>
  )
}

function PayslipCard({ line, onOpen }: { line: PayrollLine; onOpen: () => void }) {
  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex w-full flex-col justify-between rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
    >
      {/* Top: Identity */}
      <div>
        <div className="flex items-start justify-between gap-2.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={line.name} className="size-9 shrink-0 text-xs" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold text-navy transition group-hover:text-primary">{line.name}</p>
              <p className="truncate text-[11px] font-medium text-muted tabular-nums">{line.employeeNo}</p>
            </div>
          </div>
          <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-bg text-muted transition group-hover:bg-primary-50 group-hover:text-primary">
            <Eye className="size-3.5" />
          </span>
        </div>

        <p className="mt-2.5 inline-flex max-w-full items-center gap-1.5 truncate rounded-lg bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
          <Building2 className="size-3 shrink-0" />
          <span className="truncate">{line.department}</span>
        </p>

        {/* Mid: Gross & Deductions hairline grid */}
        <div className="mt-3 grid grid-cols-2 divide-x divide-line border-t border-line pt-2.5">
          <div className="pr-2.5">
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Gross</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-ink tabular-nums">{formatPeso(line.grossPay)}</p>
          </div>
          <div className="pl-2.5">
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Deductions</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-muted tabular-nums">{formatPeso(line.totalDeductions)}</p>
          </div>
        </div>
      </div>

      {/* Bottom: Net Pay bar */}
      <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-primary-50/60 px-3 py-2 transition group-hover:bg-primary-50">
        <span className="text-[11px] font-semibold text-muted">Net pay</span>
        <span className="text-sm font-extrabold tracking-tight text-primary tabular-nums">{formatPeso(line.netPay)}</span>
      </div>
    </button>
  )
}

function PeriodDropdown({
  periods,
  value,
  loading,
  onChange,
}: {
  periods: PayrollPeriod[]
  value: string
  loading: boolean
  onChange: (id: string) => void
}) {
  const current = periods.find((p) => p.id === value)

  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>
        <button
          type="button"
          disabled={loading || !periods.length}
          className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy shadow-xs transition outline-none hover:border-primary/45 disabled:opacity-60"
        >
          <Calendar className="size-3.5 shrink-0 text-primary" />
          {loading ? (
            <span className="text-muted">Loading cut-offs…</span>
          ) : current ? (
            <>
              <span className={cn('size-2 shrink-0 rounded-full', statusDot[current.status])} />
              <span className="max-w-44 truncate">{current.label}</span>
              <span className="hidden text-[11px] font-medium text-muted sm:inline">· {periodStatusLabel[current.status]}</span>
            </>
          ) : (
            <span className="text-muted">No computed cut-offs</span>
          )}
          <ChevronDown className="size-3.5 shrink-0 text-muted" />
        </button>
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={6}
          className="z-50 max-h-80 w-72 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          <p className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">Computed cut-offs</p>
          {periods.map((p) => {
            const active = p.id === value
            return (
              <DropdownMenu.Item
                key={p.id}
                onSelect={() => onChange(p.id)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs outline-none transition',
                  active ? 'bg-primary-50 text-primary' : 'text-ink hover:bg-bg',
                )}
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className={cn('size-2 shrink-0 rounded-full', statusDot[p.status])} />
                  <div className="min-w-0">
                    <p className={cn('truncate font-semibold', active ? 'text-primary' : 'text-navy')}>{p.label}</p>
                    <p className="truncate text-[11px] text-muted">
                      {periodStatusLabel[p.status]} · {p.headcount} employees
                    </p>
                  </div>
                </div>
                {active && <Check className="size-3.5 shrink-0 text-primary" />}
              </DropdownMenu.Item>
            )
          })}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  )
}
