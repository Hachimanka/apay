import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  ArrowRight,
  ArrowUpDown,
  Building2,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Download,
  Filter,
  Gift,
  Info,
  LayoutGrid,
  List,
  Search,
  UserMinus,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { useFinalPays, useThirteenthMonth } from '@/services/queries'
import type { FinalPay, ThirteenthMonthRow } from '@/services/types'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatPeso } from '@/lib/format'
import { sum } from '@/lib/payroll'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'

const thisYear = Number(manilaToday().slice(0, 4))
const years = [thisYear, thisYear - 1, thisYear - 2].map(String)
const PAGE_SIZE = 20

type SortKey = 'name' | 'accrued-desc' | 'due-desc' | 'dept'
type ViewMode = 'cards' | 'table'
type FinalStatusFilter = 'all' | FinalPay['status']

const sortOptions: { value: SortKey; label: string }[] = [
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'accrued-desc', label: 'Highest 13th month' },
  { value: 'due-desc', label: 'Highest still due' },
  { value: 'dept', label: 'Department' },
]

const finalStatusTone = { draft: 'warning', approved: 'primary', released: 'success' } as const

const finalStatusOptions: { value: FinalStatusFilter; label: string; dot: string }[] = [
  { value: 'all', label: 'All statuses', dot: 'bg-slate-400' },
  { value: 'draft', label: 'Draft', dot: 'bg-amber-500' },
  { value: 'approved', label: 'Approved', dot: 'bg-sky-500' },
  { value: 'released', label: 'Released', dot: 'bg-emerald-500' },
]

/** 13th month (checklist #41) and clearance & final pay (#36) in one place. */
export function SpecialPayPage() {
  const [tab, setTab] = useState<'thirteenth' | 'final'>('thirteenth')
  const finalPays = useFinalPays()
  const finalCount = finalPays.data?.length ?? 0

  return (
    <div className="space-y-4">
      {/* Compact Header with Inline Segmented Switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Payroll</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy sm:text-[26px]">13th Month & Final Pay</h1>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
            Accrued 13th-month pay (auto-paid with Dec 16–31 payroll) and separation clearance final pay.
          </p>
        </div>

        <div className="inline-flex h-10 shrink-0 items-center gap-1 self-start rounded-xl border border-line bg-surface p-1 shadow-xs sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('thirteenth')}
            className={cn(
              'inline-flex h-full items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition',
              tab === 'thirteenth' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
            )}
          >
            <Gift className="size-3.5" /> 13th month
          </button>
          <button
            type="button"
            onClick={() => setTab('final')}
            className={cn(
              'inline-flex h-full items-center gap-1.5 rounded-lg px-3.5 text-xs font-semibold whitespace-nowrap transition',
              tab === 'final' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
            )}
          >
            <UserMinus className="size-3.5" /> Final pay
            {finalCount > 0 && (
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  tab === 'final' ? 'bg-white/20 text-white' : 'bg-bg text-muted',
                )}
              >
                {finalCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {tab === 'thirteenth' ? <ThirteenthMonth /> : <FinalPays />}
    </div>
  )
}

function ThirteenthMonth() {
  const [year, setYear] = useState(String(thisYear))
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('all')
  const [sort, setSort] = useState<SortKey>('name')
  const [view, setView] = useState<ViewMode>('cards')
  const [page, setPage] = useState(0)

  const { data, isLoading } = useThirteenthMonth(year)
  const rows = data ?? []

  const departments = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of rows) counts.set(r.department, (counts.get(r.department) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [rows])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    const base = rows.filter((r) => {
      if (department !== 'all' && r.department !== department) return false
      if (!q) return true
      return `${r.name} ${r.employeeNo} ${r.department}`.toLowerCase().includes(q)
    })
    return [...base].sort((a, b) => {
      if (sort === 'accrued-desc') return Number(b.accrued) - Number(a.accrued)
      if (sort === 'due-desc') return Number(b.due) - Number(a.due)
      if (sort === 'dept') return a.department.localeCompare(b.department) || a.name.localeCompare(b.name)
      return a.name.localeCompare(b.name)
    })
  }, [rows, department, search, sort])

  const totals = useMemo(
    () => ({
      accrued: sum(filtered.map((r) => r.accrued)),
      paid: sum(filtered.map((r) => r.paid)),
      due: sum(filtered.map((r) => r.due)),
    }),
    [filtered],
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])
  const hasFilters = search.trim() !== '' || department !== 'all'

  const exportCsv = () => {
    if (!filtered.length) return
    downloadCsv(
      `13th-month-${year}.csv`,
      filtered.map((r) => ({
        'Employee No': r.employeeNo,
        Name: r.name,
        Department: r.department,
        'Cut-offs': r.cutoffs,
        'Basic Earned': r.basicEarned,
        '13th Month': r.accrued,
        Paid: r.paid,
        Due: r.due,
      })),
    )
  }

  return (
    <div className="space-y-4">
      {/* Unified Formula Banner + Year Picker + 4-Stat Hairline KPI Strip */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-start gap-2.5">
            <span className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
              <Info className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-navy">13th-month accrual basis ({year})</p>
              <p className="mt-0.5 text-xs text-muted">
                Basic salary actually earned in {year} (after absences & lates) ÷ 12 from computed payslips. BIR tax-exempt up to ₱90,000 combined with bonuses.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2">
            {/* Custom Radix Year Dropdown */}
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  type="button"
                  className="inline-flex h-9 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy transition outline-none hover:border-primary/45"
                >
                  <Calendar className="size-3.5 text-primary" />
                  <span className="tabular-nums">{year}</span>
                  <ChevronDown className="size-3.5 text-muted" />
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 min-w-32 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float"
                >
                  {years.map((y) => (
                    <DropdownMenu.Item
                      key={y}
                      onSelect={() => {
                        setYear(y)
                        setDepartment('all')
                        setPage(0)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs tabular-nums outline-none transition',
                        year === y ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span>{y}</span>
                      {year === y && <Check className="size-3.5 text-primary" />}
                    </DropdownMenu.Item>
                  ))}
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>

            <Button variant="outline" size="sm" className="h-9 px-3 text-xs" disabled={!filtered.length} onClick={exportCsv}>
              <Download className="size-3.5" /> Export CSV
            </Button>
          </div>
        </div>

        {/* 4-stat hairline KPI strip */}
        {isLoading ? (
          <div className="grid grid-cols-2 divide-y divide-line border-t border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="space-y-2 p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-28" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 divide-y divide-line border-t border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            <div className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <Users className="size-3.5 text-primary" /> Employees
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
                {filtered.length}
                {hasFilters && <span className="ml-1 text-xs font-medium text-muted">of {rows.length}</span>}
              </p>
            </div>
            <div className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <Gift className="size-3.5 text-primary" /> Accrued so far
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{formatPeso(totals.accrued)}</p>
            </div>
            <div className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <Wallet className="size-3.5 text-success" /> Already paid
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-success tabular-nums">{formatPeso(totals.paid)}</p>
            </div>
            <div className="bg-primary-50/45 px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-primary uppercase">
                <Clock className="size-3.5" /> Still due
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">{formatPeso(totals.due)}</p>
            </div>
          </div>
        )}
      </div>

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
          {/* Department Filter */}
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
                    {rows.length}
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
                className="z-50 min-w-48 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float"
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

          {/* Cards / Table Switcher */}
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

      {/* Content Area */}
      {isLoading ? (
        view === 'cards' ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="card space-y-3 p-4">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-9 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-28" />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </div>
                <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5">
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
      ) : !filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={Gift}
            title={rows.length ? 'No matching employees' : `No 13th-month accruals for ${year}`}
            description={
              rows.length
                ? 'Try clearing your search or department filter.'
                : `Compute at least one payroll cut-off in ${year} to calculate accrued 13th-month pay.`
            }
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
        /* 4-per-row responsive cards (5+ fluid on 2xl big screens) */
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {visible.map((r) => (
            <ThirteenthCard key={r.employeeId} row={r} />
          ))}
        </div>
      ) : (
        /* Zero-clip Table View */
        <div className="card overflow-hidden">
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[11px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[30%] py-3 pr-3 pl-4">Employee</th>
                  <th className="w-[10%] px-3 py-3 text-right">Cut-offs</th>
                  <th className="w-[16%] px-3 py-3 text-right">Basic earned</th>
                  <th className="w-[16%] px-3 py-3 text-right">13th month (÷ 12)</th>
                  <th className="w-[13%] px-3 py-3 text-right">Paid</th>
                  <th className="w-[15%] py-3 pr-4 pl-3 text-right">Still due</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((r) => (
                  <tr key={r.employeeId} className="group transition hover:bg-primary-50/30">
                    <td className="py-3 pr-3 pl-4">
                      <Link to={`/app/employees/${r.employeeId}`} className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={r.name} className="size-8 shrink-0 text-[11px]" />
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate font-semibold text-navy group-hover:text-primary">{r.name}</span>
                            {r.status === 'resigned' && (
                              <Badge size="sm" tone="neutral">
                                Resigned
                              </Badge>
                            )}
                          </div>
                          <p className="truncate text-[11px] text-muted">
                            {r.employeeNo} · {r.department}
                          </p>
                        </div>
                      </Link>
                    </td>
                    <td className="px-3 py-3 text-right font-medium text-muted tabular-nums">{r.cutoffs}</td>
                    <td className="px-3 py-3 text-right text-ink tabular-nums">{formatPeso(r.basicEarned)}</td>
                    <td className="px-3 py-3 text-right font-medium text-navy tabular-nums">{formatPeso(r.accrued)}</td>
                    <td className="px-3 py-3 text-right text-success tabular-nums">{formatPeso(r.paid)}</td>
                    <td className="py-3 pr-4 pl-3 text-right font-bold text-primary tabular-nums">{formatPeso(r.due)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile rows: zero sideways scrolling */}
          <ul className="divide-y divide-line md:hidden">
            {visible.map((r) => (
              <li key={r.employeeId}>
                <Link
                  to={`/app/employees/${r.employeeId}`}
                  className="flex items-center justify-between gap-3 p-3.5 transition hover:bg-primary-50/30"
                >
                  <div className="flex min-w-0 items-center gap-2.5">
                    <Avatar name={r.name} className="size-9 shrink-0 text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-[13px] font-semibold text-navy">{r.name}</p>
                      <p className="truncate text-[11px] text-muted">
                        {r.department} · {r.cutoffs} cut-off{r.cutoffs === 1 ? '' : 's'}
                      </p>
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <p className="text-[13px] font-bold text-primary tabular-nums">{formatPeso(r.due)}</p>
                    <p className="text-[11px] text-muted tabular-nums">Accrued {formatPeso(r.accrued)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Shared Centered Pagination (20 per page) */}
      {!isLoading && <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />}
    </div>
  )
}

function ThirteenthCard({ row: r }: { row: ThirteenthMonthRow }) {
  const accrued = Number(r.accrued)
  const paid = Number(r.paid)
  const paidPct = accrued > 0 ? Math.min(100, Math.round((paid / accrued) * 100)) : 0
  const isSettled = accrued > 0 && Number(r.due) <= 0

  return (
    <Link
      to={`/app/employees/${r.employeeId}`}
      className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={r.name} className="size-9 shrink-0 text-xs" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold text-navy transition group-hover:text-primary">{r.name}</p>
              <p className="truncate text-[11px] font-medium text-muted tabular-nums">{r.employeeNo}</p>
            </div>
          </div>
          <ArrowRight className="mt-1 size-3.5 shrink-0 text-muted transition group-hover:translate-x-0.5 group-hover:text-primary" />
        </div>

        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex max-w-full items-center gap-1 truncate rounded-lg bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
            <Building2 className="size-3 shrink-0" />
            <span className="truncate">{r.department}</span>
          </span>
          <span className="rounded-lg bg-primary-50/70 px-2 py-0.5 text-[10.5px] font-semibold text-primary tabular-nums">
            {r.cutoffs} cut-off{r.cutoffs === 1 ? '' : 's'}
          </span>
          {r.status === 'resigned' && (
            <Badge size="sm" tone="neutral">
              Resigned
            </Badge>
          )}
        </div>

        <div className="mt-3 grid grid-cols-2 divide-x divide-line border-t border-line pt-2.5">
          <div className="pr-2.5">
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Basic earned</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-ink tabular-nums">{formatPeso(r.basicEarned)}</p>
          </div>
          <div className="pl-2.5">
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Already paid</p>
            <p className="mt-0.5 truncate text-xs font-semibold text-success tabular-nums">{formatPeso(r.paid)}</p>
          </div>
        </div>
      </div>

      <div className="mt-3 space-y-2">
        {paidPct > 0 && (
          <div className="flex items-center gap-2">
            <span className="block h-1.5 flex-1 overflow-hidden rounded-full bg-bg">
              <span className="block h-full rounded-full bg-success" style={{ width: `${paidPct}%` }} />
            </span>
            <span className="text-[10.5px] font-semibold text-success tabular-nums">{paidPct}%</span>
          </div>
        )}

        <div
          className={cn(
            'flex items-center justify-between gap-2 rounded-xl px-3 py-2 transition',
            isSettled ? 'bg-success-50/60' : 'bg-primary-50/60 group-hover:bg-primary-50',
          )}
        >
          <span className="text-[11px] font-semibold text-muted">{isSettled ? 'Settled' : 'Still due'}</span>
          <span className={cn('text-sm font-extrabold tracking-tight tabular-nums', isSettled ? 'text-success' : 'text-primary')}>
            {formatPeso(isSettled ? r.accrued : r.due)}
          </span>
        </div>
      </div>
    </Link>
  )
}

function FinalPays() {
  const { data, isLoading } = useFinalPays()
  const [search, setSearch] = useState('')
  const [statusFilter, setStatusFilter] = useState<FinalStatusFilter>('all')
  const [view, setView] = useState<ViewMode>('cards')
  const [page, setPage] = useState(0)

  const list = data ?? []

  const stats = useMemo(() => {
    const draft = list.filter((f) => f.status === 'draft').length
    const ready = list.filter((f) => f.status === 'approved' || f.status === 'released').length
    return {
      total: list.length,
      draft,
      ready,
      netTotal: sum(list.map((f) => f.netPay)),
    }
  }, [list])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return list.filter((f) => {
      if (statusFilter !== 'all' && f.status !== statusFilter) return false
      if (!q) return true
      return `${f.employeeName} ${f.department}`.toLowerCase().includes(q)
    })
  }, [list, search, statusFilter])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])
  const hasFilters = search.trim() !== '' || statusFilter !== 'all'

  return (
    <div className="space-y-4">
      {/* Unified Guidance + 4-Stat Hairline Strip */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
              <UserMinus className="size-4" />
            </span>
            <div className="min-w-0">
              <p className="text-[13px] font-semibold text-navy">Employee clearance & final pay</p>
              <p className="mt-0.5 text-xs text-muted">
                Start a new final pay computation from any employee’s 201 profile under the Final pay tab.
              </p>
            </div>
          </div>

          <Link
            to="/app/employees"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-line bg-bg/60 px-3 py-1.5 text-xs font-semibold text-navy transition hover:border-primary/40 hover:bg-primary-50/50 hover:text-primary"
          >
            Browse employees <ArrowRight className="size-3.5" />
          </Link>
        </div>

        {isLoading ? (
          <div className="grid grid-cols-2 divide-y divide-line border-t border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            {Array.from({ length: 4 }, (_, i) => (
              <div key={i} className="space-y-2 p-4">
                <Skeleton className="h-3 w-20" />
                <Skeleton className="h-6 w-24" />
              </div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-2 divide-y divide-line border-t border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
            <div className="px-4 py-3">
              <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Total cases</p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{stats.total}</p>
            </div>
            <div className="px-4 py-3">
              <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">In clearance / draft</p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-warning tabular-nums">{stats.draft}</p>
            </div>
            <div className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <CheckCircle2 className="size-3.5 text-success" /> Approved / released
              </p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-success tabular-nums">{stats.ready}</p>
            </div>
            <div className="bg-primary-50/45 px-4 py-3">
              <p className="text-[10.5px] font-bold tracking-wider text-primary uppercase">Total net final pay</p>
              <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">{formatPeso(stats.netTotal)}</p>
            </div>
          </div>
        )}
      </div>

      {/* Filter & View Toolbar */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex-1 sm:max-w-md">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value)
              setPage(0)
            }}
            placeholder="Search employee or department…"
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
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex h-9.5 items-center gap-2 rounded-xl border bg-surface px-3 text-xs font-medium transition outline-none',
                  statusFilter !== 'all'
                    ? 'border-primary/40 bg-primary-50/40 text-primary'
                    : 'border-line text-ink hover:border-primary/40',
                )}
              >
                <Filter className="size-3.5 shrink-0 text-muted" />
                <span>{finalStatusOptions.find((o) => o.value === statusFilter)?.label}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-44 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                {finalStatusOptions.map((opt) => (
                  <DropdownMenu.Item
                    key={opt.value}
                    onSelect={() => {
                      setStatusFilter(opt.value)
                      setPage(0)
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs outline-none transition',
                      statusFilter === opt.value ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', opt.dot)} />
                      {opt.label}
                    </span>
                    {statusFilter === opt.value && <Check className="size-3.5 text-primary" />}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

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

      {/* Content */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="card space-y-3 p-4">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-9 rounded-full" />
                <div className="flex-1 space-y-1.5">
                  <Skeleton className="h-3.5 w-28" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-2 w-full rounded-full" />
              <Skeleton className="h-10 w-full rounded-xl" />
            </div>
          ))}
        </div>
      ) : !filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={UserMinus}
            title={list.length ? 'No matching final pays' : 'No final pays yet'}
            description={
              list.length
                ? 'Try clearing your search or status filter.'
                : 'Open an employee’s 201 profile and switch to the Final pay tab to start separation clearance.'
            }
          />
          {hasFilters ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                setSearch('')
                setStatusFilter('all')
                setPage(0)
              }}
            >
              Reset filters
            </Button>
          ) : (
            <Link to="/app/employees" className="mt-2 inline-block">
              <Button size="sm" variant="soft">
                Open Employees
              </Button>
            </Link>
          )}
        </div>
      ) : view === 'cards' ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {visible.map((f) => {
            const done = f.clearance.filter((c) => c.done).length
            const total = f.clearance.length
            const pct = total ? Math.round((done / total) * 100) : 0
            return (
              <Link
                key={f.employeeId}
                to={`/app/employees/${f.employeeId}?tab=final-pay`}
                className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={f.employeeName ?? 'Employee'} className="size-9 shrink-0 text-xs" />
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-bold text-navy group-hover:text-primary">{f.employeeName}</p>
                        <p className="truncate text-[11px] text-muted">{f.department}</p>
                      </div>
                    </div>
                    <Badge size="sm" tone={finalStatusTone[f.status]}>
                      {f.status}
                    </Badge>
                  </div>

                  <p className="mt-2.5 text-xs text-muted">
                    Last day <b className="font-semibold text-navy">{formatDate(f.separationDate)}</b>
                  </p>

                  {/* Clearance checklist progress */}
                  <div className="mt-3 space-y-1.5">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-medium text-muted">Clearance</span>
                      <span className="font-semibold text-navy tabular-nums">
                        {done} / {total}
                      </span>
                    </div>
                    <div className="h-1.5 w-full overflow-hidden rounded-full bg-bg">
                      <div
                        className={cn('h-full rounded-full transition-all', pct >= 100 ? 'bg-success' : 'bg-primary')}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>

                <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-primary-50/60 px-3 py-2 transition group-hover:bg-primary-50">
                  <span className="text-[11px] font-semibold text-muted">Net final pay</span>
                  <span className="text-sm font-extrabold text-primary tabular-nums">{formatPeso(f.netPay)}</span>
                </div>
              </Link>
            )
          })}
        </div>
      ) : (
        <div className="card overflow-hidden">
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[11px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[32%] py-3 pr-3 pl-4">Employee</th>
                  <th className="w-[18%] px-3 py-3">Last day</th>
                  <th className="w-[20%] px-3 py-3">Clearance</th>
                  <th className="w-[16%] px-3 py-3 text-right">Net final pay</th>
                  <th className="w-[14%] py-3 pr-4 pl-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((f) => {
                  const done = f.clearance.filter((c) => c.done).length
                  const total = f.clearance.length
                  return (
                    <tr key={f.employeeId} className="group transition hover:bg-primary-50/30">
                      <td className="py-3 pr-3 pl-4">
                        <Link to={`/app/employees/${f.employeeId}?tab=final-pay`} className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={f.employeeName ?? 'Employee'} className="size-8 shrink-0 text-[11px]" />
                          <div className="min-w-0">
                            <p className="truncate font-semibold text-navy group-hover:text-primary">{f.employeeName}</p>
                            <p className="truncate text-[11px] text-muted">{f.department}</p>
                          </div>
                        </Link>
                      </td>
                      <td className="truncate px-3 py-3 text-ink">{formatDate(f.separationDate)}</td>
                      <td className="px-3 py-3 font-medium text-navy tabular-nums">
                        {done} / {total} cleared
                      </td>
                      <td className="px-3 py-3 text-right font-bold text-primary tabular-nums">{formatPeso(f.netPay)}</td>
                      <td className="py-3 pr-4 pl-3 text-right">
                        <Badge size="sm" tone={finalStatusTone[f.status]}>
                          {f.status}
                        </Badge>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          <ul className="divide-y divide-line md:hidden">
            {visible.map((f) => {
              const done = f.clearance.filter((c) => c.done).length
              return (
                <li key={f.employeeId}>
                  <Link
                    to={`/app/employees/${f.employeeId}?tab=final-pay`}
                    className="flex items-center justify-between gap-3 p-3.5 transition hover:bg-primary-50/30"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={f.employeeName ?? 'Employee'} className="size-9 shrink-0 text-xs" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-semibold text-navy">{f.employeeName}</p>
                        <p className="truncate text-[11px] text-muted">
                          Last day {formatDate(f.separationDate)} · {done}/{f.clearance.length} cleared
                        </p>
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[13px] font-bold text-primary tabular-nums">{formatPeso(f.netPay)}</p>
                      <Badge size="sm" tone={finalStatusTone[f.status]} className="mt-0.5">
                        {f.status}
                      </Badge>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {!isLoading && <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />}
    </div>
  )
}
