import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  Building2,
  ChartColumn,
  Check,
  ChevronDown,
  Clock,
  ExternalLink,
  Moon,
  Sparkles,
  Timer,
  X,
} from 'lucide-react'
import { PesoBarChart } from '@/components/charts/Charts'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

const PAGE_SIZE = 20

type PremiumBucket = 'all' | 'overtime' | 'holiday' | 'night'
type SortKey = 'total' | 'hours' | 'overtime' | 'holiday' | 'night' | 'name'

type OtRow = {
  employeeId: string | null
  employeeNo: string
  position: string
  avatarVersion: string | null
  name: string
  department: string
  hours: number
  overtime: number
  holiday: number
  night: number
  total: number
}

function str(v: ReportCell | undefined) {
  return v === null || v === undefined ? '' : String(v).trim()
}

function OtAvatar({ row }: { row: OtRow }) {
  if (row.employeeId && row.avatarVersion) {
    return (
      <EmployeeAvatar
        employee={{ id: row.employeeId, fullName: row.name, avatarVersion: row.avatarVersion }}
        className="size-8 shrink-0 text-[11px] ring-2"
      />
    )
  }
  return <Avatar name={row.name} className="size-8 shrink-0 text-[11px] ring-2" />
}

/** Executive Overtime & Premium Pay report: KPI breakdown, dept & top-earner charts, bucket/dept filters, and zero-clip table. */
export function OvertimeCostView({ report, mode }: { report: Report; mode: 'visual' | 'table' }) {
  const [bucket, setBucket] = useState<PremiumBucket>('all')
  const [deptFilter, setDeptFilter] = useState<string>('ALL')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'total', desc: true })
  const [page, setPage] = useState(0)

  const parsed: OtRow[] = useMemo(
    () =>
      report.rows.map((r) => ({
        employeeId: str(r.employeeId) || null,
        employeeNo: str(r.employeeNo),
        position: str(r.position),
        avatarVersion: str(r.avatarVersion) || null,
        name: str(r.name),
        department: str(r.department) || 'No department',
        hours: Number(r.hours ?? 0),
        overtime: Number(r.overtime ?? 0),
        holiday: Number(r.holiday ?? 0),
        night: Number(r.night ?? 0),
        total: Number(r.total ?? 0),
      })),
    [report.rows],
  )

  const summary = useMemo(() => {
    const total = parsed.reduce((s, r) => s + r.total, 0)
    const hours = Math.round(parsed.reduce((s, r) => s + r.hours, 0) * 10) / 10
    const overtime = parsed.reduce((s, r) => s + r.overtime, 0)
    const holiday = parsed.reduce((s, r) => s + r.holiday, 0)
    const night = parsed.reduce((s, r) => s + r.night, 0)
    const avgRate = hours > 0 ? overtime / hours : 0
    const otPct = total > 0 ? Math.round((overtime / total) * 100) : 0
    const holidayPct = total > 0 ? Math.round((holiday / total) * 100) : 0
    const nightPct = Math.max(0, 100 - otPct - holidayPct)
    const otCount = parsed.filter((r) => r.overtime > 0).length
    const holidayCount = parsed.filter((r) => r.holiday > 0).length
    const nightCount = parsed.filter((r) => r.night > 0).length
    return { total, hours, overtime, holiday, night, avgRate, otPct, holidayPct, nightPct, otCount, holidayCount, nightCount }
  }, [parsed])

  const deptBreakdown = useMemo(() => {
    const map = new Map<string, { count: number; total: number; hours: number }>()
    for (const r of parsed) {
      const cur = map.get(r.department) ?? { count: 0, total: 0, hours: 0 }
      cur.count += 1
      cur.total += r.total
      cur.hours += r.hours
      map.set(r.department, cur)
    }
    return [...map.entries()]
      .map(([department, d]) => ({
        department,
        count: d.count,
        total: d.total,
        hours: Math.round(d.hours * 10) / 10,
        share: summary.total > 0 ? Math.round((d.total / summary.total) * 1000) / 10 : 0,
      }))
      .sort((a, b) => b.total - a.total || a.department.localeCompare(b.department))
  }, [parsed, summary.total])

  const topChartData = useMemo(
    () =>
      [...parsed]
        .sort((a, b) => b.total - a.total)
        .slice(0, 8)
        .map((r) => {
          const parts = r.name.split(' ')
          const shortName = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : r.name
          return {
            name: shortName,
            overtime: Math.round(r.overtime * 100) / 100,
            holiday: Math.round(r.holiday * 100) / 100,
            night: Math.round(r.night * 100) / 100,
          }
        }),
    [parsed],
  )

  const filtered = useMemo(() => {
    const list = parsed.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false
      if (bucket === 'overtime' && !(r.overtime > 0)) return false
      if (bucket === 'holiday' && !(r.holiday > 0)) return false
      if (bucket === 'night' && !(r.night > 0)) return false
      return true
    })
    return [...list].sort((a, b) => {
      const cmp = sort.key === 'name' ? a.name.localeCompare(b.name) : a[sort.key] - b[sort.key]
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, deptFilter, bucket, sort])

  const filteredTotals = useMemo(
    () => ({
      hours: Math.round(filtered.reduce((s, r) => s + r.hours, 0) * 10) / 10,
      overtime: filtered.reduce((s, r) => s + r.overtime, 0),
      holiday: filtered.reduce((s, r) => s + r.holiday, 0),
      night: filtered.reduce((s, r) => s + r.night, 0),
      total: filtered.reduce((s, r) => s + r.total, 0),
    }),
    [filtered],
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const toggleSort = (key: SortKey, defaultDesc = true) => {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: defaultDesc }))
    setPage(0)
  }

  const hasFilters = bucket !== 'all' || deptFilter !== 'ALL'

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={Timer}
          title="No overtime or premium pay in this range"
          description="Try widening the From / To date range to view overtime, holiday, and night differential costs."
        />
      </div>
    )
  }

  const maxDeptTotal = Math.max(...deptBreakdown.map((d) => d.total), 1)
  const maxEmpTotal = Math.max(...parsed.map((r) => r.total), 1)
  const topDept = deptBreakdown[0] ?? null

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="bg-warning-50/40 px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-warning uppercase">
            <Timer className="size-3.5" /> Total premium pay
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.total.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            Across {parsed.length} employee{parsed.length === 1 ? '' : 's'}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Clock className="size-3.5 text-primary" /> Approved OT hours
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{summary.hours} hrs</p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            {summary.hours > 0 ? `OT pay avg ${formatPeso(summary.avgRate.toFixed(0))}/hr` : 'No approved OT logs in range'}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Sparkles className="size-3.5 text-primary" /> Premium mix
          </p>
          <div className="mt-1.5 flex items-center justify-between gap-1 text-[11px] font-semibold text-navy tabular-nums">
            <span>OT {summary.otPct}%</span>
            <span>Hol {summary.holidayPct}%</span>
            <span>ND {summary.nightPct}%</span>
          </div>
          <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-bg">
            {summary.otPct > 0 && <div className="h-full bg-primary" style={{ width: `${summary.otPct}%` }} />}
            {summary.holidayPct > 0 && <div className="h-full bg-warning" style={{ width: `${summary.holidayPct}%` }} />}
            {summary.nightPct > 0 && <div className="h-full flex-1 bg-success" />}
          </div>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Building2 className="size-3.5 text-primary" /> Highest department
          </p>
          <p className="mt-1 truncate text-base font-extrabold tracking-tight text-navy">
            {topDept ? topDept.department : '—'}
          </p>
          {topDept && (
            <p className="text-[11px] font-medium text-muted tabular-nums">
              {formatPeso(topDept.total.toFixed(2))} ({topDept.share}%)
            </p>
          )}
        </div>
      </div>

      {/* Visual Insights Row */}
      {mode === 'visual' && (
        <div className="grid gap-4 lg:grid-cols-2">
          {/* Left: Premium Pay by Department */}
          <div className="card flex flex-col justify-between p-4">
            <div>
              <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-warning-50 text-warning">
                    <Building2 className="size-4" />
                  </span>
                  <div>
                    <h3 className="text-[13.5px] font-bold text-navy">Premium pay by department</h3>
                    <p className="text-[11px] text-muted">Click a department to filter employees below</p>
                  </div>
                </div>
                {deptFilter !== 'ALL' && (
                  <button
                    type="button"
                    onClick={() => {
                      setDeptFilter('ALL')
                      setPage(0)
                    }}
                    className="rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary-50"
                  >
                    Clear
                  </button>
                )}
              </div>

              <ul className="mt-3.5 space-y-2.5">
                {deptBreakdown.map((d) => {
                  const active = deptFilter === d.department
                  const widthPct = Math.max(5, Math.round((d.total / maxDeptTotal) * 100))
                  return (
                    <li key={d.department}>
                      <button
                        type="button"
                        onClick={() => {
                          setDeptFilter((cur) => (cur === d.department ? 'ALL' : d.department))
                          setPage(0)
                        }}
                        className={cn(
                          'w-full rounded-xl p-1.5 text-left transition',
                          active ? 'bg-primary-50/75 ring-1 ring-primary/35' : 'hover:bg-bg/70',
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span className="truncate font-semibold text-navy">
                            {d.department}{' '}
                            <span className="font-normal text-muted tabular-nums">
                              ({d.count} emp{d.hours > 0 ? ` · ${d.hours}h` : ''})
                            </span>
                          </span>
                          <span className="shrink-0 text-[11.5px] tabular-nums">
                            <b className="font-bold text-navy">{formatPeso(d.total.toFixed(2))}</b>
                            <span className="ml-1 text-muted">({d.share}%)</span>
                          </span>
                        </div>
                        <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                          <div className="h-full rounded-full bg-warning transition-all" style={{ width: `${widthPct}%` }} />
                        </div>
                      </button>
                    </li>
                  )
                })}
              </ul>
            </div>
          </div>

          {/* Right: Top Premium Pay Earners Stacked Chart */}
          <div className="card flex flex-col justify-between p-4">
            <div className="flex items-center gap-2.5 border-b border-line pb-3">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <ChartColumn className="size-4" />
              </span>
              <div>
                <h3 className="text-[13.5px] font-bold text-navy">Top premium-pay earners</h3>
                <p className="text-[11px] text-muted">Stacked by overtime, holiday / rest-day, and night differential</p>
              </div>
            </div>
            <div className="pt-3">
              <PesoBarChart
                data={topChartData}
                xKey="name"
                height={235}
                series={[
                  { key: 'overtime', name: 'Overtime pay' },
                  { key: 'holiday', name: 'Holiday / rest-day' },
                  { key: 'night', name: 'Night diff' },
                ]}
              />
            </div>
          </div>
        </div>
      )}

      {/* Single-Row Filter Bar + Zero-Clip Employee Premium Pay Table */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5 print:hidden">
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-bg/60 p-0.5">
            {(
              [
                ['all', 'All', parsed.length],
                ['overtime', 'Overtime', summary.otCount],
                ['holiday', 'Holiday / Rest', summary.holidayCount],
                ['night', 'Night diff', summary.nightCount],
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setBucket(key)
                  setPage(0)
                }}
                className={cn(
                  'inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  bucket === key ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                )}
              >
                {key === 'night' && <Moon className="size-3" />}
                <span>{label}</span>
                <span className="rounded-full bg-bg px-1.5 py-0.25 text-[10px] font-bold text-muted tabular-nums">
                  {count}
                </span>
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {deptBreakdown.length > 1 && (
              <DM.Root>
                <DM.Trigger asChild>
                  <button
                    type="button"
                    className={cn(
                      'inline-flex h-8.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                      deptFilter === 'ALL'
                        ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                        : 'border-primary/40 bg-primary-50/75 text-primary',
                    )}
                  >
                    <Building2 className="size-3.5 text-primary" />
                    <span className="max-w-36 truncate">{deptFilter === 'ALL' ? 'All departments' : deptFilter}</span>
                    <ChevronDown className="size-3.5 text-muted" />
                  </button>
                </DM.Trigger>
                <DM.Portal>
                  <DM.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 max-h-72 w-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
                  >
                    <DM.Item
                      onSelect={() => {
                        setDeptFilter('ALL')
                        setPage(0)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                        deptFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span>All departments</span>
                      {deptFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                    </DM.Item>
                    <DM.Separator className="my-1 h-px bg-line" />
                    {deptBreakdown.map((d) => (
                      <DM.Item
                        key={d.department}
                        onSelect={() => {
                          setDeptFilter(d.department)
                          setPage(0)
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                          deptFilter === d.department ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                        )}
                      >
                        <span className="truncate">{d.department}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                            {d.count}
                          </span>
                          {deptFilter === d.department && <Check className="size-3.5 text-primary" />}
                        </span>
                      </DM.Item>
                    ))}
                  </DM.Content>
                </DM.Portal>
              </DM.Root>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setBucket('all')
                  setDeptFilter('ALL')
                  setPage(0)
                }}
                className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-bg/60 px-2.5 text-xs font-semibold text-muted transition hover:border-primary/40 hover:text-navy"
              >
                <X className="size-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        {!filtered.length ? (
          <div className="p-6 text-center">
            <EmptyState
              icon={Timer}
              title="No employees match these filters"
              description="Try switching back to All or clearing the department filter."
            />
          </div>
        ) : (
          <>
            {/* Zero-Clip Desktop Table */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                    <th className="w-[27%] py-3 pr-2 pl-4">
                      <SortBtn label="Employee" active={sort.key === 'name'} desc={sort.desc} onClick={() => toggleSort('name', false)} />
                    </th>
                    <th className="w-[10%] px-2 py-3 text-right">
                      <SortBtn label="OT hrs" align="right" active={sort.key === 'hours'} desc={sort.desc} onClick={() => toggleSort('hours')} />
                    </th>
                    <th className="w-[14%] px-2 py-3 text-right">
                      <SortBtn label="Overtime" align="right" active={sort.key === 'overtime'} desc={sort.desc} onClick={() => toggleSort('overtime')} />
                    </th>
                    <th className="w-[14%] px-2 py-3 text-right">
                      <SortBtn label="Holiday / RD" align="right" active={sort.key === 'holiday'} desc={sort.desc} onClick={() => toggleSort('holiday')} />
                    </th>
                    <th className="w-[13%] px-2 py-3 text-right">
                      <SortBtn label="Night diff" align="right" active={sort.key === 'night'} desc={sort.desc} onClick={() => toggleSort('night')} />
                    </th>
                    <th className="w-[22%] py-3 pr-4 pl-2 text-right">
                      <SortBtn label="Total premium" align="right" active={sort.key === 'total'} desc={sort.desc} onClick={() => toggleSort('total')} />
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visible.map((row) => {
                    const barPct = Math.max(5, Math.round((row.total / maxEmpTotal) * 100))
                    return (
                      <tr key={row.employeeId ?? row.name} className="group transition hover:bg-primary-50/35">
                        <td className="py-2.5 pr-2 pl-4">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <OtAvatar row={row} />
                            <div className="min-w-0">
                              {row.employeeId ? (
                                <Link
                                  to={`/app/employees/${row.employeeId}`}
                                  className="inline-flex max-w-full items-center gap-1 font-bold text-navy transition group-hover:text-primary"
                                >
                                  <span className="truncate">{row.name}</span>
                                  <ExternalLink className="size-3 shrink-0 opacity-0 transition group-hover:opacity-100" />
                                </Link>
                              ) : (
                                <p className="truncate font-bold text-navy">{row.name}</p>
                              )}
                              <p className="truncate text-[11px] text-muted">
                                {row.department}
                                {row.position ? ` · ${row.position}` : ''}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {row.hours > 0 ? (
                            <span className="inline-block rounded-full bg-bg px-2 py-0.5 text-[11px] font-bold text-navy">
                              {row.hours}h
                            </span>
                          ) : (
                            <span className="text-muted/60">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {row.overtime > 0 ? (
                            <span className="font-semibold text-ink">{formatPeso(row.overtime.toFixed(2))}</span>
                          ) : (
                            <span className="text-muted/60">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {row.holiday > 0 ? (
                            <span className="font-semibold text-ink">{formatPeso(row.holiday.toFixed(2))}</span>
                          ) : (
                            <span className="text-muted/60">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {row.night > 0 ? (
                            <span className="font-semibold text-ink">{formatPeso(row.night.toFixed(2))}</span>
                          ) : (
                            <span className="text-muted/60">—</span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 pl-2">
                          <div className="flex items-center justify-end gap-2.5">
                            <div className="hidden h-2 w-16 overflow-hidden rounded-full bg-bg xl:block">
                              <div className="h-full rounded-full bg-warning" style={{ width: `${barPct}%` }} />
                            </div>
                            <span className="font-extrabold whitespace-nowrap text-navy tabular-nums">
                              {formatPeso(row.total.toFixed(2))}
                            </span>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="border-t-2 border-line bg-bg/70 text-xs font-extrabold text-navy">
                  <tr>
                    <td className="py-3 pr-2 pl-4">
                      Total ({filtered.length} employee{filtered.length === 1 ? '' : 's'})
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">{filteredTotals.hours}h</td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.overtime.toFixed(2))}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.holiday.toFixed(2))}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.night.toFixed(2))}
                    </td>
                    <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap text-warning tabular-nums">
                      {formatPeso(filteredTotals.total.toFixed(2))}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile / Tablet Compact Rows */}
            <ul className="divide-y divide-line lg:hidden">
              {visible.map((row) => (
                <li key={row.employeeId ?? row.name} className="space-y-2 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <OtAvatar row={row} />
                      <div className="min-w-0">
                        {row.employeeId ? (
                          <Link
                            to={`/app/employees/${row.employeeId}`}
                            className="block truncate text-[13px] font-bold text-navy hover:text-primary"
                          >
                            {row.name}
                          </Link>
                        ) : (
                          <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
                        )}
                        <p className="truncate text-[11px] text-muted">
                          {row.department}
                          {row.hours > 0 ? ` · ${row.hours}h OT` : ''}
                        </p>
                      </div>
                    </div>
                    <span className="shrink-0 text-xs font-extrabold text-navy tabular-nums">
                      {formatPeso(row.total.toFixed(2))}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-bg/55 px-3 py-1.5 text-[11px] text-muted tabular-nums">
                    <span>OT {formatPeso(row.overtime.toFixed(2))}</span>
                    <span>Hol {formatPeso(row.holiday.toFixed(2))}</span>
                    <span>ND {formatPeso(row.night.toFixed(2))}</span>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </div>

      <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} className="print:hidden" />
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
