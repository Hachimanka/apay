import { useMemo, useState } from 'react'
import * as RD from '@radix-ui/react-dialog'
import { CalendarDays, ChevronLeft, ChevronRight, X } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import type { Report, ReportCell } from '@/services/types'
import { cn } from '@/lib/cn'

const PAGE_SIZE = 20
const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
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

type ParsedAbsenceRow = {
  raw: Record<string, ReportCell>
  name: string
  department: string
  workingDays: number
  absentDays: number
  unpaidLeaveDays: number
  paidLeaveDays: number
  rate: number
  dates: string[]
  dateSet: Set<string>
  ranges: string[]
}

function parseIso(iso: string) {
  const [y, m, d] = iso.split('-').map(Number)
  return { y, m, d }
}

function toIso(y: number, m: number, d: number) {
  return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`
}

function dayEpoch(iso: string) {
  const { y, m, d } = parseIso(iso)
  return Math.floor(Date.UTC(y, m - 1, d) / 86_400_000)
}

function shortDate(iso: string) {
  const { m, d } = parseIso(iso)
  return `${MONTHS_SHORT[m - 1]} ${d}`
}

/** Group consecutive ISO dates into readable range labels like "Nov 16–20", "Dec 1–4", "Dec 7". */
function groupDateRanges(dates: string[]): string[] {
  if (!dates.length) return []
  const sorted = [...dates].sort()
  const groups: string[][] = [[sorted[0]]]
  for (let i = 1; i < sorted.length; i++) {
    const prev = groups[groups.length - 1]
    if (dayEpoch(sorted[i]) - dayEpoch(prev[prev.length - 1]) === 1) {
      prev.push(sorted[i])
    } else {
      groups.push([sorted[i]])
    }
  }
  return groups.map((g) => {
    if (g.length === 1) return shortDate(g[0])
    const a = parseIso(g[0])
    const b = parseIso(g[g.length - 1])
    if (a.m === b.m && a.y === b.y) return `${MONTHS_SHORT[a.m - 1]} ${a.d}–${b.d}`
    return `${shortDate(g[0])}–${shortDate(g[g.length - 1])}`
  })
}

/** Return all YYYY-MM months covered by [from, to] (or present in dates). */
function getMonthsInRange(from: string, to: string, dates: string[]): { year: number; month: number; key: string }[] {
  const all = [from, to, ...dates].filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s)).sort()
  if (!all.length) return []
  const start = parseIso(all[0])
  const end = parseIso(all[all.length - 1])
  const out: { year: number; month: number; key: string }[] = []
  let y = start.y
  let m = start.m
  while (y < end.y || (y === end.y && m <= end.m)) {
    out.push({ year: y, month: m, key: `${y}-${String(m).padStart(2, '0')}` })
    m++
    if (m > 12) {
      m = 1
      y++
    }
    if (out.length >= 12) break
  }
  return out
}

function rateTone(rate: number) {
  if (rate >= 25) return 'bg-danger-50 text-danger'
  if (rate > 0) return 'bg-warning-50 text-warning'
  return 'bg-success-50 text-success'
}

export function AbsencesView({
  report,
  from,
  to,
  mode,
}: {
  report: Report
  from: string
  to: string
  mode: 'calendar' | 'table'
}) {
  const [page, setPage] = useState(0)
  const [activeRow, setActiveRow] = useState<ParsedAbsenceRow | null>(null)

  const parsed: ParsedAbsenceRow[] = useMemo(
    () =>
      report.rows.map((raw) => {
        const dates = String(raw.dates ?? '')
          .split(',')
          .map((s) => s.trim())
          .filter((s) => /^\d{4}-\d{2}-\d{2}$/.test(s))
          .sort()
        return {
          raw,
          name: String(raw.name ?? ''),
          department: String(raw.department ?? ''),
          workingDays: Number(raw.workingDays ?? 0),
          absentDays: Number(raw.absentDays ?? 0),
          unpaidLeaveDays: Number(raw.unpaidLeaveDays ?? 0),
          paidLeaveDays: Number(raw.paidLeaveDays ?? 0),
          rate: Number(raw.rate ?? 0),
          dates,
          dateSet: new Set(dates),
          ranges: groupDateRanges(dates),
        }
      }),
    [report.rows],
  )

  const rangeMonths = useMemo(() => getMonthsInRange(from, to, []), [from, to])
  const totalPages = Math.max(1, Math.ceil(parsed.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => parsed.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [parsed, safePage])

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={CalendarDays}
          title="No absences in this range"
          description="Everyone with time records was present or on paid leave during the selected dates."
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {mode === 'calendar' ? (
        /* 4-per-row responsive cards, each with its own interactive mini calendar */
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(275px,1fr))]">
          {visible.map((row) => (
            <EmployeeCalendarCard
              key={`${row.name}-${row.department}`}
              row={row}
              from={from}
              to={to}
              months={rangeMonths}
              onExpand={() => setActiveRow(row)}
            />
          ))}
        </div>
      ) : (
        /* Compact zero-clip Table View with grouped date-range chips + Calendar trigger */
        <div className="card overflow-hidden">
          <div className="hidden lg:block">
            <table className="w-full table-fixed border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[24%] py-3 pr-2 pl-4">Employee</th>
                  <th className="w-[9%] px-2 py-3 text-right">Workdays</th>
                  <th className="w-[8%] px-2 py-3 text-right">Absent</th>
                  <th className="w-[8%] px-2 py-3 text-right">LWOP</th>
                  <th className="w-[8%] px-2 py-3 text-right">Paid LV</th>
                  <th className="w-[9%] px-2 py-3 text-right">Rate</th>
                  <th className="w-[34%] py-3 pr-4 pl-3">Dates absent</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((row) => (
                  <tr
                    key={`${row.name}-${row.department}`}
                    onClick={() => setActiveRow(row)}
                    className="group cursor-pointer transition hover:bg-primary-50/35"
                  >
                    <td className="py-3 pr-2 pl-4">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={row.name} className="size-8 shrink-0 text-[11px]" />
                        <div className="min-w-0">
                          <p className="truncate font-semibold text-navy group-hover:text-primary">{row.name}</p>
                          <p className="truncate text-[11px] text-muted">{row.department}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-3 text-right text-muted tabular-nums">{row.workingDays}</td>
                    <td className="px-2 py-3 text-right font-bold text-danger tabular-nums">{row.absentDays}</td>
                    <td className="px-2 py-3 text-right text-ink tabular-nums">{row.unpaidLeaveDays}</td>
                    <td className="px-2 py-3 text-right text-ink tabular-nums">{row.paidLeaveDays}</td>
                    <td className="px-2 py-3 text-right">
                      <span className={cn('inline-block rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', rateTone(row.rate))}>
                        {row.rate}%
                      </span>
                    </td>
                    <td className="py-3 pr-4 pl-3">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 flex-wrap items-center gap-1">
                          {row.ranges.slice(0, 3).map((r) => (
                            <span
                              key={r}
                              className="rounded-md bg-danger-50 px-1.5 py-0.5 text-[11px] font-semibold text-danger tabular-nums"
                            >
                              {r}
                            </span>
                          ))}
                          {row.ranges.length > 3 && (
                            <span className="rounded-md bg-bg px-1.5 py-0.5 text-[10.5px] font-semibold text-muted tabular-nums">
                              +{row.ranges.length - 3} more
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setActiveRow(row)
                          }}
                          className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-surface px-2 py-1 text-[11px] font-semibold text-navy transition hover:border-primary/45 hover:bg-primary-50/50 hover:text-primary"
                        >
                          <CalendarDays className="size-3 text-primary" /> Calendar
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet compact rows */}
          <ul className="divide-y divide-line lg:hidden">
            {visible.map((row) => (
              <li key={`${row.name}-${row.department}`}>
                <button
                  type="button"
                  onClick={() => setActiveRow(row)}
                  className="w-full space-y-2 p-4 text-left transition hover:bg-primary-50/35"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={row.name} className="size-8 shrink-0 text-[11px]" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
                        <p className="truncate text-[11px] text-muted">
                          {row.department} · {row.absentDays}/{row.workingDays} absent
                        </p>
                      </div>
                    </div>
                    <span className={cn('rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums', rateTone(row.rate))}>
                      {row.rate}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {row.ranges.slice(0, 4).map((r) => (
                      <span key={r} className="rounded-md bg-danger-50 px-1.5 py-0.5 text-[11px] font-semibold text-danger tabular-nums">
                        {r}
                      </span>
                    ))}
                    {row.ranges.length > 4 && (
                      <span className="text-[11px] font-semibold text-muted">+{row.ranges.length - 4} more</span>
                    )}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}

      <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={parsed.length} onPageChange={setPage} className="print:hidden" />

      {/* Full Multi-Month Absence Calendar Modal */}
      <RD.Root open={!!activeRow} onOpenChange={(o) => !o && setActiveRow(null)}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            {activeRow && (
              <>
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={activeRow.name} className="size-10 shrink-0 text-xs" />
                    <div className="min-w-0">
                      <RD.Title className="truncate text-base font-bold text-navy">{activeRow.name}</RD.Title>
                      <RD.Description className="mt-0.5 truncate text-xs text-muted">
                        {activeRow.department} · {activeRow.absentDays} absent out of {activeRow.workingDays} workdays ({activeRow.rate}%)
                      </RD.Description>
                    </div>
                  </div>
                  <RD.Close aria-label="Close calendar" className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy">
                    <X className="size-5" />
                  </RD.Close>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
                  {/* Legend */}
                  <div className="flex flex-wrap items-center gap-4 text-[11.5px] text-muted">
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded-full bg-danger" /> Absent ({activeRow.dates.length})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded-full bg-primary-50 ring-1 ring-primary/25" /> Report range ({from} to {to})
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <span className="size-3 rounded-full bg-bg ring-1 ring-line" /> Weekend / outside range
                    </span>
                  </div>

                  {/* Side-by-side months */}
                  <div className={cn('grid gap-4', rangeMonths.length > 1 ? 'sm:grid-cols-2' : 'grid-cols-1')}>
                    {getMonthsInRange(from, to, activeRow.dates).map((m) => (
                      <div key={m.key} className="rounded-2xl border border-line bg-bg/30 p-3.5">
                        <MiniMonthGrid
                          year={m.year}
                          month={m.month}
                          from={from}
                          to={to}
                          absentSet={activeRow.dateSet}
                          showHeader
                        />
                      </div>
                    ))}
                  </div>

                  {/* Grouped range chips */}
                  {activeRow.ranges.length > 0 && (
                    <div className="rounded-2xl border border-line bg-bg/40 p-3.5">
                      <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">
                        Absent date ranges ({activeRow.dates.length} day{activeRow.dates.length === 1 ? '' : 's'})
                      </p>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {activeRow.ranges.map((r) => (
                          <span
                            key={r}
                            className="rounded-lg bg-danger-50 px-2 py-0.5 text-xs font-semibold text-danger tabular-nums"
                          >
                            {r}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </>
            )}
          </RD.Content>
        </RD.Portal>
      </RD.Root>
    </div>
  )
}

function EmployeeCalendarCard({
  row,
  from,
  to,
  months,
  onExpand,
}: {
  row: ParsedAbsenceRow
  from: string
  to: string
  months: { year: number; month: number; key: string }[]
  onExpand: () => void
}) {
  const effectiveMonths = useMemo(
    () => (months.length ? months : getMonthsInRange(from, to, row.dates)),
    [months, from, to, row.dates],
  )

  // Default to the month with the most absences
  const defaultIdx = useMemo(() => {
    if (effectiveMonths.length <= 1) return 0
    let bestIdx = 0
    let bestCount = -1
    effectiveMonths.forEach((m, i) => {
      const count = row.dates.filter((d) => d.startsWith(m.key)).length
      if (count > bestCount) {
        bestCount = count
        bestIdx = i
      }
    })
    return bestIdx
  }, [effectiveMonths, row.dates])

  const [monthIdx, setMonthIdx] = useState(defaultIdx)
  const safeIdx = Math.min(monthIdx, Math.max(0, effectiveMonths.length - 1))
  const current = effectiveMonths[safeIdx]
  const monthAbsentCount = current ? row.dates.filter((d) => d.startsWith(current.key)).length : 0

  return (
    <div className="flex flex-col justify-between rounded-2xl border border-line bg-surface p-3.5 shadow-card transition hover:border-primary/40 hover:shadow-md">
      <div>
        {/* Employee Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={row.name} className="size-8 shrink-0 text-[11px]" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
              <p className="truncate text-[11px] text-muted">{row.department}</p>
            </div>
          </div>
          <span className={cn('shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums', rateTone(row.rate))}>
            {row.rate}%
          </span>
        </div>

        {/* Mini Hairline Stats */}
        <div className="mt-2.5 grid grid-cols-3 divide-x divide-line rounded-xl bg-bg/60 py-1.5 text-center">
          <div>
            <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">Absent</p>
            <p className="text-xs font-extrabold text-danger tabular-nums">
              {row.absentDays}
              <span className="font-medium text-muted">/{row.workingDays}</span>
            </p>
          </div>
          <div>
            <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">LWOP</p>
            <p className="text-xs font-bold text-ink tabular-nums">{row.unpaidLeaveDays}</p>
          </div>
          <div>
            <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">Paid LV</p>
            <p className="text-xs font-bold text-ink tabular-nums">{row.paidLeaveDays}</p>
          </div>
        </div>

        {/* Compact Mini Calendar */}
        {current && (
          <div className="mt-3 rounded-xl border border-line/80 bg-bg/25 p-2.5">
            <div className="mb-1.5 flex items-center justify-between gap-1">
              <span className="text-[11px] font-bold text-navy">
                {MONTHS_SHORT[current.month - 1]} {current.year}
                <span className="ml-1 font-semibold text-danger tabular-nums">({monthAbsentCount})</span>
              </span>
              {effectiveMonths.length > 1 && (
                <div className="flex items-center gap-0.5">
                  <button
                    type="button"
                    disabled={safeIdx <= 0}
                    onClick={() => setMonthIdx((i) => Math.max(0, i - 1))}
                    aria-label="Previous month"
                    className="rounded-md p-0.5 text-muted transition hover:bg-surface hover:text-navy disabled:opacity-30"
                  >
                    <ChevronLeft className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={safeIdx >= effectiveMonths.length - 1}
                    onClick={() => setMonthIdx((i) => Math.min(effectiveMonths.length - 1, i + 1))}
                    aria-label="Next month"
                    className="rounded-md p-0.5 text-muted transition hover:bg-surface hover:text-navy disabled:opacity-30"
                  >
                    <ChevronRight className="size-3.5" />
                  </button>
                </div>
              )}
            </div>

            <MiniMonthGrid year={current.year} month={current.month} from={from} to={to} absentSet={row.dateSet} compact />
          </div>
        )}
      </div>

      {/* Expand full multi-month calendar */}
      <button
        type="button"
        onClick={onExpand}
        className="mt-2.5 flex w-full items-center justify-between rounded-xl bg-primary-50/55 px-2.5 py-1.5 text-[11px] font-semibold text-primary transition hover:bg-primary-50"
      >
        <span className="truncate">
          {row.ranges.slice(0, 2).join(', ')}
          {row.ranges.length > 2 ? ` +${row.ranges.length - 2}` : ''}
        </span>
        <span className="ml-2 inline-flex shrink-0 items-center gap-1">
          <CalendarDays className="size-3" /> Full
        </span>
      </button>
    </div>
  )
}

function MiniMonthGrid({
  year,
  month,
  from,
  to,
  absentSet,
  compact,
  showHeader,
}: {
  year: number
  month: number
  from: string
  to: string
  absentSet: Set<string>
  compact?: boolean
  showHeader?: boolean
}) {
  const firstDow = new Date(Date.UTC(year, month - 1, 1)).getUTCDay()
  const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate()

  const cells: (number | null)[] = [
    ...Array.from({ length: firstDow }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]

  return (
    <div>
      {showHeader && (
        <p className="mb-2 text-xs font-bold text-navy">
          {MONTHS_FULL[month - 1]} {year}
        </p>
      )}
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {WEEKDAYS.map((w, i) => (
          <span key={i} className={cn('font-bold text-muted/75', compact ? 'text-[9px] leading-4' : 'text-[10px] leading-5')}>
            {w}
          </span>
        ))}
        {cells.map((day, idx) => {
          if (day === null) return <span key={`e-${idx}`} />
          const iso = toIso(year, month, day)
          const dow = (firstDow + day - 1) % 7
          const isWeekend = dow === 0 || dow === 6
          const isAbsent = absentSet.has(iso)
          const inRange = iso >= from && iso <= to

          return (
            <span
              key={iso}
              title={isAbsent ? `${MONTHS_SHORT[month - 1]} ${day}, ${year} — Absent` : `${MONTHS_SHORT[month - 1]} ${day}, ${year}`}
              className={cn(
                'mx-auto flex items-center justify-center rounded-md tabular-nums',
                compact ? 'size-5.5 text-[10px]' : 'size-7 text-xs',
                isAbsent
                  ? 'bg-danger font-bold text-white shadow-2xs'
                  : inRange && !isWeekend
                    ? 'bg-primary-50/75 font-medium text-navy'
                    : 'text-muted/45',
              )}
            >
              {day}
            </span>
          )
        })}
      </div>
    </div>
  )
}
