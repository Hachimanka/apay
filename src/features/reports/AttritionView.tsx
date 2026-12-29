import { useMemo, useState } from 'react'
import {
  Area,
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  type TooltipContentProps,
} from 'recharts'
import {
  CalendarRange,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  UserMinus,
  UserPlus,
  Users,
} from 'lucide-react'
import { EmptyState } from '@/components/ui/Misc'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
const MONTHS_FULL = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
]

type AttritionRow = {
  month: string
  year: string
  monthNum: number
  shortLabel: string
  fullLabel: string
  start: number
  hires: number
  separations: number
  net: number
  end: number
  rate: number
  hiredNames: string[]
  separatedNames: string[]
}

function str(v: ReportCell | undefined) {
  return v === null || v === undefined ? '' : String(v).trim()
}

function splitNames(v: ReportCell | undefined): string[] {
  const s = str(v)
  return s ? s.split(',').map((x) => x.trim()).filter(Boolean) : []
}

function rateStyle(rate: number) {
  if (rate >= 10) return 'bg-danger-50 text-danger'
  if (rate > 0) return 'bg-warning-50 text-warning'
  return 'bg-success-50 text-success'
}

function AttritionTooltip({ active, payload }: TooltipContentProps<number, string>) {
  if (!active || !payload?.length) return null
  const row = payload[0]?.payload as AttritionRow | undefined
  if (!row) return null
  return (
    <div className="max-w-64 rounded-xl border border-line bg-surface px-3.5 py-2.5 text-xs shadow-float">
      <p className="mb-1.5 font-bold text-navy">{row.fullLabel}</p>
      <div className="space-y-1 text-ink tabular-nums">
        <p className="flex items-center justify-between gap-4">
          <span className="text-muted">Headcount</span>
          <span className="font-bold text-navy">
            {row.start} → {row.end}
          </span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-sm bg-success" /> Hires
          </span>
          <span className="font-bold text-success">+{row.hires}</span>
        </p>
        <p className="flex items-center justify-between gap-4">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="size-2 rounded-sm bg-danger" /> Separations
          </span>
          <span className="font-bold text-danger">-{row.separations}</span>
        </p>
        <p className="flex items-center justify-between gap-4 border-t border-line pt-1">
          <span className="text-muted">Attrition rate</span>
          <span className="font-bold text-navy">{row.rate}%</span>
        </p>
      </div>
      {row.hiredNames.length > 0 && (
        <p className="mt-1.5 border-t border-line pt-1.5 text-[11px] text-success">
          Hired: {row.hiredNames.join(', ')}
        </p>
      )}
      {row.separatedNames.length > 0 && (
        <p className="mt-1 text-[11px] text-danger">Separated: {row.separatedNames.join(', ')}</p>
      )}
    </div>
  )
}

/** Executive Attrition Rate view: KPI strip, headcount/movement chart, quarterly rollup, and zero-clip monthly ledger. */
export function AttritionView({ report, year, mode }: { report: Report; year: string; mode: 'visual' | 'table' }) {
  const [activityOnly, setActivityOnly] = useState(false)

  const parsed: AttritionRow[] = useMemo(
    () =>
      report.rows.map((r) => {
        const month = str(r.month)
        const [y, mStr] = month.split('-')
        const monthNum = Math.max(1, Math.min(12, Number(mStr) || 1))
        const hires = Number(r.hires ?? 0)
        const separations = Number(r.separations ?? 0)
        return {
          month,
          year: y || year,
          monthNum,
          shortLabel: MONTHS_SHORT[monthNum - 1],
          fullLabel: `${MONTHS_FULL[monthNum - 1]} ${y || year}`,
          start: Number(r.start ?? 0),
          hires,
          separations,
          net: hires - separations,
          end: Number(r.end ?? 0),
          rate: Number(r.rate ?? 0),
          hiredNames: splitNames(r.hiredNames),
          separatedNames: splitNames(r.separatedNames),
        }
      }),
    [report.rows, year],
  )

  const summary = useMemo(() => {
    const first = parsed[0]
    const last = parsed[parsed.length - 1]
    const startHeadcount = first?.start ?? 0
    const endHeadcount = last?.end ?? 0
    const hires = parsed.reduce((s, r) => s + r.hires, 0)
    const separations = parsed.reduce((s, r) => s + r.separations, 0)
    const netChange = endHeadcount - startHeadcount
    const growthPct = startHeadcount > 0 ? Math.round((netChange / startHeadcount) * 1000) / 10 : 0
    const avgHeadcount = parsed.length
      ? parsed.reduce((s, r) => s + (r.start + r.end) / 2, 0) / parsed.length
      : 0
    const ytdRate =
      report.totals?.rate !== undefined && report.totals.rate !== null
        ? Number(report.totals.rate)
        : avgHeadcount > 0
          ? Math.round((separations / avgHeadcount) * 1000) / 10
          : 0
    const retentionRate = Math.max(0, Math.round((100 - ytdRate) * 10) / 10)
    const activeMonths = parsed.filter((r) => r.hires > 0 || r.separations > 0).length
    const peakSep = [...parsed].sort((a, b) => b.rate - a.rate)[0] ?? null
    return {
      startHeadcount,
      endHeadcount,
      hires,
      separations,
      netChange,
      growthPct,
      ytdRate,
      retentionRate,
      activeMonths,
      peakSep,
    }
  }, [parsed, report.totals])

  const quarters = useMemo(() => {
    return [1, 2, 3, 4]
      .map((q) => {
        const qRows = parsed.filter((r) => Math.ceil(r.monthNum / 3) === q)
        if (!qRows.length) return null
        const start = qRows[0].start
        const end = qRows[qRows.length - 1].end
        const hires = qRows.reduce((s, r) => s + r.hires, 0)
        const separations = qRows.reduce((s, r) => s + r.separations, 0)
        const avg = qRows.reduce((s, r) => s + (r.start + r.end) / 2, 0) / qRows.length
        const rate = avg > 0 ? Math.round((separations / avg) * 1000) / 10 : 0
        return { label: `Q${q}`, range: `${qRows[0].shortLabel}–${qRows[qRows.length - 1].shortLabel}`, start, end, hires, separations, net: hires - separations, rate }
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
  }, [parsed])

  const visibleRows = useMemo(
    () => (activityOnly ? parsed.filter((r) => r.hires > 0 || r.separations > 0) : parsed),
    [parsed, activityOnly],
  )

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={TrendingDown}
          title={`No attrition data for ${year}`}
          description="Select a year on or before the current year to view monthly hires, separations, and attrition rate."
        />
      </div>
    )
  }

  const headMin = Math.max(0, Math.min(...parsed.map((r) => Math.min(r.start, r.end))) - 2)
  const headMax = Math.max(...parsed.map((r) => Math.max(r.start, r.end))) + 2
  const moveMax = Math.max(3, ...parsed.map((r) => Math.max(r.hires, r.separations)) )

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div
          className={cn(
            'px-4 py-3',
            summary.ytdRate >= 10
              ? 'bg-danger-50/45'
              : summary.ytdRate > 0
                ? 'bg-warning-50/45'
                : 'bg-success-50/45',
          )}
        >
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              summary.ytdRate >= 10 ? 'text-danger' : summary.ytdRate > 0 ? 'text-warning' : 'text-success',
            )}
          >
            {summary.ytdRate === 0 ? <CheckCircle2 className="size-3.5" /> : <TrendingDown className="size-3.5" />}
            YTD attrition rate
          </p>
          <p
            className={cn(
              'mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight tabular-nums',
              summary.ytdRate >= 10 ? 'text-danger' : summary.ytdRate > 0 ? 'text-warning' : 'text-success',
            )}
          >
            <span>{summary.ytdRate}%</span>
            <span className="text-[11px] font-semibold text-muted">{summary.retentionRate}% retention</span>
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Users className="size-3.5 text-primary" /> Headcount change
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>
              {summary.startHeadcount} → {summary.endHeadcount}
            </span>
            <span
              className={cn(
                'inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.25 text-[10.5px] font-bold',
                summary.netChange > 0
                  ? 'bg-success-50 text-success'
                  : summary.netChange < 0
                    ? 'bg-danger-50 text-danger'
                    : 'bg-bg text-muted',
              )}
            >
              {summary.netChange > 0 && <TrendingUp className="size-2.5" />}
              {summary.netChange > 0 ? `+${summary.netChange}` : summary.netChange}
              {summary.growthPct !== 0 ? ` (${summary.growthPct > 0 ? '+' : ''}${summary.growthPct}%)` : ''}
            </span>
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <UserPlus className="size-3.5 text-success" /> Total hires
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span className={summary.hires > 0 ? 'text-success' : 'text-navy'}>
              {summary.hires > 0 ? `+${summary.hires}` : 0}
            </span>
            <span className="text-[11px] font-semibold text-muted">
              in {parsed.filter((r) => r.hires > 0).length} month{parsed.filter((r) => r.hires > 0).length === 1 ? '' : 's'}
            </span>
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <UserMinus className="size-3.5 text-danger" /> Total separations
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span className={summary.separations > 0 ? 'text-danger' : 'text-navy'}>{summary.separations}</span>
            <span className="truncate text-[11px] font-semibold text-muted">
              {summary.separations > 0 && summary.peakSep
                ? `Peak: ${summary.peakSep.shortLabel} (${summary.peakSep.rate}%)`
                : 'No separations recorded'}
            </span>
          </p>
        </div>
      </div>

      {/* Visual Insights Row: Monthly Trend Chart + Quarterly Rollup */}
      {mode === 'visual' && (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Left: Monthly Headcount & Movement ComposedChart */}
          <div className="card flex flex-col justify-between p-4 lg:col-span-8">
            <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
              <div className="flex items-center gap-2.5">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                  <TrendingUp className="size-4" />
                </span>
                <div>
                  <h3 className="text-[13.5px] font-bold text-navy">Headcount &amp; monthly movement ({year})</h3>
                  <p className="text-[11px] text-muted">End-of-month headcount trend overlaid with monthly hires and separations</p>
                </div>
              </div>
            </div>

            <div className="pt-3">
              <ResponsiveContainer width="100%" height={240}>
                <ComposedChart data={parsed} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
                  <defs>
                    <linearGradient id="headcountFill" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="var(--color-primary)" stopOpacity={0.22} />
                      <stop offset="95%" stopColor="var(--color-primary)" stopOpacity={0.01} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid vertical={false} stroke="var(--color-line)" />
                  <XAxis dataKey="shortLabel" stroke="var(--color-muted)" fontSize={11} tickLine={false} axisLine={false} dy={6} />
                  <YAxis
                    yAxisId="headcount"
                    domain={[headMin, headMax]}
                    allowDecimals={false}
                    stroke="var(--color-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                  />
                  <YAxis
                    yAxisId="moves"
                    orientation="right"
                    domain={[0, moveMax]}
                    allowDecimals={false}
                    stroke="var(--color-muted)"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    width={28}
                  />
                  <Tooltip content={(p) => <AttritionTooltip {...(p as TooltipContentProps<number, string>)} />} />
                  <Legend
                    iconType="circle"
                    iconSize={8}
                    wrapperStyle={{ fontSize: 11.5, paddingTop: 8 }}
                    formatter={(v) => <span style={{ color: 'var(--color-ink)' }}>{v}</span>}
                  />
                  <Area
                    yAxisId="headcount"
                    type="monotone"
                    dataKey="end"
                    name="End headcount"
                    stroke="var(--color-primary)"
                    strokeWidth={2.5}
                    fill="url(#headcountFill)"
                    dot={{ r: 3, fill: 'var(--color-primary)', strokeWidth: 0 }}
                    activeDot={{ r: 5 }}
                  />
                  <Bar yAxisId="moves" dataKey="hires" name="Hires" fill="#16a34a" radius={[4, 4, 0, 0]} maxBarSize={18} />
                  <Bar
                    yAxisId="moves"
                    dataKey="separations"
                    name="Separations"
                    fill="#dc2626"
                    radius={[4, 4, 0, 0]}
                    maxBarSize={18}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Right: Quarterly Summary Card */}
          <div className="card flex flex-col justify-between p-4 lg:col-span-4">
            <div>
              <div className="flex items-center gap-2.5 border-b border-line pb-3">
                <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300">
                  <CalendarRange className="size-4" />
                </span>
                <div>
                  <h3 className="text-[13.5px] font-bold text-navy">Quarterly rollup</h3>
                  <p className="text-[11px] text-muted">Headcount &amp; turnover by quarter</p>
                </div>
              </div>

              <ul className="mt-3 space-y-2">
                {quarters.map((q) => (
                  <li
                    key={q.label}
                    className="flex items-center justify-between gap-2 rounded-xl border border-line bg-bg/40 px-3 py-2.5"
                  >
                    <div>
                      <p className="text-xs font-extrabold text-navy">
                        {q.label}{' '}
                        <span className="font-medium text-muted">({q.range})</span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                        {q.start} → {q.end} staff ·{' '}
                        <span className={q.hires > 0 ? 'font-semibold text-success' : ''}>+{q.hires}</span> /{' '}
                        <span className={q.separations > 0 ? 'font-semibold text-danger' : ''}>-{q.separations}</span>
                      </p>
                    </div>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', rateStyle(q.rate))}>
                      {q.rate}%
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {/* Zero-Clip Monthly Ledger */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5 print:hidden">
          <p className="text-xs font-semibold text-muted">
            Monthly breakdown · <span className="font-bold text-navy tabular-nums">{visibleRows.length}</span> month
            {visibleRows.length === 1 ? '' : 's'}
          </p>

          <div className="inline-flex h-8 items-center rounded-xl border border-line bg-bg/60 p-0.5">
            <button
              type="button"
              onClick={() => setActivityOnly(false)}
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                !activityOnly ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
              )}
            >
              <span>All months</span>
              <span className="rounded-full bg-bg px-1.5 py-0.25 text-[10px] font-bold text-muted tabular-nums">
                {parsed.length}
              </span>
            </button>
            <button
              type="button"
              onClick={() => setActivityOnly(true)}
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                activityOnly ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
              )}
            >
              <span>Activity only</span>
              <span className="rounded-full bg-primary-50 px-1.5 py-0.25 text-[10px] font-bold text-primary tabular-nums">
                {summary.activeMonths}
              </span>
            </button>
          </div>
        </div>

        {!visibleRows.length ? (
          <div className="p-6 text-center">
            <EmptyState
              icon={CheckCircle2}
              title="No hires or separations yet"
              description={`Headcount stayed steady across ${year}. Switch back to All months to view every month.`}
            />
          </div>
        ) : (
          <>
            <div className="hidden md:block">
              <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                    <th className="w-[34%] py-3 pr-2 pl-4">Month &amp; movement</th>
                    <th className="w-[11%] px-2 py-3 text-right">Start</th>
                    <th className="w-[11%] px-2 py-3 text-right">Hires</th>
                    <th className="w-[12%] px-2 py-3 text-right">Separations</th>
                    <th className="w-[10%] px-2 py-3 text-right">Net</th>
                    <th className="w-[10%] px-2 py-3 text-right">End</th>
                    <th className="w-[12%] py-3 pr-4 pl-2 text-right">Attrition</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visibleRows.map((row) => {
                    const hasActivity = row.hires > 0 || row.separations > 0
                    return (
                      <tr
                        key={row.month}
                        className={cn('transition hover:bg-primary-50/35', hasActivity && 'bg-primary-50/15')}
                      >
                        <td className="py-2.5 pr-2 pl-4">
                          <div className="flex items-center gap-2">
                            <span
                              className={cn(
                                'size-2 shrink-0 rounded-full',
                                row.separations > 0
                                  ? 'bg-danger'
                                  : row.hires > 0
                                    ? 'bg-success'
                                    : 'bg-line',
                              )}
                            />
                            <div className="min-w-0">
                              <p className="font-bold text-navy">{row.fullLabel}</p>
                              {(row.hiredNames.length > 0 || row.separatedNames.length > 0) && (
                                <p className="truncate text-[11px] text-muted">
                                  {row.hiredNames.length > 0 && (
                                    <span className="font-medium text-success">Hired: {row.hiredNames.join(', ')}</span>
                                  )}
                                  {row.hiredNames.length > 0 && row.separatedNames.length > 0 && ' · '}
                                  {row.separatedNames.length > 0 && (
                                    <span className="font-medium text-danger">
                                      Separated: {row.separatedNames.join(', ')}
                                    </span>
                                  )}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right text-muted tabular-nums">{row.start}</td>
                        <td className="px-2 py-2.5 text-right tabular-nums">
                          {row.hires > 0 ? (
                            <span className="inline-block rounded-full bg-success-50 px-2 py-0.5 text-[11px] font-bold text-success">
                              +{row.hires}
                            </span>
                          ) : (
                            <span className="text-muted/50">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">
                          {row.separations > 0 ? (
                            <span className="inline-block rounded-full bg-danger-50 px-2 py-0.5 text-[11px] font-bold text-danger">
                              -{row.separations}
                            </span>
                          ) : (
                            <span className="text-muted/50">—</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-semibold tabular-nums">
                          {row.net > 0 ? (
                            <span className="text-success">+{row.net}</span>
                          ) : row.net < 0 ? (
                            <span className="text-danger">{row.net}</span>
                          ) : (
                            <span className="text-muted/50">0</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right font-extrabold text-navy tabular-nums">{row.end}</td>
                        <td className="py-2.5 pr-4 pl-2 text-right tabular-nums">
                          <span className={cn('inline-block rounded-full px-2 py-0.5 text-[11px] font-bold', rateStyle(row.rate))}>
                            {row.rate}%
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
                <tfoot className="border-t-2 border-line bg-bg/70 text-xs font-extrabold text-navy">
                  <tr>
                    <td className="py-3 pr-2 pl-4">Year to date ({year})</td>
                    <td className="px-2 py-3 text-right text-muted tabular-nums">{summary.startHeadcount}</td>
                    <td className="px-2 py-3 text-right text-success tabular-nums">
                      {summary.hires > 0 ? `+${summary.hires}` : 0}
                    </td>
                    <td className="px-2 py-3 text-right text-danger tabular-nums">
                      {summary.separations > 0 ? `-${summary.separations}` : 0}
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums">
                      {summary.netChange > 0 ? `+${summary.netChange}` : summary.netChange}
                    </td>
                    <td className="px-2 py-3 text-right tabular-nums">{summary.endHeadcount}</td>
                    <td className="py-3 pr-4 pl-2 text-right tabular-nums">{summary.ytdRate}%</td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile Compact List */}
            <ul className="divide-y divide-line md:hidden">
              {visibleRows.map((row) => (
                <li key={row.month} className="space-y-1.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[13px] font-bold text-navy">{row.fullLabel}</p>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', rateStyle(row.rate))}>
                      {row.rate}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 text-xs text-muted tabular-nums">
                    <span>
                      Headcount <b className="text-navy">{row.start} → {row.end}</b>
                    </span>
                    <span className={row.hires > 0 ? 'font-bold text-success' : ''}>+{row.hires} hired</span>
                    <span className={row.separations > 0 ? 'font-bold text-danger' : ''}>-{row.separations} sep</span>
                  </div>
                  {row.hiredNames.length > 0 && (
                    <p className="text-[11px] font-medium text-success">Hired: {row.hiredNames.join(', ')}</p>
                  )}
                  {row.separatedNames.length > 0 && (
                    <p className="text-[11px] font-medium text-danger">Separated: {row.separatedNames.join(', ')}</p>
                  )}
                </li>
              ))}
            </ul>
          </>
        )}
      </div>
    </div>
  )
}
