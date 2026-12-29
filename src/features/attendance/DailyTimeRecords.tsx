import { useEffect, useMemo, useRef, useState, type DragEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { motion, AnimatePresence } from 'motion/react'
import {
  AlertTriangle,
  CalendarCheck,
  CalendarX,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eraser,
  FileUp,
  Info,
  Lock,
  MapPin,
  Plane,
  Search,
  Upload,
  Wand2,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Card } from '@/components/ui/Card'
import { EmployeeFilter } from '@/components/shared/EmployeeFilter'
import { Skeleton } from '@/components/ui/Misc'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { useDailyAttendance, useSaveTimeRecords } from '@/services/queries'
import type { DailyRow, DailyStatus, Punches } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { downloadCsv, parseCsv } from '@/lib/csv'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import {
  manilaToday,
  punchError,
  punchKeys,
  punchLabels,
  readTimeRecords,
  samePunches,
  shiftDay,
  timeRecordTemplate,
  emptyPunches,
} from '@/lib/timeRecords'

const statusBadge: Record<DailyStatus, { label: string; tone: BadgeTone }> = {
  present: { label: 'Present', tone: 'success' },
  late: { label: 'Late', tone: 'warning' },
  absent: { label: 'Absent', tone: 'danger' },
  leave: { label: 'On leave', tone: 'violet' },
  rest: { label: 'Rest day', tone: 'neutral' },
  holiday: { label: 'Holiday', tone: 'primary' },
  pending: { label: 'No time-in', tone: 'neutral' },
}

const sourceLabel: Record<NonNullable<DailyRow['source']>, string> = {
  azone: 'AZONE',
  biometric: 'Biometric',
  manual: 'HR',
  upload: 'Uploaded',
}

const lockedStatuses = new Set(['review', 'approved', 'released'])

type StatusFilter = 'all' | 'present' | 'late' | 'missing' | 'leave'
type ImportOutcome = { file: string; saved: number; skipped: number; blank: number; dates: string[]; errors: string[] } | null

/** HR's daily DTR: every employee's time in/out for one day — typed in, filled from the regular shift, or imported from a file. */
export function DailyTimeRecords({ picked, onPick }: { picked: string[]; onPick: (ids: string[]) => void }) {
  const [params, setParams] = useSearchParams()
  const today = manilaToday()
  const date = params.get('date') && params.get('date')! <= today ? params.get('date')! : today
  const setDate = (d: string) =>
    setParams(
      (p) => {
        p.set('date', d)
        return p
      },
      { replace: true },
    )

  const { data, isLoading, error: loadError } = useDailyAttendance(date)
  const save = useSaveTimeRecords()
  const role = useAuth((s) => s.session?.user.role)
  const [drafts, setDrafts] = useState<Record<string, Punches>>({})
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [outcome, setOutcome] = useState<ImportOutcome>(null)
  const [importing, setImporting] = useState(false)
  const [dragging, setDragging] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => setDrafts({}), [date, data])

  const locked = !!data?.period && lockedStatuses.has(data.period.status)
  const editable = can(role, 'attendance.manage') && !!data && !locked && date <= today

  const allRows = data?.rows ?? []
  const rows = useMemo(() => (picked.length ? allRows.filter((r) => picked.includes(r.employeeId)) : allRows), [allRows, picked])
  const current = (r: DailyRow): Punches => drafts[r.employeeId] ?? r
  const changed = allRows.filter((r) => drafts[r.employeeId] && !samePunches(drafts[r.employeeId], r))
  const invalid = changed.filter((r) => punchError(drafts[r.employeeId]))

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows.filter((r) => {
      if (statusFilter === 'present' && r.status !== 'present' && r.status !== 'late') return false
      if (statusFilter === 'late' && r.status !== 'late') return false
      if (statusFilter === 'missing' && r.status !== 'absent' && r.status !== 'pending') return false
      if (statusFilter === 'leave' && r.status !== 'leave') return false
      if (q && !`${r.name} ${r.employeeNo} ${r.department}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [rows, query, statusFilter])

  const count = (...s: DailyStatus[]) => rows.filter((r) => s.includes(r.status)).length
  const stats: { id: StatusFilter; icon: typeof CalendarCheck; label: string; value: number; color: string; activeBg: string }[] = [
    { id: 'present', icon: CalendarCheck, label: 'Present', value: count('present', 'late'), color: 'text-success', activeBg: 'bg-success-50/60' },
    { id: 'late', icon: Clock, label: 'Late', value: count('late'), color: 'text-warning', activeBg: 'bg-warning-50/60' },
    {
      id: 'missing',
      icon: CalendarX,
      label: date < today ? 'Absent' : 'No time-in yet',
      value: count('absent', 'pending'),
      color: 'text-danger',
      activeBg: 'bg-danger-50/60',
    },
    { id: 'leave', icon: Plane, label: 'On leave', value: count('leave'), color: 'text-violet', activeBg: 'bg-violet-50/60' },
  ]

  const setPunch = (r: DailyRow, key: (typeof punchKeys)[number], value: string) =>
    setDrafts((d) => ({ ...d, [r.employeeId]: { ...current(r), [key]: value || null } }))

  const fillBlanks = () => {
    if (!data) return
    const next = { ...drafts }
    for (const r of rows)
      if ((r.status === 'absent' || r.status === 'pending') && punchKeys.every((k) => !current(r)[k])) next[r.employeeId] = { ...(r.shift ?? data.shift) }
    setDrafts(next)
  }
  const blanksToFill = rows.filter((r) => (r.status === 'absent' || r.status === 'pending') && punchKeys.every((k) => !current(r)[k])).length

  const saveChanges = () =>
    save.mutate({
      source: 'manual',
      rows: changed.map((r) => ({ employeeId: r.employeeId, date, ...drafts[r.employeeId] })),
    })

  async function importFile(file: File) {
    setOutcome(null)
    save.reset()
    const name = file.name
    if (!/\.(csv|xlsx)$/i.test(name)) {
      setOutcome({
        file: name,
        saved: 0,
        skipped: 0,
        blank: 0,
        dates: [],
        errors: ['Use a .csv or .xlsx file. Older .xls files: open in Excel and Save As .xlsx.'],
      })
      return
    }
    setImporting(true)
    try {
      const sheet = /\.xlsx$/i.test(name) ? await (await import('read-excel-file/browser')).readSheet(file) : parseCsv(await file.text())
      const read = readTimeRecords(sheet as Parameters<typeof readTimeRecords>[0], allRows, date, today)
      let saved = 0
      if (read.rows.length) saved = (await save.mutateAsync({ source: 'upload', rows: read.rows })).saved
      setOutcome({ file: name, saved, skipped: read.errors.length, blank: read.blank, dates: read.dates, errors: read.errors })
    } catch (e) {
      setOutcome({ file: name, saved: 0, skipped: 0, blank: 0, dates: [], errors: [e instanceof Error ? e.message : 'Couldn’t read that file'] })
    } finally {
      setImporting(false)
    }
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setDragging(false)
    const file = e.dataTransfer.files?.[0]
    if (file && editable) void importFile(file)
  }

  return (
    <div
      className="relative space-y-3.5"
      onDragOver={(e) => {
        if (!editable || !e.dataTransfer.types.includes('Files')) return
        e.preventDefault()
        setDragging(true)
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node)) setDragging(false)
      }}
      onDrop={onDrop}
    >
      {/* Hidden file input (triggered by Upload button or drag & drop anywhere) */}
      <input
        ref={fileInput}
        type="file"
        accept=".csv,.xlsx,text/csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        className="sr-only"
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void importFile(f)
        }}
      />

      {/* Compact Day Navigator + Quick Import / Actions Bar */}
      <div className="card flex flex-col gap-2.5 p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5">
        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <div className="inline-flex items-center rounded-xl border border-line bg-bg p-0.5">
            <button
              type="button"
              aria-label="Previous day"
              disabled={changed.length > 0}
              onClick={() => setDate(shiftDay(date, -1))}
              className="flex size-8 items-center justify-center rounded-lg text-navy transition hover:bg-surface hover:text-primary disabled:opacity-35"
            >
              <ChevronLeft className="size-4" />
            </button>
            <input
              type="date"
              value={date}
              max={today}
              disabled={changed.length > 0}
              onChange={(e) => e.target.value && setDate(e.target.value)}
              aria-label="Day"
              className="h-8 bg-transparent px-2 text-xs font-semibold text-navy focus:outline-none disabled:opacity-50"
            />
            <button
              type="button"
              aria-label="Next day"
              disabled={changed.length > 0 || date >= today}
              onClick={() => setDate(shiftDay(date, 1))}
              className="flex size-8 items-center justify-center rounded-lg text-navy transition hover:bg-surface hover:text-primary disabled:opacity-35"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {date !== today && (
            <Button variant="soft" size="sm" className="h-9 px-3 text-xs" disabled={changed.length > 0} onClick={() => setDate(today)}>
              Today
            </Button>
          )}

          <div className="flex flex-wrap items-center gap-1.5 pl-1 text-xs">
            <span className="font-bold text-navy">{formatDate(date, 'EEEE, MMM d, yyyy')}</span>
            {data?.holiday && <Badge size="sm" tone="primary">Holiday</Badge>}
            {data?.weekend && !data.holiday && <Badge size="sm" tone="neutral">Weekend</Badge>}
            {data?.period && (
              <Badge size="sm" tone={locked ? 'neutral' : 'primary'}>
                {data.period.label} · {data.period.status}
              </Badge>
            )}
          </div>
        </div>

        {/* Right: Quick actions (Upload CSV/Excel + Fill blanks + Template) */}
        <div className="flex flex-wrap items-center gap-1.5">
          {editable && blanksToFill > 0 && data && (
            <Button
              variant="soft"
              size="sm"
              className="h-8.5 px-2.5 text-xs"
              onClick={fillBlanks}
              title="Fill employees who have no time record with their assigned shift"
            >
              <Wand2 className="size-3.5" /> Fill {blanksToFill} blank{blanksToFill > 1 ? 's' : ''}
            </Button>
          )}
          {editable && (
            <Button
              variant="outline"
              size="sm"
              className="h-8.5 px-2.5 text-xs"
              disabled={importing}
              onClick={() => fileInput.current?.click()}
              title="Upload or drag & drop a CSV / Excel DTR file anywhere on this page"
            >
              <Upload className="size-3.5" /> {importing ? 'Importing…' : 'Import CSV / Excel'}
            </Button>
          )}
          <Button
            variant="soft"
            size="sm"
            className="h-8.5 px-2.5 text-xs"
            disabled={!allRows.length}
            onClick={() => downloadCsv(`time-records-${date}.csv`, timeRecordTemplate(date, allRows))}
          >
            <Download className="size-3.5" /> {editable ? 'Template' : 'Export'}
          </Button>
        </div>
      </div>

      {loadError && (
        <p className="flex items-center gap-2 rounded-xl bg-danger-50 px-4 py-2.5 text-xs font-medium text-danger">
          <AlertTriangle className="size-4 shrink-0" /> Couldn’t load this day’s time records: {loadError.message}.
        </p>
      )}

      {locked && (
        <p className="flex items-center gap-2 rounded-xl bg-primary-50 px-4 py-2.5 text-xs font-medium text-primary">
          <Lock className="size-4 shrink-0" /> The {data!.period!.label} payroll is already {data!.period!.status}, so this day’s time records are locked.
        </p>
      )}

      <AnimatePresence>{outcome && <ImportResult outcome={outcome} viewing={date} onClose={() => setOutcome(null)} />}</AnimatePresence>

      {/* Interactive 4-stat hairline KPI strip — click any stat to filter */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {stats.map((s) => {
          const Icon = s.icon
          const active = statusFilter === s.id
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => setStatusFilter((cur) => (cur === s.id ? 'all' : s.id))}
              className={cn(
                'flex items-center justify-between px-4 py-3 text-left transition hover:bg-bg/70',
                active && s.activeBg,
              )}
            >
              <div>
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <Icon className={cn('size-3.5', s.color)} />
                  {s.label}
                </p>
                <p className={cn('mt-0.5 text-xl font-bold tabular-nums', s.color)}>{isLoading ? '—' : s.value}</p>
              </div>
              {active && <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-primary ring-1 ring-line">Filtered</span>}
            </button>
          )
        })}
      </div>

      {/* Main DTR Card */}
      <Card>
        {/* Filter bar */}
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <label className="relative block flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search employee, ID or dept…"
                className="h-9 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:ring-3 focus:ring-primary-100 focus:outline-none sm:text-[13px]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </label>

            <EmployeeFilter
              options={allRows.map((r) => ({ id: r.employeeId, name: r.name, department: r.department }))}
              value={picked}
              onChange={onPick}
            />
          </div>

          <div className="flex items-center justify-between gap-2 text-xs text-muted sm:justify-end">
            <span className="tabular-nums">
              Showing <strong className="text-navy">{visible.length}</strong> of {rows.length}
            </span>
            {(statusFilter !== 'all' || query !== '' || picked.length > 0) && (
              <button
                type="button"
                onClick={() => {
                  setStatusFilter('all')
                  setQuery('')
                  onPick([])
                }}
                className="font-semibold text-primary hover:underline"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {/* Desktop (lg+) zero-clipping precision table */}
        <div className="hidden lg:block">
          <table className="w-full text-xs xl:text-[13px]">
            <thead className="bg-bg/70 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <tr>
                <th className="py-2.5 pr-2 pl-4 text-left">Employee</th>
                <th className="px-2 py-2.5 text-left">Status</th>
                {punchKeys.map((k) => (
                  <th key={k} className="px-1.5 py-2.5 text-left">
                    {punchLabels[k]}
                  </th>
                ))}
                <th className="px-2 py-2.5 text-right" title="Minutes late · minutes of undertime">
                  Late / UT
                </th>
                <th className="px-2 py-2.5 text-right">Hrs</th>
                <th className="w-9 pr-3" />
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading &&
                Array.from({ length: 8 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={9} className="px-4 py-2.5">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))}
              {!isLoading &&
                visible.map((r) => {
                const p = current(r)
                const dirty = !!drafts[r.employeeId] && !samePunches(drafts[r.employeeId], r)
                const error = dirty ? punchError(p) : null
                const st = statusBadge[r.status]
                return (
                  <tr key={r.employeeId} className={cn('transition-colors hover:bg-primary-50/35', dirty && 'bg-primary-50/55', error && 'bg-danger-50/60')}>
                    <td className="py-2 pr-2 pl-4">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={r.name} className="size-7.5 shrink-0 text-[10.5px]" />
                        <div className="min-w-0">
                          <Link
                            to={`/app/attendance/employee/${r.employeeId}?month=${date.slice(0, 7)}`}
                            title="Open 1-month attendance calendar & DTR"
                            className="block truncate font-semibold text-navy transition hover:text-primary hover:underline"
                          >
                            {r.name}
                          </Link>
                          <span className="flex items-center gap-1 text-[10.5px] text-muted">
                            <span className="truncate">{r.employeeNo}</span>
                            {r.source && <span>· {sourceLabel[r.source]}</span>}
                            <GeoPins geo={r.geo} />
                            {r.cutoffOverridden && (
                              <span title="Cut-off totals were overridden directly on Cut-off summary.">
                                <Info className="size-3 text-warning" />
                              </span>
                            )}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td className="px-2 py-2">
                      {dirty ? (
                        <Badge size="sm" tone={error ? 'danger' : 'primary'}>
                          {error ? 'Check' : 'Unsaved'}
                        </Badge>
                      ) : (
                        <span className="inline-flex flex-wrap gap-1">
                          <Badge size="sm" tone={st.tone}>
                            {st.label}
                          </Badge>
                          {r.officialBusiness && (
                            <Badge size="sm" tone="primary">
                              OB
                            </Badge>
                          )}
                        </span>
                      )}
                    </td>
                    {punchKeys.map((k) => (
                      <td key={k} className="px-1.5 py-1.5">
                        {editable ? (
                          <input
                            type="time"
                            value={p[k] ?? ''}
                            onChange={(e) => setPunch(r, k, e.target.value)}
                            aria-label={`${punchLabels[k]} for ${r.name}`}
                            className={cn(
                              'w-[6.4rem] rounded-lg border bg-surface px-1.5 py-1 text-xs text-navy tabular-nums transition focus:border-primary focus:ring-3 focus:ring-primary-100 focus:outline-none xl:w-[7rem] xl:px-2',
                              error ? 'border-danger' : dirty && (p[k] ?? null) !== (r[k] ?? null) ? 'border-primary' : 'border-line',
                            )}
                          />
                        ) : (
                          <span className="tabular-nums text-ink">{p[k] ?? <span className="text-muted/40">—</span>}</span>
                        )}
                      </td>
                    ))}
                    <td className="px-2 py-2 text-right tabular-nums">
                      {dirty ? (
                        <span className="text-muted">…</span>
                      ) : r.lateMinutes || r.undertimeMinutes ? (
                        <span className="font-semibold whitespace-nowrap text-warning">
                          {r.lateMinutes ? `${r.lateMinutes}m` : ''}
                          {r.lateMinutes && r.undertimeMinutes ? ' · ' : ''}
                          {r.undertimeMinutes ? `UT ${r.undertimeMinutes}m` : ''}
                        </span>
                      ) : (
                        <span className="text-muted">0</span>
                      )}
                    </td>
                    <td className="px-2 py-2 text-right font-semibold tabular-nums text-navy">
                      {dirty ? <span className="text-muted">…</span> : r.hoursWorked || <span className="font-normal text-muted">0</span>}
                    </td>
                    <td className="pr-3 text-right">
                      {editable && punchKeys.some((k) => p[k]) && (
                        <button
                          type="button"
                          title="Clear this day’s times"
                          aria-label={`Clear times for ${r.name}`}
                          onClick={() => setDrafts((d) => ({ ...d, [r.employeeId]: { ...emptyPunches } }))}
                          className="rounded-lg p-1 text-muted transition hover:bg-danger-50 hover:text-danger"
                        >
                          <Eraser className="size-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                )
              })}
              {!isLoading && !visible.length && (
                <tr>
                  <td colSpan={9} className="px-5 py-10 text-center text-sm text-muted">
                    {allRows.length ? 'No employee matches your search or filter.' : 'No active employees on this day.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet (<1024px) dedicated responsive DTR cards */}
        <div className="p-3 lg:hidden">
          {isLoading ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-36 w-full rounded-2xl" />
              ))}
            </div>
          ) : !visible.length ? (
            <p className="py-10 text-center text-sm text-muted">
              {allRows.length ? 'No employee matches your search or filter.' : 'No active employees on this day.'}
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visible.map((r) => {
                const p = current(r)
                const dirty = !!drafts[r.employeeId] && !samePunches(drafts[r.employeeId], r)
                const error = dirty ? punchError(p) : null
                const st = statusBadge[r.status]
                return (
                  <div
                    key={r.employeeId}
                    className={cn(
                      'rounded-2xl border border-line bg-bg/50 p-3',
                      dirty && 'border-primary/40 bg-primary-50/40',
                      error && 'border-danger/40 bg-danger-50/50',
                    )}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={r.name} className="size-8 shrink-0 text-[11px]" />
                        <div className="min-w-0">
                          <Link
                            to={`/app/attendance/employee/${r.employeeId}?month=${date.slice(0, 7)}`}
                            className="block truncate text-[13px] font-bold text-navy hover:text-primary hover:underline"
                          >
                            {r.name}
                          </Link>
                          <p className="truncate text-[11px] text-muted">
                            {r.employeeNo} · {r.department}
                          </p>
                        </div>
                      </div>
                      <Badge size="sm" tone={dirty ? (error ? 'danger' : 'primary') : st.tone}>
                        {dirty ? (error ? 'Check' : 'Unsaved') : st.label}
                      </Badge>
                    </div>

                    <div className="mt-2.5 grid grid-cols-2 gap-2">
                      {punchKeys.map((k) => (
                        <label key={k} className="block">
                          <span className="mb-0.5 block text-[10px] font-semibold tracking-wider text-muted uppercase">{punchLabels[k]}</span>
                          {editable ? (
                            <input
                              type="time"
                              value={p[k] ?? ''}
                              onChange={(e) => setPunch(r, k, e.target.value)}
                              className="w-full rounded-lg border border-line bg-surface px-2 py-1.5 text-xs text-navy tabular-nums focus:border-primary focus:outline-none"
                            />
                          ) : (
                            <span className="block rounded-lg bg-surface px-2 py-1.5 text-xs tabular-nums text-ink">{p[k] ?? '—'}</span>
                          )}
                        </label>
                      ))}
                    </div>

                    <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-[11px]">
                      <span className="text-muted tabular-nums">
                        Hours: <strong className="text-navy">{dirty ? '…' : r.hoursWorked || 0}</strong>
                        {!dirty && (r.lateMinutes > 0 || (r.undertimeMinutes ?? 0) > 0) && (
                          <span className="ml-2 font-semibold text-warning">
                            {r.lateMinutes ? `${r.lateMinutes}m late` : ''}
                            {r.undertimeMinutes ? ` · ${r.undertimeMinutes}m UT` : ''}
                          </span>
                        )}
                      </span>
                      {editable && punchKeys.some((k) => p[k]) && (
                        <button
                          type="button"
                          onClick={() => setDrafts((d) => ({ ...d, [r.employeeId]: { ...emptyPunches } }))}
                          className="inline-flex items-center gap-1 font-semibold text-danger hover:underline"
                        >
                          <Eraser className="size-3" /> Clear
                        </button>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      </Card>

      {/* Sticky Save bar */}
      <AnimatePresence>
        {changed.length > 0 && (
          <motion.div
            initial={{ y: 40, opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: 40, opacity: 0 }}
            className="sticky bottom-20 z-30 flex flex-wrap items-center gap-3 rounded-2xl border border-line bg-surface px-5 py-3 shadow-float lg:bottom-5"
          >
            <p className="text-xs text-ink sm:text-sm">
              <b className="text-navy">{changed.length}</b> unsaved change{changed.length > 1 ? 's' : ''}
              {invalid.length > 0 && (
                <span className="text-danger">
                  {' '}
                  · fix {invalid.length} row{invalid.length > 1 ? 's' : ''} marked in red
                </span>
              )}
              {data?.period?.status === 'computed' && (
                <span className="text-warning"> · saving sends the {data.period.label} payroll back to Draft</span>
              )}
            </p>
            {save.isError && !importing && <p className="text-xs text-danger">{save.error.message}</p>}
            <div className="ml-auto flex gap-2">
              <Button variant="ghost" size="sm" className="h-8.5 text-xs" onClick={() => setDrafts({})} disabled={save.isPending}>
                Discard
              </Button>
              <Button size="sm" className="h-8.5 text-xs" onClick={saveChanges} disabled={save.isPending || invalid.length > 0}>
                {save.isPending ? 'Saving…' : 'Save time records'}
              </Button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Drag overlay */}
      {dragging && (
        <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center rounded-3xl border-2 border-dashed border-primary bg-primary-50/90 backdrop-blur-sm">
          <p className="flex items-center gap-3 text-lg font-bold text-primary">
            <FileUp className="size-7" /> Drop CSV or Excel file to import time records
          </p>
        </div>
      )}
    </div>
  )
}

function ImportResult({ outcome: o, viewing, onClose }: { outcome: NonNullable<ImportOutcome>; viewing: string; onClose: () => void }) {
  const ok = o.saved > 0
  const span =
    o.dates.length > 1
      ? `${formatDate(o.dates[0], 'MMM d')} – ${formatDate(o.dates[o.dates.length - 1], 'MMM d')}`
      : o.dates[0] && formatDate(o.dates[0], 'MMM d')
  return (
    <motion.div
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -6 }}
      className={cn('rounded-2xl border px-4 py-3', ok ? 'border-success/30 bg-success-50' : 'border-danger/30 bg-danger-50')}
    >
      <div className="flex items-start gap-3">
        {ok ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-success" /> : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-danger" />}
        <div className="min-w-0 flex-1 text-xs sm:text-sm">
          <p className={cn('font-semibold', ok ? 'text-success' : 'text-danger')}>
            {ok ? `Imported ${o.saved} time record${o.saved > 1 ? 's' : ''}${span ? ` for ${span}` : ''}` : `Nothing imported from ${o.file}`}
          </p>
          <p className="mt-0.5 text-ink">
            {[
              o.skipped && `${o.skipped} row${o.skipped > 1 ? 's' : ''} skipped`,
              o.blank && `${o.blank} without times ignored`,
              ok && o.dates.some((d) => d !== viewing) && 'switch days to see the others',
            ]
              .filter(Boolean)
              .join(' · ') || o.file}
          </p>
          {o.errors.length > 0 && (
            <ul className="mt-2 max-h-32 space-y-0.5 overflow-y-auto text-xs text-danger">
              {o.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
        </div>
        <button type="button" onClick={onClose} aria-label="Dismiss" className="rounded-lg p-1 text-muted hover:bg-surface/60">
          <X className="size-4" />
        </button>
      </div>
    </motion.div>
  )
}

const punchNames = { timeIn: 'Time in', breakOut: 'Break out', breakIn: 'Break in', timeOut: 'Time out' } as const

function GeoPins({ geo }: { geo?: DailyRow['geo'] }) {
  if (!geo) return null
  return (
    <>
      {(Object.keys(punchNames) as (keyof typeof punchNames)[]).map((k) => {
        const g = geo[k]
        if (!g) return null
        const where = g.site ? `${g.distance} m from ${g.site}${g.outside ? ' (outside)' : ''}` : `±${g.accuracy} m`
        return (
          <a
            key={k}
            href={`https://www.google.com/maps?q=${g.lat},${g.lng}`}
            target="_blank"
            rel="noreferrer noopener"
            title={`${punchNames[k]}: ${where}`}
            aria-label={`${punchNames[k]} location: ${where}`}
            className={cn('inline-flex', g.outside ? 'text-danger' : 'text-success')}
          >
            <MapPin className="size-3" />
          </a>
        )
      })}
    </>
  )
}
