import { useMemo, useState } from 'react'
import { Building2, ChartColumn, Layers, Users, Wallet } from 'lucide-react'
import { PesoBarChart } from '@/components/charts/Charts'
import { EmptyState } from '@/components/ui/Misc'
import { formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

type SortKey = 'department' | 'employees' | 'basic' | 'overtime' | 'gross' | 'employer' | 'cost' | 'perHead'

type CostRow = {
  department: string
  employees: number
  basic: number
  overtime: number
  gross: number
  employer: number
  cost: number
  share: number
  perHead: number
}

const DEPT_COLORS = [
  { dot: 'bg-primary', bar: 'bg-primary' },
  { dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
  { dot: 'bg-violet-500', bar: 'bg-violet-500' },
  { dot: 'bg-amber-500', bar: 'bg-amber-500' },
  { dot: 'bg-rose-500', bar: 'bg-rose-500' },
  { dot: 'bg-sky-500', bar: 'bg-sky-500' },
  { dot: 'bg-indigo-500', bar: 'bg-indigo-500' },
]

function str(v: ReportCell | undefined) {
  return v === null || v === undefined ? '' : String(v).trim()
}

/** Executive Cost Center report: department spend share, stacked cost composition chart, and zero-clip cost table. */
export function CostCenterView({ report, mode }: { report: Report; mode: 'visual' | 'table' }) {
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'cost', desc: true })
  const [highlightDept, setHighlightDept] = useState<string | null>(null)

  const parsed: CostRow[] = useMemo(
    () =>
      report.rows.map((r) => {
        const employees = Number(r.employees ?? 0)
        const cost = Number(r.cost ?? 0)
        return {
          department: str(r.department) || 'Unassigned',
          employees,
          basic: Number(r.basic ?? 0),
          overtime: Number(r.overtime ?? 0),
          gross: Number(r.gross ?? 0),
          employer: Number(r.employer ?? 0),
          cost,
          share: Number(r.share ?? 0),
          perHead: employees > 0 ? cost / employees : 0,
        }
      }),
    [report.rows],
  )

  const summary = useMemo(() => {
    const totalCost = parsed.reduce((s, r) => s + r.cost, 0)
    const totalBasic = parsed.reduce((s, r) => s + r.basic, 0)
    const totalOt = parsed.reduce((s, r) => s + r.overtime, 0)
    const totalGross = parsed.reduce((s, r) => s + r.gross, 0)
    const totalEmployer = parsed.reduce((s, r) => s + r.employer, 0)
    const totalHeads = parsed.reduce((s, r) => s + r.employees, 0)
    const avgPerHead = totalHeads > 0 ? totalCost / totalHeads : 0
    const employerPct = totalCost > 0 ? Math.round((totalEmployer / totalCost) * 1000) / 10 : 0
    const top = [...parsed].sort((a, b) => b.cost - a.cost)[0] ?? null
    return { totalCost, totalBasic, totalOt, totalGross, totalEmployer, totalHeads, avgPerHead, employerPct, top }
  }, [parsed])

  const sorted = useMemo(() => {
    return [...parsed].sort((a, b) => {
      const cmp =
        sort.key === 'department' ? a.department.localeCompare(b.department) : a[sort.key] - b[sort.key]
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, sort])

  const chartData = useMemo(
    () =>
      [...parsed]
        .sort((a, b) => b.cost - a.cost)
        .map((r) => ({
          department: r.department.replace(/\s*Department$/i, ''),
          basic: Math.round(r.basic * 100) / 100,
          otherGross: Math.max(0, Math.round((r.gross - r.basic) * 100) / 100),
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
          icon={Building2}
          title="No cost center data for these dates"
          description="Expand the From / To range to include cut-offs in review, approved, or released status."
        />
      </div>
    )
  }

  const maxShare = Math.max(...parsed.map((r) => r.share), 1)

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
            {parsed.length} department{parsed.length === 1 ? '' : 's'} · {summary.totalHeads} employees
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Building2 className="size-3.5 text-primary" /> Largest cost center
          </p>
          <p className="mt-1 truncate text-base font-extrabold tracking-tight text-navy">
            {summary.top ? summary.top.department : '—'}
          </p>
          {summary.top && (
            <p className="text-[11px] font-medium text-muted tabular-nums">
              {formatPeso(summary.top.cost.toFixed(2))} ({summary.top.share}%)
            </p>
          )}
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Users className="size-3.5 text-primary" /> Avg. cost / employee
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.avgPerHead.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">Across covered cut-offs</p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Layers className="size-3.5 text-violet-600 dark:text-violet-300" /> Employer share &amp; OT
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.totalEmployer.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            {summary.employerPct}% ER load · OT {formatPeso(summary.totalOt.toFixed(2))}
          </p>
        </div>
      </div>

      {/* Visual Insights Row */}
      {mode === 'visual' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Left: Cost Share by Department */}
          <div className="card flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                    <Building2 className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-[13.5px] font-bold text-navy">Spend share by department</h3>
                    <p className="text-[11px] text-muted">Click a department to highlight its row below</p>
                  </div>
                </div>
                {highlightDept && (
                  <button
                    type="button"
                    onClick={() => setHighlightDept(null)}
                    className="rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary-50"
                  >
                    Clear
                  </button>
                )}
              </div>

              <ul className="mt-3.5 space-y-2.5">
                {[...parsed]
                  .sort((a, b) => b.cost - a.cost)
                  .map((row, idx) => {
                    const tone = DEPT_COLORS[idx % DEPT_COLORS.length]
                    const active = highlightDept === row.department
                    const widthPct = Math.max(5, Math.round((row.share / maxShare) * 100))
                    return (
                      <li key={row.department}>
                        <button
                          type="button"
                          onClick={() => setHighlightDept((cur) => (cur === row.department ? null : row.department))}
                          className={cn(
                            'w-full rounded-xl p-1.5 text-left transition',
                            active ? 'bg-primary-50/75 ring-1 ring-primary/35' : 'hover:bg-bg/70',
                          )}
                        >
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="flex min-w-0 items-center gap-2 font-semibold text-navy">
                              <span className={cn('size-2 shrink-0 rounded-full', tone.dot)} />
                              <span className="truncate">{row.department}</span>
                              <span className="shrink-0 font-normal text-muted tabular-nums">({row.employees})</span>
                            </span>
                            <span className="shrink-0 text-[11.5px] tabular-nums">
                              <b className="font-bold text-navy">{formatPeso(row.cost.toFixed(2))}</b>
                              <span className="ml-1 text-muted">({row.share}%)</span>
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                            <div className={cn('h-full rounded-full transition-all', tone.bar)} style={{ width: `${widthPct}%` }} />
                          </div>
                        </button>
                      </li>
                    )
                  })}
              </ul>
            </div>
          </div>

          {/* Right: Stacked Cost Composition Chart */}
          <div className="card flex flex-col justify-between p-4">
            <div className="flex items-center gap-2.5 border-b border-line pb-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning">
                <ChartColumn className="size-4" />
              </span>
              <div>
                <h3 className="text-[13.5px] font-bold text-navy">Cost composition</h3>
                <p className="text-[11px] text-muted">Basic pay, overtime / allowances, and employer statutory share</p>
              </div>
            </div>
            <div className="pt-3">
              <PesoBarChart
                data={chartData}
                xKey="department"
                height={240}
                series={[
                  { key: 'basic', name: 'Basic pay' },
                  { key: 'otherGross', name: 'OT & other earnings' },
                  { key: 'employer', name: 'Employer contrib' },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Zero-Clip Department Cost Table */}
      <div className="card overflow-hidden">
        <div className="hidden lg:block">
          <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
            <thead>
              <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <th className="w-[21%] py-3 pr-2 pl-4">
                  <SortBtn label="Department" active={sort.key === 'department'} desc={sort.desc} onClick={() => toggleSort('department', false)} />
                </th>
                <th className="w-[7%] px-2 py-3 text-right">
                  <SortBtn label="Staff" align="right" active={sort.key === 'employees'} desc={sort.desc} onClick={() => toggleSort('employees')} />
                </th>
                <th className="w-[12%] px-2 py-3 text-right">
                  <SortBtn label="Basic pay" align="right" active={sort.key === 'basic'} desc={sort.desc} onClick={() => toggleSort('basic')} />
                </th>
                <th className="w-[10%] px-2 py-3 text-right">
                  <SortBtn label="Overtime" align="right" active={sort.key === 'overtime'} desc={sort.desc} onClick={() => toggleSort('overtime')} />
                </th>
                <th className="w-[12%] px-2 py-3 text-right">
                  <SortBtn label="Gross pay" align="right" active={sort.key === 'gross'} desc={sort.desc} onClick={() => toggleSort('gross')} />
                </th>
                <th className="w-[11%] px-2 py-3 text-right">
                  <SortBtn label="ER contrib" align="right" active={sort.key === 'employer'} desc={sort.desc} onClick={() => toggleSort('employer')} />
                </th>
                <th className="w-[13%] px-2 py-3 text-right">
                  <SortBtn label="Total cost" align="right" active={sort.key === 'cost'} desc={sort.desc} onClick={() => toggleSort('cost')} />
                </th>
                <th className="w-[14%] py-3 pr-4 pl-2 text-right">
                  <SortBtn label="Share / Avg" align="right" active={sort.key === 'perHead'} desc={sort.desc} onClick={() => toggleSort('perHead')} />
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {sorted.map((row, idx) => {
                const tone = DEPT_COLORS[idx % DEPT_COLORS.length]
                const highlighted = highlightDept === row.department
                return (
                  <tr
                    key={row.department}
                    onClick={() => setHighlightDept((cur) => (cur === row.department ? null : row.department))}
                    className={cn(
                      'cursor-pointer transition hover:bg-primary-50/35',
                      highlighted && 'bg-primary-50/65',
                    )}
                  >
                    <td className="py-2.5 pr-2 pl-4">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className={cn('size-2.5 shrink-0 rounded-full', tone.dot)} />
                        <span className="truncate font-bold text-navy">{row.department}</span>
                      </div>
                    </td>
                    <td className="px-2 py-2.5 text-right font-semibold text-muted tabular-nums">{row.employees}</td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">
                      {formatPeso(row.basic.toFixed(2))}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                      {row.overtime > 0 ? (
                        <span className="font-semibold text-warning">{formatPeso(row.overtime.toFixed(2))}</span>
                      ) : (
                        <span className="text-muted/60">—</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">
                      {formatPeso(row.gross.toFixed(2))}
                    </td>
                    <td className="px-2 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">
                      {formatPeso(row.employer.toFixed(2))}
                    </td>
                    <td className="px-2 py-2.5 text-right font-extrabold whitespace-nowrap text-navy tabular-nums">
                      {formatPeso(row.cost.toFixed(2))}
                    </td>
                    <td className="py-2.5 pr-4 pl-2 text-right whitespace-nowrap tabular-nums">
                      <p className="font-bold text-primary">{row.share}%</p>
                      <p className="text-[10.5px] text-muted">{formatPeso(row.perHead.toFixed(0))}/emp</p>
                    </td>
                  </tr>
                )
              })}
            </tbody>
            <tfoot className="border-t-2 border-line bg-bg/70 text-xs font-extrabold text-navy">
              <tr>
                <td className="py-3 pr-2 pl-4">Total</td>
                <td className="px-2 py-3 text-right tabular-nums">{summary.totalHeads}</td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalBasic.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalOt.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalGross.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                  {formatPeso(summary.totalEmployer.toFixed(2))}
                </td>
                <td className="px-2 py-3 text-right whitespace-nowrap text-primary tabular-nums">
                  {formatPeso(summary.totalCost.toFixed(2))}
                </td>
                <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap tabular-nums">100%</td>
              </tr>
            </tfoot>
          </table>
        </div>

        {/* Mobile / Tablet Stacked Cards */}
        <ul className="divide-y divide-line lg:hidden">
          {sorted.map((row) => (
            <li key={row.department} className="space-y-2 p-4">
              <div className="flex items-center justify-between gap-2">
                <p className="font-bold text-navy">{row.department}</p>
                <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold text-primary tabular-nums">
                  {row.share}% · {row.employees} emp
                </span>
              </div>
              <div className="grid grid-cols-2 gap-2 rounded-xl bg-bg/60 p-2.5 text-xs sm:grid-cols-4">
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">Basic</p>
                  <p className="font-semibold text-ink tabular-nums">{formatPeso(row.basic.toFixed(2))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">Gross</p>
                  <p className="font-semibold text-ink tabular-nums">{formatPeso(row.gross.toFixed(2))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">ER Share</p>
                  <p className="font-semibold text-muted tabular-nums">{formatPeso(row.employer.toFixed(2))}</p>
                </div>
                <div>
                  <p className="text-[10px] font-bold text-muted uppercase">Total Cost</p>
                  <p className="font-extrabold text-primary tabular-nums">{formatPeso(row.cost.toFixed(2))}</p>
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
