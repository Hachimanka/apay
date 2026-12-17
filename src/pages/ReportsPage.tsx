import { useMemo, useState } from 'react'
import { useQueries } from '@tanstack/react-query'
import {
  Calendar,
  ChartColumn,
  Download,
  FileSpreadsheet,
  FolderOpen,
  Landmark,
  Receipt,
  Users,
  Wallet,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { PesoBarChart } from '@/components/charts/Charts'
import { ReportLibrary } from '@/features/reports/ReportLibrary'
import { api } from '@/services/api'
import { keys, usePeriods } from '@/services/queries'
import { downloadCsv } from '@/lib/csv'
import { formatPeso } from '@/lib/format'
import { sum } from '@/lib/payroll'
import { cn } from '@/lib/cn'

type TabKey = 'library' | 'trends' | 'exports'

export function ReportsPage() {
  const [tab, setTab] = useState<TabKey>('library')
  const periods = usePeriods()
  const computed = useMemo(() => [...(periods.data ?? [])].filter((p) => p.headcount > 0).reverse(), [periods.data])
  const lineQueries = useQueries({
    queries: computed.map((p) => ({ queryKey: keys.lines(p.id), queryFn: () => api.getPayrollLines(p.id) })),
  })
  const ready = !periods.isLoading && lineQueries.every((q) => !q.isLoading)

  const rows = useMemo(
    () =>
      computed.map((p, i) => {
        const lines = lineQueries[i]?.data ?? []
        const contributions = sum(lines.flatMap((l) => [l.sss, l.philhealth, l.pagibig]))
        const tax = sum(lines.map((l) => l.withholdingTax))
        return {
          period: p.label.replace(/, \d{4}$/, ''),
          fullLabel: p.label,
          net: Number(p.net),
          tax: Number(tax),
          contributions: Number(contributions),
          gross: p.gross,
          employer: p.employerContributions,
          headcount: p.headcount,
        }
      }),
    [computed, lineQueries],
  )

  const ytdTotals = useMemo(
    () => ({
      gross: sum(rows.map((r) => r.gross)),
      net: sum(rows.map((r) => r.net.toFixed(2))),
      statutory: sum(rows.flatMap((r) => [r.tax.toFixed(2), r.contributions.toFixed(2), r.employer])),
    }),
    [rows],
  )

  const latestPeriod = computed.at(-1)
  const latestLines = lineQueries.at(-1)?.data ?? []

  const quickExports = [
    {
      icon: FileSpreadsheet,
      iconBg: 'bg-primary-50 text-primary',
      badge: `${rows.length} cut-off${rows.length === 1 ? '' : 's'}`,
      title: 'Payroll summary',
      text: 'Gross pay, net pay, withholding tax, and employee/employer statutory contributions per cut-off.',
      file: 'payroll-summary.csv',
      disabled: !ready || !rows.length,
      data: () =>
        rows.map((r) => ({
          Period: r.fullLabel,
          Employees: r.headcount,
          Gross: r.gross,
          'Net Pay': r.net.toFixed(2),
          'Withholding Tax': r.tax.toFixed(2),
          'EE Contributions': r.contributions.toFixed(2),
          'ER Contributions': r.employer,
        })),
    },
    {
      icon: Landmark,
      iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300',
      badge: 'BIR 1604-C',
      title: 'Alphalist (BIR 1604-C)',
      text: 'Year-to-date gross compensation and total income tax withheld aggregated per employee.',
      file: 'alphalist.csv',
      disabled: !ready || !rows.length,
      data: () => alphalist(lineQueries.map((q) => q.data ?? [])),
    },
    {
      icon: Users,
      iconBg: 'bg-success-50 text-success',
      badge: latestPeriod ? latestPeriod.label : 'Latest cut-off',
      title: 'Bank payroll file',
      text: `Net pay disbursement list for ${latestLines.length} employee${latestLines.length === 1 ? '' : 's'} from the latest computed cut-off.`,
      file: 'bank-file.csv',
      disabled: !ready || !latestLines.length,
      data: () => latestLines.map((l) => ({ 'Employee No': l.employeeNo, Name: l.name, 'Net Pay': l.netPay })),
    },
  ]

  return (
    <div className="space-y-4">
      {/* Compact Header with Inline 3-Tab Switcher */}
      <div className="flex flex-col gap-3 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Compliance</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy sm:text-[26px]">Reports</h1>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
            Workforce, attendance, government, and payroll reports — open any report to filter, sort, print, or export CSV.
          </p>
        </div>

        <div className="inline-flex h-10 shrink-0 items-center gap-1 self-start rounded-xl border border-line bg-surface p-1 shadow-xs lg:self-auto">
          {(
            [
              ['library', 'Report library', FolderOpen],
              ['trends', 'Payroll trends', ChartColumn],
              ['exports', 'Quick exports', Download],
            ] as const
          ).map(([key, label, Icon]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded-lg px-3 text-xs font-semibold whitespace-nowrap transition',
                tab === key ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
              )}
            >
              <Icon className="size-3.5" />
              <span>{label}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Tab 1: Report Library */}
      {tab === 'library' && <ReportLibrary />}

      {/* Tab 2: Payroll Trends */}
      {tab === 'trends' && (
        <div className="space-y-4">
          {/* 4-stat Hairline KPI Strip */}
          {!ready ? (
            <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              {Array.from({ length: 4 }, (_, i) => (
                <div key={i} className="space-y-2 p-4">
                  <Skeleton className="h-3 w-20" />
                  <Skeleton className="h-6 w-28" />
                </div>
              ))}
            </div>
          ) : (
            <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
              <div className="px-4 py-3">
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <Calendar className="size-3.5 text-primary" /> Computed cut-offs
                </p>
                <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{rows.length}</p>
              </div>
              <div className="px-4 py-3">
                <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Total gross pay</p>
                <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{formatPeso(ytdTotals.gross)}</p>
              </div>
              <div className="px-4 py-3">
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <Receipt className="size-3.5 text-violet-600 dark:text-violet-300" /> Tax & statutory
                </p>
                <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{formatPeso(ytdTotals.statutory)}</p>
              </div>
              <div className="bg-primary-50/45 px-4 py-3">
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-primary uppercase">
                  <Wallet className="size-3.5" /> Total net disbursed
                </p>
                <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">{formatPeso(ytdTotals.net)}</p>
              </div>
            </div>
          )}

          {/* Chart + Zero-Clip Table */}
          <div className="card overflow-hidden">
            <div className="flex flex-col gap-2 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="flex items-center gap-2 text-sm font-bold text-navy">
                  <ChartColumn className="size-4 text-primary" /> Where each cut-off’s gross pay goes
                </h2>
                <p className="mt-0.5 text-xs text-muted">
                  Net pay to employees, withholding tax, and employee-share contributions (SSS, PhilHealth, Pag-IBIG). Loans are excluded.
                </p>
              </div>
              {rows.length > 0 && (
                <Button
                  variant="outline"
                  size="sm"
                  className="h-8.5 shrink-0 px-3 text-xs"
                  onClick={() => downloadCsv(quickExports[0].file, quickExports[0].data())}
                >
                  <Download className="size-3.5" /> Export summary
                </Button>
              )}
            </div>

            <div className="p-4 sm:p-5">
              {!ready ? (
                <Skeleton className="h-72 w-full rounded-xl" />
              ) : !rows.length ? (
                <EmptyState
                  icon={ChartColumn}
                  title="No computed cut-offs yet"
                  description="Compute a payroll cut-off to see payroll cost and remittance trends."
                />
              ) : (
                <PesoBarChart
                  data={rows}
                  xKey="period"
                  height={280}
                  series={[
                    { key: 'net', name: 'Net pay' },
                    { key: 'tax', name: 'Withholding tax' },
                    { key: 'contributions', name: 'Contributions' },
                  ]}
                />
              )}
            </div>

            {ready && rows.length > 0 && (
              <div className="border-t border-line">
                {/* Desktop table: proportional widths, zero sideways scroll */}
                <div className="hidden lg:block">
                  <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                    <thead>
                      <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                        <th className="w-[22%] py-3 pr-2 pl-4">Cut-off</th>
                        <th className="w-[9%] px-2 py-3 text-right">Headcount</th>
                        <th className="w-[14%] px-2 py-3 text-right">Gross</th>
                        <th className="w-[14%] px-2 py-3 text-right">Net pay</th>
                        <th className="w-[13%] px-2 py-3 text-right">Tax</th>
                        <th className="w-[14%] px-2 py-3 text-right">Contrib (EE)</th>
                        <th className="w-[14%] py-3 pr-4 pl-2 text-right">Employer</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {rows.map((r) => (
                        <tr key={r.fullLabel} className="transition hover:bg-primary-50/30">
                          <td className="truncate py-2.5 pr-2 pl-4 font-semibold text-navy">{r.fullLabel}</td>
                          <td className="px-2 py-2.5 text-right text-muted tabular-nums">{r.headcount}</td>
                          <td className="px-2 py-2.5 text-right text-ink tabular-nums">{formatPeso(r.gross)}</td>
                          <td className="px-2 py-2.5 text-right font-bold text-primary tabular-nums">{formatPeso(r.net)}</td>
                          <td className="px-2 py-2.5 text-right text-ink tabular-nums">{formatPeso(r.tax)}</td>
                          <td className="px-2 py-2.5 text-right text-ink tabular-nums">{formatPeso(r.contributions)}</td>
                          <td className="py-2.5 pr-4 pl-2 text-right text-muted tabular-nums">{formatPeso(r.employer)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Mobile/Tablet stacked rows: zero sideways scroll */}
                <ul className="divide-y divide-line lg:hidden">
                  {rows.map((r) => (
                    <li key={r.fullLabel} className="space-y-2 p-4">
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-[13px] font-bold text-navy">{r.fullLabel}</p>
                        <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-muted tabular-nums">
                          {r.headcount} emp
                        </span>
                      </div>
                      <div className="grid grid-cols-2 gap-2 rounded-xl bg-bg/60 p-2.5 text-xs sm:grid-cols-4">
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">Gross</p>
                          <p className="font-semibold text-ink tabular-nums">{formatPeso(r.gross)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">Net pay</p>
                          <p className="font-bold text-primary tabular-nums">{formatPeso(r.net)}</p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">Tax / EE</p>
                          <p className="font-medium text-ink tabular-nums">
                            {formatPeso(r.tax)} / {formatPeso(r.contributions)}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] font-semibold text-muted uppercase">Employer</p>
                          <p className="font-medium text-muted tabular-nums">{formatPeso(r.employer)}</p>
                        </div>
                      </div>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Quick CSV Exports */}
      {tab === 'exports' && (
        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {quickExports.map(({ icon: Icon, iconBg, badge, title, text, file, disabled, data }) => (
            <div key={title} className="card flex flex-col justify-between p-5">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', iconBg)}>
                    <Icon className="size-5" />
                  </span>
                  <span className="rounded-full bg-bg px-2.5 py-0.5 text-[11px] font-semibold text-muted">{badge}</span>
                </div>
                <p className="mt-4 text-[15px] font-bold text-navy">{title}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted sm:text-[13px]">{text}</p>
              </div>

              <div className="mt-5 border-t border-line pt-3.5">
                <Button variant="outline" size="sm" className="w-full" disabled={disabled} onClick={() => downloadCsv(file, data())}>
                  <Download className="size-3.5" /> Download CSV
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

function alphalist(perPeriod: Awaited<ReturnType<typeof api.getPayrollLines>>[]) {
  const byEmp = new Map<string, { name: string; gross: string[]; tax: string[] }>()
  for (const lines of perPeriod)
    for (const l of lines) {
      const e = byEmp.get(l.employeeNo) ?? { name: l.name, gross: [], tax: [] }
      e.gross.push(l.grossPay)
      e.tax.push(l.withholdingTax)
      byEmp.set(l.employeeNo, e)
    }
  return [...byEmp].map(([no, e]) => ({
    'Employee No': no,
    Name: e.name,
    'Gross Compensation': sum(e.gross),
    'Tax Withheld': sum(e.tax),
  }))
}
