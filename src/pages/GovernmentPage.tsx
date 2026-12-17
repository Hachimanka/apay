import { useEffect, useMemo, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import {
  Calendar,
  Check,
  ChevronDown,
  Download,
  FileSpreadsheet,
  HeartPulse,
  Home,
  Info,
  Landmark,
  Receipt,
  Scale,
  Search,
  Shield,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { periodStatusLabel } from '@/components/shared/StatusBadges'
import { usePayrollLines, usePeriods } from '@/services/queries'
import type { PayrollPeriod, PeriodStatus } from '@/services/types'
import { BIR_SEMI_MONTHLY, PAGIBIG, PHILHEALTH, SSS, sum } from '@/lib/payroll'
import { downloadCsv } from '@/lib/csv'
import { formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'

const pct = (v: string) => `${Number((Number(v) * 100).toFixed(2))}%`
const PAGE_SIZE = 20

type TabKey = 'summary' | 'employees' | 'rates'

const statusDot: Record<PeriodStatus, string> = {
  draft: 'bg-slate-400',
  computed: 'bg-sky-500',
  review: 'bg-amber-500',
  approved: 'bg-violet-500',
  released: 'bg-emerald-500',
}

type AgencyRow = {
  id: 'sss' | 'philhealth' | 'pagibig' | 'bir'
  agency: string
  short: string
  note: string
  icon: LucideIcon
  iconBg: string
  barColor: string
  employee: string
  employer: string
  total: string
}

export function GovernmentPage() {
  const periodsQuery = usePeriods()
  const computedPeriods = useMemo(() => (periodsQuery.data ?? []).filter((p) => p.headcount > 0), [periodsQuery.data])

  const [periodId, setPeriodId] = useState('')
  const [tab, setTab] = useState<TabKey>('summary')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)

  useEffect(() => {
    if (!periodId && computedPeriods.length) setPeriodId(computedPeriods[0].id)
  }, [periodId, computedPeriods])

  const { data: lines, isLoading } = usePayrollLines(periodId)
  const activePeriod = computedPeriods.find((p) => p.id === periodId)
  const allLines = lines ?? []
  const loading = periodsQuery.isLoading || (!!periodId && isLoading)

  const agencies: AgencyRow[] = useMemo(() => {
    const sssEe = sum(allLines.map((l) => l.sss))
    const sssEr = sum(allLines.map((l) => l.employer.sss))
    const phEe = sum(allLines.map((l) => l.philhealth))
    const phEr = sum(allLines.map((l) => l.employer.philhealth))
    const piEe = sum(allLines.map((l) => l.pagibig))
    const piEr = sum(allLines.map((l) => l.employer.pagibig))
    const birEe = sum(allLines.map((l) => l.withholdingTax))

    return [
      {
        id: 'sss',
        agency: 'SSS',
        short: 'Social Security',
        note: '5% EE · 10% ER',
        icon: Shield,
        iconBg: 'bg-primary-50 text-primary',
        barColor: 'bg-primary',
        employee: sssEe,
        employer: sssEr,
        total: sum([sssEe, sssEr]),
      },
      {
        id: 'philhealth',
        agency: 'PhilHealth',
        short: 'Health Insurance',
        note: '50% EE · 50% ER',
        icon: HeartPulse,
        iconBg: 'bg-success-50 text-success',
        barColor: 'bg-success',
        employee: phEe,
        employer: phEr,
        total: sum([phEe, phEr]),
      },
      {
        id: 'pagibig',
        agency: 'Pag-IBIG (HDMF)',
        short: 'Housing Fund',
        note: '2% EE · 2% ER',
        icon: Home,
        iconBg: 'bg-warning-50 text-warning',
        barColor: 'bg-warning',
        employee: piEe,
        employer: piEr,
        total: sum([piEe, piEr]),
      },
      {
        id: 'bir',
        agency: 'BIR Withholding Tax',
        short: 'Income Tax (TRAIN)',
        note: 'Employee share only',
        icon: Receipt,
        iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300',
        barColor: 'bg-violet-500',
        employee: birEe,
        employer: '0.00',
        total: birEe,
      },
    ]
  }, [allLines])

  const totals = useMemo(() => {
    const employee = sum(agencies.map((a) => a.employee))
    const employer = sum(agencies.map((a) => a.employer))
    const grand = sum([employee, employer])
    return { employee, employer, grand }
  }, [agencies])

  const filteredLines = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return allLines
    return allLines.filter((l) => `${l.name} ${l.employeeNo} ${l.department}`.toLowerCase().includes(q))
  }, [allLines, search])

  const totalPages = Math.max(1, Math.ceil(filteredLines.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visibleLines = useMemo(() => filteredLines.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filteredLines, safePage])

  const exportCsv = () => {
    if (!allLines.length) return
    downloadCsv(
      `gov-remittance-${periodId}.csv`,
      allLines.map((l) => ({
        'Employee No': l.employeeNo,
        Name: l.name,
        Department: l.department,
        'SSS EE': l.sss,
        'SSS ER': l.employer.sss,
        'PhilHealth EE': l.philhealth,
        'PhilHealth ER': l.employer.philhealth,
        'Pag-IBIG EE': l.pagibig,
        'Pag-IBIG ER': l.employer.pagibig,
        'Withholding Tax': l.withholdingTax,
      })),
    )
  }

  return (
    <div className="space-y-4">
      {/* Compact Header with Custom Cut-off Picker & Export */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Compliance</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy sm:text-[26px]">Government Deductions</h1>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
            Statutory contributions and BIR withholding tax to remit per cut-off.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <PeriodDropdown
            periods={computedPeriods}
            value={periodId}
            loading={periodsQuery.isLoading}
            onChange={(id) => {
              setPeriodId(id)
              setPage(0)
            }}
          />
          <Button variant="outline" size="sm" className="h-9 px-3 text-xs" disabled={!allLines.length} onClick={exportCsv}>
            <Download className="size-3.5" /> Export per employee
          </Button>
        </div>
      </div>

      {/* 4 Agency Remittance Cards (4 per row on desktop) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="card space-y-3 p-4">
              <div className="flex items-center gap-2.5">
                <Skeleton className="size-9 rounded-xl" />
                <div className="space-y-1.5">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3 w-20" />
                </div>
              </div>
              <Skeleton className="h-7 w-28" />
              <div className="grid grid-cols-2 gap-2 border-t border-line pt-2.5">
                <Skeleton className="h-7 w-full" />
                <Skeleton className="h-7 w-full" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-4">
          {agencies.map((a) => {
            const Icon = a.icon
            const grandNum = Number(totals.grand)
            const sharePct = grandNum > 0 ? Math.round((Number(a.total) / grandNum) * 100) : 0
            return (
              <div key={a.id} className="card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl', a.iconBg)}>
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <p className="truncate text-[13.5px] font-bold text-navy">{a.agency}</p>
                        <p className="truncate text-[11px] text-muted">{a.note}</p>
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-bold text-muted tabular-nums">
                      {sharePct}%
                    </span>
                  </div>

                  <p className="mt-3 text-2xl font-extrabold tracking-tight text-navy tabular-nums">{formatPeso(a.total)}</p>
                  <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg">
                    <div className={cn('h-full rounded-full transition-all', a.barColor)} style={{ width: `${sharePct}%` }} />
                  </div>
                </div>

                <div className="mt-3 grid grid-cols-2 divide-x divide-line border-t border-line pt-2.5">
                  <div className="pr-2.5">
                    <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Employee</p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-ink tabular-nums">{formatPeso(a.employee)}</p>
                  </div>
                  <div className="pl-2.5">
                    <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Employer</p>
                    <p className="mt-0.5 truncate text-xs font-semibold text-muted tabular-nums">
                      {a.id === 'bir' ? '—' : formatPeso(a.employer)}
                    </p>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Unified Total Remittance Hairline Strip + Tabbed Content Card */}
      <div className="card overflow-hidden">
        {/* Hairline Totals Strip */}
        <div className="grid grid-cols-2 divide-y divide-line border-b border-line lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <div className="px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <Users className="size-3.5 text-primary" /> Employees covered
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {loading ? '—' : allLines.length}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Total employee share</p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {loading ? '—' : formatPeso(totals.employee)}
            </p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Total employer share</p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {loading ? '—' : formatPeso(totals.employer)}
            </p>
          </div>
          <div className="bg-primary-50/45 px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-primary uppercase">
              <Landmark className="size-3.5" /> Total to remit
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">
              {loading ? '—' : formatPeso(totals.grand)}
            </p>
          </div>
        </div>

        {/* Tab Header Bar */}
        <div className="flex flex-col gap-2.5 border-b border-line p-3.5 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex flex-wrap items-center gap-1 rounded-xl bg-bg p-1">
            {(
              [
                ['summary', 'Remittance summary', Landmark],
                ['employees', 'Per-employee breakdown', FileSpreadsheet],
                ['rates', 'Contribution tables & TRAIN', Scale],
              ] as const
            ).map(([key, label, Icon]) => (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                  tab === key ? 'bg-surface text-primary shadow-xs' : 'text-muted hover:text-navy',
                )}
              >
                <Icon className="size-3.5" />
                <span>{label}</span>
              </button>
            ))}
          </div>

          {tab === 'employees' && (
            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(0)
                }}
                placeholder="Search employee…"
                className="h-9 w-full rounded-xl border border-line bg-bg/50 pr-8 pl-8.5 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:bg-surface focus:ring-2 focus:ring-primary/15"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setPage(0)
                  }}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-muted hover:text-navy"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          )}

          {tab === 'summary' && activePeriod && (
            <span className="text-xs font-medium text-muted">
              Cut-off: <b className="text-navy">{activePeriod.label}</b>
            </span>
          )}
        </div>

        {/* Tab 1: Remittance Summary */}
        {tab === 'summary' &&
          (loading ? (
            <div className="space-y-2.5 p-4">
              {Array.from({ length: 5 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !allLines.length ? (
            <div className="p-6">
              <EmptyState
                icon={Landmark}
                title="No computed payroll data"
                description="Compute a payroll cut-off first to generate statutory remittance totals."
              />
            </div>
          ) : (
            <>
              <div className="hidden sm:block">
                <table className="w-full table-fixed border-collapse text-left text-[13px]">
                  <thead>
                    <tr className="border-b border-line bg-bg/60 text-[11px] font-bold tracking-wider text-muted uppercase">
                      <th className="w-[37%] py-3 pr-3 pl-5">Agency</th>
                      <th className="w-[21%] px-3 py-3 text-right">Employee share</th>
                      <th className="w-[21%] px-3 py-3 text-right">Employer share</th>
                      <th className="w-[21%] py-3 pr-5 pl-3 text-right">Total to remit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {agencies.map((r) => {
                      const Icon = r.icon
                      return (
                        <tr key={r.id} className="transition hover:bg-primary-50/30">
                          <td className="py-3 pr-3 pl-5">
                            <div className="flex items-center gap-2.5">
                              <span className={cn('flex size-7 shrink-0 items-center justify-center rounded-lg', r.iconBg)}>
                                <Icon className="size-3.5" />
                              </span>
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-navy">{r.agency}</p>
                                <p className="truncate text-[11px] text-muted">{r.short}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-3 py-3 text-right text-ink tabular-nums">{formatPeso(r.employee)}</td>
                          <td className="px-3 py-3 text-right text-muted tabular-nums">
                            {r.id === 'bir' ? '—' : formatPeso(r.employer)}
                          </td>
                          <td className="py-3 pr-5 pl-3 text-right font-bold text-navy tabular-nums">{formatPeso(r.total)}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                  <tfoot>
                    <tr className="border-t-2 border-line bg-bg/70 font-bold">
                      <td className="py-3.5 pr-3 pl-5 text-navy">Total statutory remittance</td>
                      <td className="px-3 py-3.5 text-right text-navy tabular-nums">{formatPeso(totals.employee)}</td>
                      <td className="px-3 py-3.5 text-right text-navy tabular-nums">{formatPeso(totals.employer)}</td>
                      <td className="py-3.5 pr-5 pl-3 text-right text-base font-extrabold text-primary tabular-nums">
                        {formatPeso(totals.grand)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* Mobile Summary Rows */}
              <ul className="divide-y divide-line sm:hidden">
                {agencies.map((r) => {
                  const Icon = r.icon
                  return (
                    <li key={r.id} className="space-y-1.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 font-semibold text-navy">
                          <span className={cn('flex size-7 items-center justify-center rounded-lg', r.iconBg)}>
                            <Icon className="size-3.5" />
                          </span>
                          {r.agency}
                        </span>
                        <span className="font-bold text-navy tabular-nums">{formatPeso(r.total)}</span>
                      </div>
                      <div className="flex justify-between text-xs text-muted tabular-nums">
                        <span>EE {formatPeso(r.employee)}</span>
                        <span>ER {r.id === 'bir' ? '—' : formatPeso(r.employer)}</span>
                      </div>
                    </li>
                  )
                })}
                <li className="flex items-center justify-between bg-primary-50/45 p-4 font-bold">
                  <span className="text-navy">Total to remit</span>
                  <span className="text-base font-extrabold text-primary tabular-nums">{formatPeso(totals.grand)}</span>
                </li>
              </ul>
            </>
          ))}

        {/* Tab 2: Per-Employee Breakdown (Zero sideways scroll) */}
        {tab === 'employees' &&
          (loading ? (
            <div className="space-y-2.5 p-4">
              {Array.from({ length: 8 }, (_, i) => (
                <Skeleton key={i} className="h-10 w-full" />
              ))}
            </div>
          ) : !filteredLines.length ? (
            <div className="p-6 text-center">
              <EmptyState
                icon={Search}
                title="No matching employees"
                description="Try searching another employee name, ID, or department."
              />
            </div>
          ) : (
            <>
              <div className="hidden lg:block">
                <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                  <thead>
                    <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                      <th className="w-[26%] py-3 pr-2 pl-4">Employee</th>
                      <th className="w-[14%] px-2 py-3 text-right">SSS (EE / ER)</th>
                      <th className="w-[15%] px-2 py-3 text-right">PhilHealth (EE / ER)</th>
                      <th className="w-[14%] px-2 py-3 text-right">Pag-IBIG (EE / ER)</th>
                      <th className="w-[15%] px-2 py-3 text-right">BIR Tax</th>
                      <th className="w-[16%] py-3 pr-4 pl-2 text-right">Total Remit</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {visibleLines.map((l) => {
                      const rowTotal = sum([
                        l.sss,
                        l.employer.sss,
                        l.philhealth,
                        l.employer.philhealth,
                        l.pagibig,
                        l.employer.pagibig,
                        l.withholdingTax,
                      ])
                      return (
                        <tr key={l.employeeId} className="transition hover:bg-primary-50/30">
                          <td className="py-2.5 pr-2 pl-4">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Avatar name={l.name} className="size-8 shrink-0 text-[11px]" />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-navy">{l.name}</p>
                                <p className="truncate text-[11px] text-muted">{l.department}</p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums">
                            <span className="block font-medium text-ink">{formatPeso(l.sss)}</span>
                            <span className="block text-[10.5px] text-muted">ER {formatPeso(l.employer.sss)}</span>
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums">
                            <span className="block font-medium text-ink">{formatPeso(l.philhealth)}</span>
                            <span className="block text-[10.5px] text-muted">ER {formatPeso(l.employer.philhealth)}</span>
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums">
                            <span className="block font-medium text-ink">{formatPeso(l.pagibig)}</span>
                            <span className="block text-[10.5px] text-muted">ER {formatPeso(l.employer.pagibig)}</span>
                          </td>
                          <td className="px-2 py-2.5 text-right font-medium text-ink tabular-nums">
                            {formatPeso(l.withholdingTax)}
                          </td>
                          <td className="py-2.5 pr-4 pl-2 text-right font-bold text-primary tabular-nums">
                            {formatPeso(rowTotal)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>

              {/* Tablet / Mobile per-employee cards */}
              <ul className="divide-y divide-line lg:hidden">
                {visibleLines.map((l) => {
                  const rowTotal = sum([
                    l.sss,
                    l.employer.sss,
                    l.philhealth,
                    l.employer.philhealth,
                    l.pagibig,
                    l.employer.pagibig,
                    l.withholdingTax,
                  ])
                  return (
                    <li key={l.employeeId} className="space-y-2.5 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={l.name} className="size-8 shrink-0 text-[11px]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold text-navy">{l.name}</p>
                            <p className="truncate text-[11px] text-muted">
                              {l.employeeNo} · {l.department}
                            </p>
                          </div>
                        </div>
                        <div className="shrink-0 text-right">
                          <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Remit</p>
                          <p className="text-sm font-bold text-primary tabular-nums">{formatPeso(rowTotal)}</p>
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-2 rounded-xl bg-bg/60 p-2.5 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">SSS (EE/ER)</p>
                          <p className="font-medium text-ink tabular-nums">
                            {formatPeso(l.sss)} / {formatPeso(l.employer.sss)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">PhilHealth</p>
                          <p className="font-medium text-ink tabular-nums">
                            {formatPeso(l.philhealth)} / {formatPeso(l.employer.philhealth)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">Pag-IBIG</p>
                          <p className="font-medium text-ink tabular-nums">
                            {formatPeso(l.pagibig)} / {formatPeso(l.employer.pagibig)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">BIR Tax</p>
                          <p className="font-medium text-ink tabular-nums">{formatPeso(l.withholdingTax)}</p>
                        </div>
                      </div>
                    </li>
                  )
                })}
              </ul>
            </>
          ))}

        {/* Tab 3: Contribution Tables & TRAIN */}
        {tab === 'rates' && (
          <div className="space-y-5 p-4 sm:p-5">
            <div className="grid gap-3.5 md:grid-cols-3">
              <RateCard
                title="SSS"
                subtitle="Social Security System"
                icon={Shield}
                iconBg="bg-primary-50 text-primary"
                rows={[
                  ['Total contribution rate', pct(SSS.rate)],
                  ['Employee / Employer', `${pct(SSS.employeeRate)} / ${pct(SSS.employerRate)}`],
                  ['Monthly salary credit', `${formatPeso(SSS.mscMin)} – ${formatPeso(SSS.mscMax)}`],
                ]}
              />
              <RateCard
                title="PhilHealth"
                subtitle="National Health Insurance"
                icon={HeartPulse}
                iconBg="bg-success-50 text-success"
                rows={[
                  ['Premium rate', pct(PHILHEALTH.rate)],
                  ['Employee / Employer', '50% / 50%'],
                  ['Salary floor – ceiling', `${formatPeso(PHILHEALTH.floor)} – ${formatPeso(PHILHEALTH.ceiling)}`],
                ]}
              />
              <RateCard
                title="Pag-IBIG (HDMF)"
                subtitle="Home Development Mutual Fund"
                icon={Home}
                iconBg="bg-warning-50 text-warning"
                rows={[
                  ['Employee / Employer', `${pct(PAGIBIG.employeeRate)} / ${pct(PAGIBIG.employerRate)}`],
                  ['Max fund salary', formatPeso(PAGIBIG.maxFundSalary)],
                  ['Max monthly EE share', formatPeso(Number(PAGIBIG.maxFundSalary) * Number(PAGIBIG.employeeRate))],
                ]}
              />
            </div>

            <div className="overflow-hidden rounded-2xl border border-line">
              <div className="flex items-center justify-between border-b border-line bg-bg/60 px-4 py-3">
                <div className="flex items-center gap-2">
                  <Receipt className="size-4 text-violet-600 dark:text-violet-300" />
                  <h3 className="text-xs font-bold text-navy sm:text-[13px]">BIR Withholding Tax — Semi-Monthly (TRAIN)</h3>
                </div>
                <span className="text-[11px] font-medium text-muted">Per cut-off taxable income</span>
              </div>

              <table className="w-full table-fixed border-collapse text-left text-xs sm:text-[13px]">
                <thead>
                  <tr className="border-b border-line text-[10.5px] font-bold tracking-wider text-muted uppercase">
                    <th className="w-[46%] py-2.5 pr-3 pl-4">Taxable income over</th>
                    <th className="w-[27%] px-3 py-2.5 text-right">Fixed tax</th>
                    <th className="w-[27%] py-2.5 pr-4 pl-3 text-right">+ Rate on excess</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {BIR_SEMI_MONTHLY.map((b) => (
                    <tr key={b.over} className="hover:bg-primary-50/25">
                      <td className="py-2.5 pr-3 pl-4 font-medium text-navy tabular-nums">
                        {Number(b.over) === 0 ? '₱0 (up to ₱10,417)' : `Over ${formatPeso(b.over)}`}
                      </td>
                      <td className="px-3 py-2.5 text-right text-ink tabular-nums">{formatPeso(b.base)}</td>
                      <td className="py-2.5 pr-4 pl-3 text-right font-semibold text-primary tabular-nums">{pct(b.rate)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <p className="flex items-start gap-2 rounded-xl border border-warning/20 bg-warning-50/70 px-3.5 py-2.5 text-xs text-warning">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>
                Rates follow the 2025 Philippine statutory schedules. Always confirm against the latest SSS, PhilHealth, Pag-IBIG, and BIR circulars before each payroll year.
              </span>
            </p>
          </div>
        )}
      </div>

      {/* Centered Pagination for Per-Employee Tab */}
      {tab === 'employees' && !loading && (
        <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filteredLines.length} onPageChange={setPage} />
      )}
    </div>
  )
}

function RateCard({
  title,
  subtitle,
  icon: Icon,
  iconBg,
  rows,
}: {
  title: string
  subtitle: string
  icon: LucideIcon
  iconBg: string
  rows: [string, string][]
}) {
  return (
    <div className="rounded-2xl border border-line bg-bg/35 p-4">
      <div className="flex items-center gap-2.5">
        <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-xl', iconBg)}>
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <p className="truncate text-[13.5px] font-bold text-navy">{title}</p>
          <p className="truncate text-[11px] text-muted">{subtitle}</p>
        </div>
      </div>
      <dl className="mt-3.5 space-y-2 border-t border-line pt-3 text-xs">
        {rows.map(([k, v]) => (
          <div key={k} className="flex items-baseline justify-between gap-2">
            <dt className="text-muted">{k}</dt>
            <dd className="text-right font-semibold text-navy tabular-nums">{v}</dd>
          </div>
        ))}
      </dl>
    </div>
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
