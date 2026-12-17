import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  Award,
  Building2,
  CalendarHeart,
  Check,
  ChevronDown,
  ExternalLink,
  Filter,
  Hourglass,
  Sparkles,
  Trophy,
  X,
} from 'lucide-react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { formatDate } from '@/lib/format'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

const PAGE_SIZE = 20

export const TENURE_BANDS = ['Under 1 year', '1–2 years', '3–4 years', '5–9 years', '10+ years'] as const
export type TenureBand = (typeof TENURE_BANDS)[number]

const BAND_STYLE: Record<string, { bar: string; pill: string; dot: string }> = {
  'Under 1 year': {
    bar: 'bg-sky-500',
    pill: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
    dot: 'bg-sky-500',
  },
  '1–2 years': {
    bar: 'bg-primary',
    pill: 'bg-primary-50 text-primary',
    dot: 'bg-primary',
  },
  '3–4 years': {
    bar: 'bg-indigo-500',
    pill: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    dot: 'bg-indigo-500',
  },
  '5–9 years': {
    bar: 'bg-violet-500',
    pill: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
    dot: 'bg-violet-500',
  },
  '10+ years': {
    bar: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    dot: 'bg-amber-500',
  },
}

type TenureRow = {
  id: string | null
  employeeNo: string
  avatarVersion: string | null
  employmentType: string
  status: string
  name: string
  department: string
  position: string
  hireDate: string
  years: number
  band: string
}

type SortKey = 'years' | 'name' | 'department' | 'hireDate'

function str(v: ReportCell | undefined): string {
  return v === null || v === undefined ? '' : String(v).trim()
}

function isLeapYear(y: number) {
  return (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0
}

/** Calculate upcoming work anniversary from an ISO hireDate relative to asOf (YYYY-MM-DD). */
export function upcomingAnniversary(hireDate: string, asOf: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(hireDate) || !/^\d{4}-\d{2}-\d{2}$/.test(asOf)) return null
  const [hy, hm, hd] = hireDate.split('-').map(Number)
  const [ty, tm, td] = asOf.split('-').map(Number)
  const todayUtc = Date.UTC(ty, tm - 1, td)

  const annivUtcForYear = (year: number) => {
    const day = hm === 2 && hd === 29 && !isLeapYear(year) ? 28 : hd
    return Date.UTC(year, hm - 1, day)
  }

  let targetYear = ty
  let targetUtc = annivUtcForYear(targetYear)
  if (targetUtc < todayUtc) {
    targetYear += 1
    targetUtc = annivUtcForYear(targetYear)
  }

  const turningYears = targetYear - hy
  if (turningYears < 1) return null
  const daysUntil = Math.round((targetUtc - todayUtc) / 86_400_000)
  const d = new Date(targetUtc)
  const dateIso = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`
  const isMilestone = turningYears === 1 || turningYears % 5 === 0
  return { daysUntil, turningYears, dateIso, isMilestone }
}

function ordinalYear(n: number) {
  const mod100 = n % 100
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`
  const mod10 = n % 10
  if (mod10 === 1) return `${n}st`
  if (mod10 === 2) return `${n}nd`
  if (mod10 === 3) return `${n}rd`
  return `${n}th`
}

function TenureAvatar({ row, className }: { row: TenureRow; className?: string }) {
  if (row.id && row.avatarVersion) {
    return (
      <EmployeeAvatar
        employee={{ id: row.id, fullName: row.name, avatarVersion: row.avatarVersion }}
        className={className}
      />
    )
  }
  return <Avatar name={row.name} className={className} />
}

/** Executive Tenure report view: KPI strip, interactive tenure band & department charts, upcoming anniversaries, and zero-clip table. */
export function TenureView({ report, mode }: { report: Report; mode: 'visual' | 'table' }) {
  const [bandFilter, setBandFilter] = useState<string>('ALL')
  const [deptFilter, setDeptFilter] = useState<string>('ALL')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'years', desc: true })
  const [page, setPage] = useState(0)

  const today = useMemo(() => manilaToday(), [])

  const parsed: TenureRow[] = useMemo(
    () =>
      report.rows.map((r) => ({
        id: str(r.id) || null,
        employeeNo: str(r.employeeNo),
        avatarVersion: str(r.avatarVersion) || null,
        employmentType: str(r.employmentType),
        status: str(r.status) || 'active',
        name: str(r.name),
        department: str(r.department) || 'No department',
        position: str(r.position),
        hireDate: str(r.hireDate),
        years: Number(r.years ?? 0),
        band: str(r.band) || 'Under 1 year',
      })),
    [report.rows],
  )

  const summary = useMemo(() => {
    const total = parsed.length
    const sortedByYears = [...parsed].sort((a, b) => b.years - a.years)
    const avg = total ? Math.round((parsed.reduce((s, r) => s + r.years, 0) / total) * 10) / 10 : 0
    const mid = Math.floor(total / 2)
    const median =
      total === 0
        ? 0
        : total % 2 === 1
          ? sortedByYears[mid].years
          : Math.round(((sortedByYears[mid - 1].years + sortedByYears[mid].years) / 2) * 10) / 10
    const longest = sortedByYears[0] ?? null
    const newest = sortedByYears[sortedByYears.length - 1] ?? null
    const veterans = parsed.filter((r) => r.years >= 5).length
    const veteranPct = total ? Math.round((veterans / total) * 100) : 0
    const maxYears = Math.max(longest?.years ?? 1, 1)
    return { total, avg, median, longest, newest, veterans, veteranPct, maxYears }
  }, [parsed])

  const bandBreakdown = useMemo(() => {
    const total = Math.max(1, parsed.length)
    return TENURE_BANDS.map((band) => {
      const count = parsed.filter((r) => r.band === band).length
      const percent = Math.round((count / total) * 1000) / 10
      return { band, count, percent }
    })
  }, [parsed])

  const deptBreakdown = useMemo(() => {
    const map = new Map<string, { sum: number; count: number }>()
    for (const r of parsed) {
      const cur = map.get(r.department) ?? { sum: 0, count: 0 }
      cur.sum += r.years
      cur.count += 1
      map.set(r.department, cur)
    }
    return [...map.entries()]
      .map(([department, { sum, count }]) => ({
        department,
        count,
        avg: Math.round((sum / count) * 10) / 10,
      }))
      .sort((a, b) => b.avg - a.avg || a.department.localeCompare(b.department))
  }, [parsed])

  const anniversaries = useMemo(() => {
    return parsed
      .map((row) => {
        const info = upcomingAnniversary(row.hireDate, today)
        return info && info.daysUntil <= 60 ? { row, ...info } : null
      })
      .filter((x): x is NonNullable<typeof x> => x !== null)
      .sort((a, b) => a.daysUntil - b.daysUntil || b.turningYears - a.turningYears)
  }, [parsed, today])

  const filtered = useMemo(() => {
    const list = parsed.filter((r) => {
      if (bandFilter !== 'ALL' && r.band !== bandFilter) return false
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false
      return true
    })
    return [...list].sort((a, b) => {
      let cmp = 0
      switch (sort.key) {
        case 'years':
          cmp = a.years - b.years || a.name.localeCompare(b.name)
          break
        case 'name':
          cmp = a.name.localeCompare(b.name)
          break
        case 'department':
          cmp = a.department.localeCompare(b.department) || b.years - a.years
          break
        case 'hireDate':
          cmp = a.hireDate.localeCompare(b.hireDate)
          break
      }
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, bandFilter, deptFilter, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const hasLocalFilters = bandFilter !== 'ALL' || deptFilter !== 'ALL'

  const toggleSort = (key: SortKey, defaultDesc = false) => {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: defaultDesc }))
    setPage(0)
  }

  const resetFilters = () => {
    setBandFilter('ALL')
    setDeptFilter('ALL')
    setPage(0)
  }

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={Hourglass}
          title="No tenure records"
          description="Add active employees with hire dates to view service length and tenure bands."
        />
      </div>
    )
  }

  const maxBandCount = Math.max(...bandBreakdown.map((b) => b.count), 1)
  const maxDeptAvg = Math.max(...deptBreakdown.map((d) => d.avg), 1)

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Hourglass className="size-3.5 text-primary" /> Average tenure
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{summary.avg} yrs</span>
            <span className="text-[11px] font-semibold text-muted">median {summary.median} yrs</span>
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Trophy className="size-3.5 text-warning" /> Longest serving
          </p>
          <p className="mt-1 truncate text-base font-extrabold tracking-tight text-navy">
            {summary.longest ? (
              <>
                {summary.longest.name}{' '}
                <span className="text-xs font-semibold text-muted tabular-nums">({summary.longest.years} yrs)</span>
              </>
            ) : (
              '—'
            )}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Award className="size-3.5 text-violet-600 dark:text-violet-300" /> 5+ year veterans
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{summary.veterans}</span>
            <span className="text-[11px] font-semibold text-muted">{summary.veteranPct}% of active staff</span>
          </p>
        </div>

        <div className={cn('px-4 py-3', anniversaries.length > 0 ? 'bg-primary-50/45' : '')}>
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              anniversaries.length > 0 ? 'text-primary' : 'text-muted',
            )}
          >
            <CalendarHeart className="size-3.5" /> Next 60 days
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{anniversaries.length}</span>
            <span className="truncate text-[11px] font-semibold text-muted">
              {anniversaries.length === 1
                ? `anniversary (${anniversaries[0].row.name})`
                : anniversaries.length > 1
                  ? 'work anniversaries'
                  : 'upcoming anniversaries'}
            </span>
          </p>
        </div>
      </div>

      {/* Visual Charts Row (Visual Mode Only) */}
      {mode === 'visual' && (
        <div className="space-y-4">
          <div className="grid gap-4 lg:grid-cols-2">
            {/* Tenure Band Distribution Card (Click to Filter) */}
            <div className="card flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                      <Hourglass className="size-4" />
                    </span>
                    <div>
                      <h3 className="text-[13.5px] font-bold text-navy">Tenure bands</h3>
                      <p className="text-[11px] text-muted">Click any band to filter the employee list below</p>
                    </div>
                  </div>
                  {bandFilter !== 'ALL' && (
                    <button
                      type="button"
                      onClick={() => {
                        setBandFilter('ALL')
                        setPage(0)
                      }}
                      className="rounded-lg px-2 py-1 text-[11px] font-semibold text-primary hover:bg-primary-50"
                    >
                      Clear
                    </button>
                  )}
                </div>

                <ul className="mt-3.5 space-y-2.5">
                  {bandBreakdown.map(({ band, count, percent }) => {
                    const tone = BAND_STYLE[band] ?? BAND_STYLE['1–2 years']
                    const active = bandFilter === band
                    const widthPct = count === 0 ? 0 : Math.max(4, Math.round((count / maxBandCount) * 100))
                    return (
                      <li key={band}>
                        <button
                          type="button"
                          onClick={() => {
                            setBandFilter((cur) => (cur === band ? 'ALL' : band))
                            setPage(0)
                          }}
                          className={cn(
                            'w-full rounded-xl p-1.5 text-left transition',
                            active ? 'bg-primary-50/75 ring-1 ring-primary/35' : 'hover:bg-bg/70',
                          )}
                        >
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="flex items-center gap-2 font-semibold text-navy">
                              <span className={cn('size-2 rounded-full', tone.dot)} />
                              <span>{band}</span>
                            </span>
                            <span className="text-[11.5px] tabular-nums">
                              <b className="font-bold text-navy">{count}</b>
                              <span className="ml-1 text-muted">({percent}%)</span>
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                            {widthPct > 0 && (
                              <div className={cn('h-full rounded-full transition-all', tone.bar)} style={{ width: `${widthPct}%` }} />
                            )}
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>

            {/* Department Average Tenure Card (Click to Filter) */}
            <div className="card flex flex-col justify-between p-4">
              <div>
                <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300">
                      <Building2 className="size-4" />
                    </span>
                    <div>
                      <h3 className="text-[13.5px] font-bold text-navy">Average tenure by department</h3>
                      <p className="text-[11px] text-muted">Click a department to filter employees</p>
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
                  {deptBreakdown.map(({ department, count, avg }) => {
                    const active = deptFilter === department
                    const widthPct = Math.max(6, Math.round((avg / maxDeptAvg) * 100))
                    return (
                      <li key={department}>
                        <button
                          type="button"
                          onClick={() => {
                            setDeptFilter((cur) => (cur === department ? 'ALL' : department))
                            setPage(0)
                          }}
                          className={cn(
                            'w-full rounded-xl p-1.5 text-left transition',
                            active ? 'bg-primary-50/75 ring-1 ring-primary/35' : 'hover:bg-bg/70',
                          )}
                        >
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span className="truncate font-semibold text-navy">
                              {department}{' '}
                              <span className="font-normal text-muted tabular-nums">({count})</span>
                            </span>
                            <span className="shrink-0 font-bold text-navy tabular-nums">{avg} yrs</span>
                          </div>
                          <div className="mt-1.5 h-2 w-full overflow-hidden rounded-full bg-bg">
                            <div
                              className="h-full rounded-full bg-violet-500 transition-all"
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </div>
            </div>
          </div>

          {/* Upcoming Work Anniversaries Strip (next 60 days) */}
          {anniversaries.length > 0 && (
            <div className="card p-4">
              <div className="flex items-center justify-between gap-2 border-b border-line pb-2.5">
                <div className="flex items-center gap-2">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-warning-50 text-warning">
                    <Sparkles className="size-3.5" />
                  </span>
                  <h3 className="text-[13px] font-bold text-navy">Upcoming work anniversaries</h3>
                  <span className="rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-bold text-muted tabular-nums">
                    Next 60 days
                  </span>
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {anniversaries.slice(0, 8).map(({ row, daysUntil, turningYears, dateIso, isMilestone }) => {
                  const content = (
                    <div
                      className={cn(
                        'flex items-center justify-between gap-2.5 rounded-xl border p-2.5 transition',
                        isMilestone
                          ? 'border-warning/40 bg-warning-50/35 hover:border-warning'
                          : 'border-line bg-bg/40 hover:border-primary/40 hover:bg-surface',
                      )}
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <TenureAvatar row={row} className="size-8 shrink-0 text-[11px] ring-2" />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-navy">{row.name}</p>
                          <p className="truncate text-[10.5px] text-muted">
                            {formatDate(dateIso)} ·{' '}
                            {daysUntil === 0 ? 'Today!' : daysUntil === 1 ? 'Tomorrow' : `in ${daysUntil}d`}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums',
                          isMilestone ? 'bg-warning text-white shadow-2xs' : 'bg-primary-50 text-primary',
                        )}
                      >
                        {ordinalYear(turningYears)} yr
                      </span>
                    </div>
                  )
                  return row.id ? (
                    <Link key={row.id} to={`/app/employees/${row.id}`}>
                      {content}
                    </Link>
                  ) : (
                    <div key={`${row.name}-${row.hireDate}`}>{content}</div>
                  )
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Single-Row Table Header + Dropdown Filters */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5 print:hidden">
          <p className="text-xs font-semibold text-muted">
            Showing <span className="font-bold text-navy tabular-nums">{filtered.length}</span>
            {hasLocalFilters ? ` of ${parsed.length}` : ''} active employee{filtered.length === 1 ? '' : 's'}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {/* Band Dropdown */}
            <DM.Root>
              <DM.Trigger asChild>
                <button
                  type="button"
                  className={cn(
                    'inline-flex h-8.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                    bandFilter === 'ALL'
                      ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                      : 'border-primary/40 bg-primary-50/75 text-primary',
                  )}
                >
                  <Filter className="size-3.5 text-muted" />
                  <span>{bandFilter === 'ALL' ? 'All bands' : bandFilter}</span>
                  <ChevronDown className="size-3.5 text-muted" />
                </button>
              </DM.Trigger>
              <DM.Portal>
                <DM.Content
                  align="end"
                  sideOffset={6}
                  className="z-50 w-52 rounded-xl border border-line bg-surface p-1 shadow-float"
                >
                  <DM.Item
                    onSelect={() => {
                      setBandFilter('ALL')
                      setPage(0)
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                      bandFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span>All bands</span>
                    {bandFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                  </DM.Item>
                  <DM.Separator className="my-1 h-px bg-line" />
                  {bandBreakdown.map(({ band, count }) => {
                    const tone = BAND_STYLE[band] ?? BAND_STYLE['1–2 years']
                    return (
                      <DM.Item
                        key={band}
                        onSelect={() => {
                          setBandFilter(band)
                          setPage(0)
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                          bandFilter === band ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                        )}
                      >
                        <span className="flex items-center gap-2">
                          <span className={cn('size-2 rounded-full', tone.dot)} />
                          <span>{band}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                            {count}
                          </span>
                          {bandFilter === band && <Check className="size-3.5 text-primary" />}
                        </span>
                      </DM.Item>
                    )
                  })}
                </DM.Content>
              </DM.Portal>
            </DM.Root>

            {/* Department Dropdown */}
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
                  {deptBreakdown.map(({ department, count }) => (
                    <DM.Item
                      key={department}
                      onSelect={() => {
                        setDeptFilter(department)
                        setPage(0)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                        deptFilter === department ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span className="truncate">{department}</span>
                      <span className="flex shrink-0 items-center gap-1.5">
                        <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                          {count}
                        </span>
                        {deptFilter === department && <Check className="size-3.5 text-primary" />}
                      </span>
                    </DM.Item>
                  ))}
                </DM.Content>
              </DM.Portal>
            </DM.Root>

            {hasLocalFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-bg/60 px-2.5 text-xs font-semibold text-muted transition hover:border-primary/40 hover:text-navy"
              >
                <X className="size-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        {!filtered.length ? (
          <div className="p-6 text-center">
            <EmptyState icon={Hourglass} title="No employees match these filters" description="Try clearing the band or department filter." />
            <button
              type="button"
              onClick={resetFilters}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary/45 hover:text-primary"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <>
            {/* Zero-Clip Desktop Table */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                    <th className="w-[26%] py-3 pr-2 pl-4">
                      <SortBtn label="Employee" active={sort.key === 'name'} desc={sort.desc} onClick={() => toggleSort('name')} />
                    </th>
                    <th className="w-[24%] px-2 py-3">
                      <SortBtn
                        label="Role & department"
                        active={sort.key === 'department'}
                        desc={sort.desc}
                        onClick={() => toggleSort('department')}
                      />
                    </th>
                    <th className="w-[14%] px-2 py-3">
                      <SortBtn
                        label="Hire date"
                        active={sort.key === 'hireDate'}
                        desc={sort.desc}
                        onClick={() => toggleSort('hireDate', true)}
                      />
                    </th>
                    <th className="w-[22%] px-2 py-3">
                      <SortBtn
                        label="Years of service"
                        active={sort.key === 'years'}
                        desc={sort.desc}
                        onClick={() => toggleSort('years', true)}
                      />
                    </th>
                    <th className="w-[14%] py-3 pr-4 pl-2 text-right">Band</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {visible.map((row) => {
                    const tone = BAND_STYLE[row.band] ?? BAND_STYLE['1–2 years']
                    const barPct = Math.max(4, Math.min(100, Math.round((row.years / summary.maxYears) * 100)))
                    const anniv = upcomingAnniversary(row.hireDate, today)
                    return (
                      <tr key={row.id ?? `${row.name}-${row.hireDate}`} className="group transition hover:bg-primary-50/35">
                        <td className="py-2.5 pr-2 pl-4">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <TenureAvatar row={row} className="size-8 shrink-0 text-[11px] ring-2" />
                            <div className="min-w-0">
                              {row.id ? (
                                <Link
                                  to={`/app/employees/${row.id}`}
                                  className="inline-flex max-w-full items-center gap-1 font-bold text-navy transition group-hover:text-primary"
                                >
                                  <span className="truncate">{row.name}</span>
                                  <ExternalLink className="size-3 shrink-0 opacity-0 transition group-hover:opacity-100" />
                                </Link>
                              ) : (
                                <p className="truncate font-bold text-navy">{row.name}</p>
                              )}
                              <p className="truncate font-mono text-[11px] text-muted">{row.employeeNo || row.employmentType || '—'}</p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5">
                          <p className="truncate font-semibold text-ink">{row.position || '—'}</p>
                          <p className="truncate text-[11px] text-muted">{row.department}</p>
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap tabular-nums">
                          <p className="font-semibold text-ink">{row.hireDate ? formatDate(row.hireDate) : '—'}</p>
                          {anniv && anniv.daysUntil <= 60 && (
                            <p className="text-[10.5px] font-semibold text-primary">
                              {ordinalYear(anniv.turningYears)} yr {anniv.daysUntil === 0 ? 'today' : `in ${anniv.daysUntil}d`}
                            </p>
                          )}
                        </td>
                        <td className="px-2 py-2.5">
                          <div className="flex items-center gap-2.5">
                            <span className="w-14 shrink-0 font-extrabold text-navy tabular-nums">{row.years.toFixed(1)} yrs</span>
                            <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg">
                              <div className={cn('h-full rounded-full', tone.bar)} style={{ width: `${barPct}%` }} />
                            </div>
                          </div>
                        </td>
                        <td className="py-2.5 pr-4 pl-2 text-right">
                          <span className={cn('inline-block rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap', tone.pill)}>
                            {row.band}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>

            {/* Mobile / Tablet Compact List */}
            <ul className="divide-y divide-line lg:hidden">
              {visible.map((row) => {
                const tone = BAND_STYLE[row.band] ?? BAND_STYLE['1–2 years']
                return (
                  <li key={row.id ?? `${row.name}-${row.hireDate}`} className="flex items-center justify-between gap-3 p-3.5">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <TenureAvatar row={row} className="size-9 shrink-0 text-xs ring-2" />
                      <div className="min-w-0">
                        {row.id ? (
                          <Link to={`/app/employees/${row.id}`} className="block truncate text-[13px] font-bold text-navy hover:text-primary">
                            {row.name}
                          </Link>
                        ) : (
                          <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
                        )}
                        <p className="truncate text-[11px] text-muted">
                          {row.position} · {row.department}
                        </p>
                        <p className="mt-0.5 text-[10.5px] text-muted tabular-nums">
                          Hired {row.hireDate ? formatDate(row.hireDate) : '—'}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className="text-xs font-extrabold text-navy tabular-nums">{row.years.toFixed(1)} yrs</span>
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap', tone.pill)}>
                        {row.band}
                      </span>
                    </div>
                  </li>
                )
              })}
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
  onClick,
}: {
  label: string
  active: boolean
  desc: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 uppercase transition hover:text-primary',
        active && 'text-primary',
      )}
    >
      <span>{label}</span>
      {active && <span>{desc ? '↓' : '↑'}</span>}
    </button>
  )
}
