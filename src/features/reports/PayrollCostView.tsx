import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Banknote, Calendar, ChartColumn, ExternalLink, Landmark, TrendingDown, TrendingUp, Wallet } from 'lucide-react'
import { PesoBarChart } from '@/components/charts/Charts'
import { EmptyState } from '@/components/ui/Misc'
import { formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

type SortKey = 'index' | 'employees' | 'gross' | 'extra' | 'employer' | 'cost' | 'net'

type PeriodCostRow = {
  index: number
  periodId: string | null
  status: string
  period: string
  shortLabel: string
  employees: number
  gross: number
  extra: number
  employer: number
  cost: number
  net: number
  deltaPct: number | null
}

function str(v: ReportCell | undefined) {
  return v === null || v === undefined ? '' : String(v).trim()
}

function periodStatusStyle(status: string) {
  const s = status.toLowerCase()
  if (s === 'released') return { label: 'Released', cls: 'bg-success-50 text-success' }
  if (s === 'approved') return { label: 'Approved', cls: 'bg-primary-50 text-primary' }
  if (s === 'review') return { label: 'In review', cls: 'bg-warning-50 text-warning' }
  return { label: s || 'Computed', cls: 'bg-bg text-muted' }
}

/** Executive Payroll Cost report: cut-off total cost trend chart, period-over-period delta, and zero-clip cut-off table. */
export function PayrollCostView({ report, mode }: { report: Report; mode: 'visual' | 'table' }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'index', desc: false })

  const parsed: PeriodCostRow[] = useMemo(() => {
    const raw = report.rows.map((r, index) => {
      const period = str(r.period)
      return {
        index,
        periodId: str(r.periodId) || null,
        status: str(r.status),
        period,
        shortLabel: period.replace(/, \d{4}$/, ''),
        employees: Number(r.employees ?? 0),
        gross: Number(r.gross ?? 0),
        extra: Number(r.extra ?? 0),
        employer: Number(r.employer ?? 0),
        cost: Number(r.cost ?? 0),
        net: Number(r.net ?? 0),
        deltaPct: null as number | null,
      }
    })
    for (let i = 1; i < raw.length; i++) {
      const prev = raw[i - 1].cost
      if (prev > 0) {
        raw[i].deltaPct = Math.round(((raw[i].cost - prev) / prev) * 1000) / 10
      }
    }
    return raw
  }, [report.rows])

  const summary = useMemo(() => {
    const totalCost = parsed.reduce((s, r) => s + r.cost, 0)
    const totalGross = parsed.reduce((s, r) => s + r.gross, 0)
    const totalExtra = parsed.reduce((s, r) => s + r.extra, 0)
    const totalEmployer = parsed.reduce((s, r) => s + r.employer, 0)
    const totalNet = parsed.reduce((s, r) => s + r.net, 0)
    const avgPerCutoff = parsed.length ? totalCost / parsed.length : 0
    const employerPct = totalCost > 0 ? Math.round((totalEmployer / totalCost) * 1000) / 10 : 0
    const totalPayslips = parsed.reduce((s, r) => s + r.employees, 0)
    const avgNetPerPayslip = totalPayslips > 0 ? totalNet / totalPayslips : 0
    return {
      totalCost,
      totalGross,
      totalExtra,
      totalEmployer,
      totalNet,
      avgPerCutoff,
      employerPct,
      avgNetPerPayslip,
    }
  }, [parsed])

  const sorted = useMemo(() => {
    return [...parsed].sort((a, b) => {
      const cmp = a[sort.key] - b[sort.key]
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, sort])

  const chartData = useMemo(
    () =>
      parsed.map((r) => ({
        period: r.shortLabel,
        net: Math.round(r.net * 100) / 100,
        deductions: Math.max(0, Math.round((r.gross - r.net) * 100) / 100),
        employer: Math.round(r.employer * 100) / 100,
      })),
    [parsed],
  )

  const toggleSort = (key: SortKey, defaultDesc = true) => {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: defaultDesc }))
  }

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={Wallet}
          title="No payroll cut-offs in this range"
          description="Adjust the From / To dates above to include cut-offs in review, approved, or released status."
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="bg-primary-50/40 px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-primary uppercase">
            <Wallet className="size-3.5" /> Total payroll cost
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">
            {formatPeso(summary.totalCost.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            {parsed.length} cut-off{parsed.length === 1 ? '' : 's'} · avg {formatPeso(summary.avgPerCutoff.toFixed(0))}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Calendar className="size-3.5 text-primary" /> Gross &amp; bonuses
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.totalGross.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            {summary.totalExtra > 0 ? `Includes ${formatPeso(summary.totalExtra.toFixed(2))} extra/13th` : 'No bonuses in range'}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Landmark className="size-3.5 text-violet-600 dark:text-violet-300" /> Employer contributions
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.totalEmployer.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">{summary.employerPct}% of total payroll cost</p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Banknote className="size-3.5 text-success" /> Total net paid
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.totalNet.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            Avg {formatPeso(summary.avgNetPerPayslip.toFixed(0))} / payslip
          </p>
        </div>
      </div>

      {/* Stacked Cut-Off Cost Trend Chart */}
      {mode === 'visual' && (
        <div className="card overflow-hidden">
          <div className="flex items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2.5">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <ChartColumn className="size-4" />
              </span>
              <div>
                <h3 className="text-[13.5px] font-bold text-navy">Total cost breakdown per cut-off</h3>
                <p className="text-[11px] text-muted">
                  Net pay disbursed, taxes &amp; deductions (gross pay), plus employer statutory contributions
                </p>
              </div>
            </div>
          </div>
          <div className="p-4">
            <PesoBarChart
              data={chartData}
              xKey="period"
              height={250}
              series={[
                { key: 'net', name: 'Net paid' },
                { key: 'deductions', name: 'Tax & deductions' },
                { key: 'employer', name: 'Employer contrib' },
              ]}
            />
          </div>
        </div>
      )}

      {/* Zero-Clip Cut-Off Cost Table */}
      <div className="card overflow-hidden">
        <div className="hidden lg:block">
          <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <th className="w-[24%] py-3 pr-2 pl-4">
                  <SortBtn label="Cut-off" active={sort.key === 'index'} desc={sort.desc} onClick={() => toggleSort('index', false)} />
                </th>
                <th className="w-[8%] px-2 py-3 text-right">
                  <SortBtn label="Staff" align="right" active={sort.key === 'employees'} desc={sort.desc} onClick={() => toggleSort('employees')} />
                </th>
                <th className="w-[13%] px-2 py-3 text-right">
                  <SortBtn label="Gross pay" align="right" active={sort.key === 'gross'} desc={sort.desc} onClick={() => toggleSort('gross')} />
                </th>
                <th className="w-[12%] px-2 py-3 text-right">
                  <SortBtn label="13th / Bonus" align="right" active={sort.key === 'extra'} desc={sort.desc} onClick={() => toggleSort('extra')} />
                </th>
                <th className="w-[12%] px-2 py-3 text-right">
                  <SortBtn label="ER contrib" align="right" active={sort.key === 'employer'} desc={sort.desc} onClick={() => toggleSort('employer')} />
                </th>
                <th className="w-[17%] px-2 py-3 text-right">
                  <SortBtn label="Total cost" align="right" active={sort.key === 'cost'} desc={sort.desc} onClick={() => toggleSort('cost')} />
                </th>
                <th className="w-[14%] py-3 pr-4 pl-2 text-right">
                  <SortBtn label="Net paid" align="right" active={sort.key === 'net'} desc={sort.desc} onClick={() => toggleSort('net')} />
                </th>
              </tr>
            </thead>

            <tbody className="divide-y divide-line">
              {sorted.map((row) => {
                const st = row.status ? periodStatusStyle(row.status) : null
                return (
                  <tr key={row.periodId ?? row.period} className="group transition hover:bg-primary-50/35">
                    <td className="py-2.5 pr-2 pl-4">
                      <div className="flex min-w-0 items-center gap-2">
                        {row.periodId ? (
                          <Link
                            to={`/app/periods/${row.periodId}`}
                            className="inline-flex min-w-0 items-center gap-1 font-bold text-navy transition group-hover:text-primary"
                          >
                            <span className="truncate">{row.period}</span>
                            <ExternalLink className="size-3 shrink-0 opacity-0 transition group-hover:opacity-100" />
                          </Link>
                        ) : (
                          <span className="truncate font-bold text-navy">{row.period}</span>
                        )}
                        {st && (
                          <span className={cn('shrink-0 rounded-full px-1.5 py-0.25 text-[9.5px] font-bold', st.cls)}>
                            {st.label}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-muted tabular-nums">{row.employees}</td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">
                      {formatPeso(row.gross.toFixed(2))}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                      {row.extra > 0 ? (
                        <span className="font-semibold text-violet-600 dark:text-violet-300">
                          {formatPeso(row.extra.toFixed(2))}
                        </span>
                      ) : (
                        <span className="text-muted/60">—</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">
                      {formatPeso(row.employer.toFixed(2))}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                      <div className="inline-flex items-center justify-end gap-1.5">
                        <span className="font-extrabold text-navy">{formatPeso(row.cost.toFixed(2))}</span>
                        {row.deltaPct !== null && Math.abs(row.deltaPct) >= 0.1 && (
                          <span
                            title="Change vs previous cut-off"
                            className={cn(
                              'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.25 text-[9.5px] font-bold',
                              row.deltaPct > 0 ? 'bg-warning-50 text-warning' : 'bg-success-50 text-success',
                            )}
                          >
                            {row.deltaPct > 0 ? <TrendingUp className="size-2.5" /> : <TrendingDown className="size-2.5" />}
                            {row.deltaPct > 0 ? `+${row.deltaPct}%` : `${row.deltaPct}%`}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-2.5 pr-4 pl-2 text-right font-bold whitespace-nowrap text-primary tabular-nums">
                      {formatPeso(row.net.toFixed(2))}
                    </td>
                  </tr>
                )
              })}
            </tbody>

            <tfoot className="border-t-2 border-line bg-bg/70 text-xs font-extrabold text-navy">
              <tr>
                <td className="py-3 pr-2 pl-4" colSpan={2}>
                  Total ({parsed.length} cut-off{parsed.length === 1 ? '' : 's'})
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalGross.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalExtra.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalEmployer.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalCost.toFixed(2))}
                </td>
                <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap text-primary tabular-nums">
                  {formatPeso(summary.totalNet.toFixed(2))}
                </td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile / Tablet Stacked Cards */}
        <ul className="divide-y divide-line lg:hidden">
          {sorted.map((row) => (
            <li key={row.periodId ?? row.period} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                {row.periodId ? (
                  <Link to={`/app/periods/${row.periodId}`} className="font-bold text-navy hover:text-primary">
                    {row.period}
                  </Link>
                ) : (
                  <p className="font-bold text-navy">{row.period}</p>
                )}
                <span className="rounded-full bg-bg px-2 py-0.5 text-[11px] font-semibold text-muted tabular-nums">
                  {row.employees} emp
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-bg/60 p-2.5 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">Gross</p>
                  <p className="font-semibold text-ink tabular-nums">{formatPeso(row.gross.toFixed(2))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">ER Contrib</p>
                  <p className="font-semibold text-muted tabular-nums">{formatPeso(row.employer.toFixed(2))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">Total Cost</p>
                  <p className="font-extrabold text-navy tabular-nums">{formatPeso(row.cost.toFixed(2))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">Net Paid</p>
                  <p className="font-bold text-primary tabular-nums">{formatPeso(row.net.toFixed(2))}</p>
                </div>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  )
}

function SortBtn({
  label,
  active,
  desc,
  align = 'left',
  onClick,
}: {
  label: string
  active: boolean
  desc: boolean
  align?: 'left' | 'right'
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 uppercase transition hover:text-primary',
        align === 'right' && 'ml-auto justify-end',
        active && 'text-primary',
      )}
    >
      <span>{label}</span>
      {active && <span>{desc ? '↓' : '↑'}</span>}
    </button>
  )
}
