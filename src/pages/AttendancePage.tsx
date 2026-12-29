import { useMemo, useState, type ChangeEvent } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  CalendarCheck,
  CalendarDays,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileUp,
  Lock,
  Pencil,
  RotateCcw,
  Search,
  Sigma,
  Timer,
  Upload,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Field'
import { PeriodSelect } from '@/components/shared/PeriodSelect'
import { Skeleton } from '@/components/ui/Misc'
import { useAttendance, usePeriod, useResetAttendance, useSaveAttendance } from '@/services/queries'
import type { AttendanceRow, PayrollPeriod } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { downloadCsv } from '@/lib/csv'
import { attendanceTemplate, readAttendanceCsv, type ImportResult } from '@/lib/attendanceImport'
import { cn } from '@/lib/cn'
import { DailyTimeRecords } from '@/features/attendance/DailyTimeRecords'
import { EmployeeFilter } from '@/components/shared/EmployeeFilter'
import { PresentDays, attendanceRate } from '@/components/shared/PresentDays'

const sourceBadge = { manual: 'Edited', upload: 'Uploaded' } as const
const PAGE_SIZE = 20
type SummarySort = 'name_asc' | 'name_desc' | 'absent_desc' | 'late_desc' | 'ot_desc' | 'present_desc'

const views = [
  { id: 'daily', label: 'Daily time records', icon: CalendarDays },
  { id: 'summary', label: 'Cut-off summary', icon: Sigma },
] as const

export function AttendancePage() {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'summary' ? 'summary' : 'daily'
  // Shared by both tabs, so the chosen employees stay picked when switching days or tabs
  const [picked, setPicked] = useState<string[]>([])

  return (
    <div className="flex flex-1 flex-col gap-3.5">
      {/* Compact header with inline view switcher */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Time</p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Attendance & DTR</h1>
          <p className="mt-0.5 text-xs text-muted">Enter daily punches or import CSV/Excel. Payroll uses the cut-off totals built from these records.</p>
        </div>

        <div className="inline-flex shrink-0 gap-1 rounded-xl border border-line bg-surface p-1 shadow-2xs">
          {views.map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setParams(id === 'daily' ? {} : { view: id }, { replace: true })}
              className={cn(
                'flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition sm:flex-none',
                view === id ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-primary-50 hover:text-primary',
              )}
            >
              <Icon className="size-3.5" /> {label}
            </button>
          ))}
        </div>
      </div>

      {view === 'daily' ? <DailyTimeRecords picked={picked} onPick={setPicked} /> : <CutoffSummary picked={picked} onPick={setPicked} />}
    </div>
  )
}

/** Per-employee totals for a whole cut-off (what payroll computes from), with HR's direct edits and uploads. */
function CutoffSummary({ picked, onPick }: { picked: string[]; onPick: (ids: string[]) => void }) {
  const [periodId, setPeriodId] = useState('')
  const { data, isLoading } = useAttendance(periodId)
  const [query, setQuery] = useState('')
  const [sort, setSort] = useState<SummarySort>('name_asc')
  const [page, setPage] = useState(0)

  const pickedRows = useMemo(() => (data && picked.length ? data.filter((r) => picked.includes(r.employeeId)) : (data ?? [])), [data, picked])
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const list = q ? pickedRows.filter((r) => `${r.name} ${r.employeeNo} ${r.department}`.toLowerCase().includes(q)) : pickedRows
    return [...list].sort((a, b) => {
      switch (sort) {
        case 'name_asc':
          return a.name.localeCompare(b.name)
        case 'name_desc':
          return b.name.localeCompare(a.name)
        case 'absent_desc':
          return b.absentDays - a.absentDays || a.name.localeCompare(b.name)
        case 'late_desc':
          return b.lateMinutes - a.lateMinutes || a.name.localeCompare(b.name)
        case 'ot_desc':
          return b.overtimeHours - a.overtimeHours || a.name.localeCompare(b.name)
        case 'present_desc':
          return b.daysPresent - a.daysPresent || a.name.localeCompare(b.name)
      }
    })
  }, [pickedRows, query, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const { data: period } = usePeriod(periodId)
  const role = useAuth((s) => s.session?.user.role)
  const [editing, setEditing] = useState<AttendanceRow | null>(null)
  const [uploading, setUploading] = useState(false)

  const canManage = can(role, 'attendance.manage')
  const open = period?.status === 'draft' || period?.status === 'computed'
  const editable = canManage && open
  const totals = (k: keyof AttendanceRow) => pickedRows.reduce((s, r) => s + (r[k] as number), 0)

  const stats = [
    {
      icon: CalendarCheck,
      color: 'text-success',
      label: 'Attendance rate',
      value: pickedRows.length && attendanceRate(pickedRows) !== null ? `${attendanceRate(pickedRows)}%` : '—',
    },
    { icon: CalendarX, color: 'text-danger', label: 'Absences', value: totals('absentDays') },
    { icon: Clock, color: 'text-warning', label: 'Late minutes', value: totals('lateMinutes') },
    { icon: Timer, color: 'text-primary', label: 'Overtime hours', value: totals('overtimeHours') },
  ]

  const loading = isLoading || !periodId

  return (
    <div className="flex flex-1 flex-col gap-3.5">
      {/* Unified period & actions bar */}
      <div className="card flex flex-col gap-2.5 p-2.5 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:px-3.5">
        <div className="flex flex-wrap items-center gap-2">
          <PeriodSelect value={periodId} onChange={(id) => { setPeriodId(id); setPage(0) }} />
          <EmployeeFilter
            options={(data ?? []).map((r) => ({ id: r.employeeId, name: r.name, department: r.department }))}
            value={picked}
            onChange={(ids) => { onPick(ids); setPage(0) }}
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="hidden text-xs text-muted xl:inline">Click any row to override cut-off totals.</span>
          {editable && (
            <Button variant="outline" size="sm" className="h-8.5 px-3 text-xs" onClick={() => setUploading(true)} disabled={!data}>
              <Upload className="size-3.5" /> Upload cut-off totals
            </Button>
          )}
          {data?.length ? (
            <Button
              variant="soft"
              size="sm"
              className="h-8.5 px-3 text-xs"
              onClick={() => downloadCsv(`attendance-${period?.end ?? 'cutoff'}.csv`, attendanceTemplate(data))}
            >
              <Download className="size-3.5" /> {editable ? 'Template' : 'Export'}
            </Button>
          ) : null}
        </div>
      </div>

      {canManage && period && !open && (
        <p className="flex items-center gap-2 rounded-xl bg-primary-50 px-4 py-2.5 text-xs font-medium text-primary">
          <Lock className="size-4 shrink-0" /> This cut-off’s payroll is already {period.status}, so its attendance is locked.
        </p>
      )}

      {/* Compact 4-stat hairline KPI strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {stats.map((s) => {
          const Icon = s.icon
          return (
            <div key={s.label} className="px-4 py-3">
              <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                <Icon className={cn('size-3.5', s.color)} />
                {s.label}
              </p>
              <p className={cn('mt-0.5 text-xl font-bold tabular-nums', s.color)}>{loading ? '—' : s.value}</p>
            </div>
          )
        })}
      </div>

      {/* Zero-clipping responsive Cut-off Summary */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-2 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <label className="relative block flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={query}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
              placeholder="Search employee, ID or dept…"
              className="h-9 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:ring-3 focus:ring-primary-100 focus:outline-none sm:text-[13px]"
            />
            {query && (
              <button
                type="button"
                onClick={() => {
                  setQuery('')
                  setPage(0)
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
              >
                <X className="size-3.5" />
              </button>
            )}
          </label>

          <span className="text-xs text-muted tabular-nums">
            Showing <strong className="text-navy">{filtered.length}</strong> employee{filtered.length === 1 ? '' : 's'}
          </span>
        </div>

        {/* Desktop (lg+) zero-horizontal-scroll proportional table */}
        <div className="hidden lg:block">
          <table className="w-full table-fixed text-xs xl:text-[13px]">
            <thead className="bg-bg/70 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <tr>
                <th className="w-[29%] py-2.5 pr-2 pl-4 text-left">
                  <SortBtn
                    label="Employee"
                    active={sort === 'name_asc' ? 'asc' : sort === 'name_desc' ? 'desc' : null}
                    onClick={() => setSort(sort === 'name_asc' ? 'name_desc' : 'name_asc')}
                  />
                </th>
                <th className="w-[19%] px-2 py-2.5 text-right">
                  <SortBtn
                    label="Present"
                    align="right"
                    active={sort === 'present_desc' ? 'desc' : null}
                    onClick={() => setSort('present_desc')}
                  />
                </th>
                <th className="w-[10%] px-2 py-2.5 text-right">
                  <SortBtn
                    label="Absent"
                    align="right"
                    active={sort === 'absent_desc' ? 'desc' : null}
                    onClick={() => setSort('absent_desc')}
                  />
                </th>
                <th className="w-[10%] px-2 py-2.5 text-right">
                  <SortBtn
                    label="Late"
                    align="right"
                    active={sort === 'late_desc' ? 'desc' : null}
                    onClick={() => setSort('late_desc')}
                  />
                </th>
                <th className="w-[9%] px-2 py-2.5 text-right">
                  <SortBtn
                    label="OT"
                    align="right"
                    active={sort === 'ot_desc' ? 'desc' : null}
                    onClick={() => setSort('ot_desc')}
                  />
                </th>
                <th className="w-[9%] px-2 py-2.5 text-right">Paid</th>
                <th className="w-[9%] px-2 py-2.5 text-right">Unpaid</th>
                {editable && <th className="w-[5%] py-2.5 pr-4" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {loading &&
                Array.from({ length: 8 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={editable ? 8 : 7} className="px-4 py-2.5">
                      <Skeleton className="h-8 w-full" />
                    </td>
                  </tr>
                ))}
              {!loading &&
                visible.map((r) => (
                <tr
                  key={r.employeeId}
                  onClick={editable ? () => setEditing(r) : undefined}
                  className={cn('group transition-colors hover:bg-primary-50/45', editable && 'cursor-pointer')}
                >
                  <td className="py-2.5 pr-2 pl-4">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={r.name} className="size-8 shrink-0 text-[11px]" />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <Link
                            to={`/app/attendance/employee/${r.employeeId}${period?.start ? `?month=${period.start.slice(0, 7)}` : ''}`}
                            onClick={(e) => e.stopPropagation()}
                            title="Open 1-month attendance calendar & DTR"
                            className="truncate font-semibold text-navy transition hover:text-primary hover:underline"
                          >
                            {r.name}
                          </Link>
                          {(r.source === 'manual' || r.source === 'upload') && (
                            <Badge size="sm" tone="violet">
                              {sourceBadge[r.source]}
                            </Badge>
                          )}
                        </div>
                        <span className="block truncate text-[11px] text-muted">
                          {r.employeeNo} · {r.department}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    <PresentDays row={r} />
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {r.absentDays ? (
                      <Badge size="sm" tone="danger">
                        {r.absentDays}
                      </Badge>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {r.lateMinutes ? (
                      <Badge size="sm" tone="warning">
                        {r.lateMinutes}m
                      </Badge>
                    ) : (
                      <span className="text-muted">0</span>
                    )}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums">
                    {r.overtimeHours ? <span className="font-semibold text-primary">{r.overtimeHours}h</span> : <span className="text-muted">0</span>}
                  </td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-ink">{r.paidLeaveDays || <span className="text-muted">0</span>}</td>
                  <td className="px-2 py-2.5 text-right tabular-nums text-ink">{r.unpaidLeaveDays || <span className="text-muted">0</span>}</td>
                  {editable && (
                    <td className="py-2.5 pr-4 text-right">
                      <button
                        type="button"
                        aria-label={`Edit ${r.name}`}
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditing(r)
                        }}
                        className="rounded-lg p-1.5 text-muted transition hover:bg-primary-50 hover:text-primary"
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {!loading && visible.length === 0 && (
                <tr>
                  <td colSpan={editable ? 8 : 7} className="px-5 py-10 text-center text-sm text-muted">
                    No matching employees.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet (<1024px) dedicated responsive cards */}
        <div className="p-3 lg:hidden">
          {loading ? (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-32 w-full rounded-2xl" />
              ))}
            </div>
          ) : visible.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No matching employees.</p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              {visible.map((r) => (
                <div
                  key={r.employeeId}
                  onClick={editable ? () => setEditing(r) : undefined}
                  className={cn('rounded-2xl border border-line bg-bg/55 p-3', editable && 'cursor-pointer hover:border-primary-200')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <Avatar name={r.name} className="size-8 shrink-0 text-[11px]" />
                      <div className="min-w-0">
                        <Link
                          to={`/app/attendance/employee/${r.employeeId}${period?.start ? `?month=${period.start.slice(0, 7)}` : ''}`}
                          onClick={(e) => e.stopPropagation()}
                          className="block truncate text-[13px] font-bold text-navy hover:text-primary hover:underline"
                        >
                          {r.name}
                        </Link>
                        <p className="truncate text-[11px] text-muted">
                          {r.employeeNo} · {r.department}
                        </p>
                      </div>
                    </div>
                    {editable && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          setEditing(r)
                        }}
                        className="rounded-lg p-1 text-muted hover:bg-surface hover:text-primary"
                        aria-label={`Edit ${r.name}`}
                      >
                        <Pencil className="size-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-surface p-2 text-center text-[11px] tabular-nums">
                    <div>
                      <p className="text-[9.5px] font-semibold text-muted uppercase">Present</p>
                      <p className="font-bold text-navy">
                        {r.daysPresent}/{r.workingDays}
                      </p>
                    </div>
                    <div>
                      <p className="text-[9.5px] font-semibold text-muted uppercase">Absent</p>
                      <p className={cn('font-bold', r.absentDays ? 'text-danger' : 'text-muted')}>{r.absentDays}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] font-semibold text-muted uppercase">Late</p>
                      <p className={cn('font-bold', r.lateMinutes ? 'text-warning' : 'text-muted')}>{r.lateMinutes}m</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] font-semibold text-muted uppercase">OT</p>
                      <p className={cn('font-bold', r.overtimeHours ? 'text-primary' : 'text-muted')}>{r.overtimeHours}h</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] font-semibold text-muted uppercase">Paid lv</p>
                      <p className="font-semibold text-ink">{r.paidLeaveDays}</p>
                    </div>
                    <div>
                      <p className="text-[9.5px] font-semibold text-muted uppercase">Unpaid lv</p>
                      <p className="font-semibold text-ink">{r.unpaidLeaveDays}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Centered pagination (20 per page, matching Employees page) */}
      {filtered.length > PAGE_SIZE && (
        <nav aria-label="Pagination" className="mt-auto flex flex-col items-center gap-1.5 pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-navy transition hover:border-primary-200 hover:bg-primary-50 hover:text-primary disabled:opacity-40"
            >
              <ChevronLeft className="size-3.5" /> Prev
            </button>
            {Array.from({ length: totalPages }, (_, i) => (
              <button
                key={i}
                type="button"
                onClick={() => setPage(i)}
                className={cn(
                  'inline-flex size-8 items-center justify-center rounded-xl text-xs font-semibold tabular-nums transition',
                  i === safePage ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-surface hover:text-primary',
                )}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={safePage >= totalPages - 1}
              className="inline-flex h-8 items-center gap-1 rounded-xl border border-line bg-surface px-2.5 text-xs font-semibold text-navy transition hover:border-primary-200 hover:bg-primary-50 hover:text-primary disabled:opacity-40"
            >
              Next <ChevronRight className="size-3.5" />
            </button>
          </div>
          <p className="text-[11px] text-muted tabular-nums">
            Showing {safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)} of {filtered.length}
          </p>
        </nav>
      )}

      {editing && period && <EditDialog period={period} row={editing} onClose={() => setEditing(null)} />}
      {uploading && period && data && <UploadDialog period={period} rows={data} onClose={() => setUploading(false)} />}
    </div>
  )
}

function SortBtn({
  label,
  active,
  align,
  onClick,
}: {
  label: string
  active: 'asc' | 'desc' | null
  align?: 'right'
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 transition hover:text-primary',
        align === 'right' && 'flex-row-reverse',
        active && 'text-primary',
      )}
    >
      {label}
      {active === 'asc' ? <ArrowUp className="size-3" /> : active === 'desc' ? <ArrowDown className="size-3" /> : <ArrowUpDown className="size-3 opacity-40" />}
    </button>
  )
}

function RecomputeNote({ period }: { period: PayrollPeriod }) {
  if (period.status !== 'computed') return null
  return (
    <p className="mb-4 flex gap-2 rounded-xl bg-warning-50 px-3.5 py-3 text-sm text-warning">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" />
      Payroll for this cut-off is already computed. Saving sends it back to Draft — compute it again afterwards.
    </p>
  )
}

/** Edit one employee's cut-off. Present is derived, so the days always add up to the working days. */
function EditDialog({ period, row, onClose }: { period: PayrollPeriod; row: AttendanceRow; onClose: () => void }) {
  const save = useSaveAttendance()
  const reset = useResetAttendance()
  const [v, setV] = useState({
    absentDays: String(row.absentDays),
    lateMinutes: String(row.lateMinutes),
    paidLeaveDays: String(row.paidLeaveDays),
    unpaidLeaveDays: String(row.unpaidLeaveDays),
  })
  const n = (s: string) => (s.trim() === '' ? 0 : Number(s))
  const absentDays = n(v.absentDays)
  const paidLeaveDays = n(v.paidLeaveDays)
  const unpaidLeaveDays = n(v.unpaidLeaveDays)
  const lateMinutes = n(v.lateMinutes)
  const daysPresent = row.workingDays - absentDays - paidLeaveDays - unpaidLeaveDays

  const halfOk = (x: number) => Number.isFinite(x) && x >= 0 && Number.isInteger(x * 2)
  const error = ![absentDays, paidLeaveDays, unpaidLeaveDays].every(halfOk)
    ? 'Days must be whole or half numbers (e.g. 1 or 0.5).'
    : !(Number.isInteger(lateMinutes) && lateMinutes >= 0)
      ? 'Late minutes must be a whole number.'
      : daysPresent < 0
        ? `Absences and leave can’t exceed the ${row.workingDays} working days.`
        : null
  const busy = save.isPending || reset.isPending
  const failure = save.error ?? reset.error

  const field = (key: keyof typeof v, label: string, step: string) => (
    <Field label={label}>
      <Input type="number" min={0} step={step} inputMode="decimal" value={v[key]} onChange={(e) => setV({ ...v, [key]: e.target.value })} />
    </Field>
  )

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit attendance · ${row.name}`}
      description={`${period.label} · ${row.workingDays} working days`}
    >
      <RecomputeNote period={period} />
      <form
        onSubmit={async (e) => {
          e.preventDefault()
          if (error) return
          await save.mutateAsync({
            periodId: period.id,
            source: 'manual',
            rows: [{ employeeId: row.employeeId, daysPresent, absentDays, lateMinutes, paidLeaveDays, unpaidLeaveDays }],
          })
          onClose()
        }}
        className="grid grid-cols-2 gap-3"
      >
        {field('absentDays', 'Absent (days)', '0.5')}
        {field('lateMinutes', 'Late (minutes)', '1')}
        {field('paidLeaveDays', 'Paid leave (days)', '0.5')}
        {field('unpaidLeaveDays', 'Unpaid leave (days)', '0.5')}
        <div className="col-span-2 flex items-center justify-between rounded-xl bg-bg px-4 py-3 text-sm">
          <span className="text-muted">Days present</span>
          <span className="font-bold text-navy">
            {Number.isFinite(daysPresent) ? daysPresent : '—'} <span className="font-normal text-muted">/ {row.workingDays}</span>
          </span>
        </div>
        <p className="col-span-2 text-xs text-muted">Overtime comes from approved filings on the Overtime page.</p>
        <div className="col-span-2 mt-1">
          {(error || failure) && <p className="mb-2 text-sm text-danger">{error ?? failure?.message}</p>}
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            {(row.source === 'manual' || row.source === 'upload') && (
              <Button
                type="button"
                variant="outline"
                disabled={busy}
                onClick={async () => {
                  await reset.mutateAsync({ periodId: period.id, employeeId: row.employeeId })
                  onClose()
                }}
              >
                <RotateCcw className="size-4" /> Use DTR records
              </Button>
            )}
            <Button type="submit" className="flex-1" disabled={busy || !!error}>
              {save.isPending ? 'Saving…' : 'Save attendance'}
            </Button>
          </div>
        </div>
      </form>
    </Dialog>
  )
}

/** Upload a CSV for the whole cut-off; preview the changes and problems before anything is saved. */
function UploadDialog({ period, rows, onClose }: { period: PayrollPeriod; rows: AttendanceRow[]; onClose: () => void }) {
  const save = useSaveAttendance()
  const [file, setFile] = useState<{ name: string; result: ImportResult } | null>(null)

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    if (!/\.csv$/i.test(f.name)) {
      setFile({ name: f.name, result: { changes: [], unchanged: 0, errors: ['Upload a .csv file. In Excel: File → Save As → CSV.'] } })
      return
    }
    setFile({ name: f.name, result: readAttendanceCsv(await f.text(), rows) })
  }

  const r = file?.result
  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Upload attendance"
      description={`${period.label} · one row per employee, matched by name`}
    >
      <RecomputeNote period={period} />
      <ol className="mb-4 space-y-1.5 text-sm text-ink">
        <li>
          1.{' '}
          <button
            type="button"
            className="font-semibold text-primary hover:underline"
            onClick={() => downloadCsv(`attendance-${period.end}.csv`, attendanceTemplate(rows))}
          >
            Download the template
          </button>{' '}
          — it’s pre-filled with the current numbers.
        </li>
        <li>2. Fill in Absent, Late (min), Paid and Unpaid leave. Leave Present blank to have it calculated.</li>
        <li>3. Save as CSV and upload it here.</li>
      </ol>

      <label className="flex cursor-pointer flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-primary-200 bg-primary-50/50 px-4 py-6 text-center transition hover:border-primary hover:bg-primary-50">
        <FileUp className="size-7 text-primary" />
        <span className="text-sm font-semibold text-navy">{file ? file.name : 'Choose a CSV file'}</span>
        <span className="text-xs text-muted">{file ? 'Choose another to replace it' : 'Exported from Excel, Google Sheets or your biometrics'}</span>
        <input type="file" accept=".csv,text/csv" className="sr-only" onChange={pick} />
      </label>

      {r && (
        <div className="mt-4 space-y-3">
          <div className="flex flex-wrap gap-2">
            <Badge tone="success">{r.changes.length} to update</Badge>
            <Badge tone="neutral">{r.unchanged} unchanged</Badge>
            {r.errors.length > 0 && <Badge tone="danger">{r.errors.length} with problems</Badge>}
          </div>
          {r.errors.length > 0 && (
            <ul className="max-h-32 space-y-1 overflow-y-auto rounded-xl bg-danger-50 px-3.5 py-2.5 text-xs text-danger">
              {r.errors.map((e) => (
                <li key={e}>{e}</li>
              ))}
            </ul>
          )}
          {r.changes.length > 0 && (
            <div className="max-h-48 overflow-y-auto rounded-xl border border-line">
              <table className="w-full text-xs">
                <thead className="sticky top-0 bg-surface text-muted">
                  <tr>
                    <th className="px-3 py-2 text-left font-semibold">Employee</th>
                    <th className="px-2 py-2 text-right font-semibold">Absent</th>
                    <th className="px-2 py-2 text-right font-semibold">Late</th>
                    <th className="px-2 py-2 text-right font-semibold">Leave</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {r.changes.map(({ input: i, before: b }) => (
                    <tr key={i.employeeId}>
                      <td className="px-3 py-1.5 font-medium text-navy">{b.name}</td>
                      <Diff from={b.absentDays} to={i.absentDays} />
                      <Diff from={b.lateMinutes} to={i.lateMinutes} />
                      <Diff from={b.paidLeaveDays + b.unpaidLeaveDays} to={i.paidLeaveDays + i.unpaidLeaveDays} />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {r.errors.length > 0 && r.changes.length > 0 && (
            <p className="text-xs text-muted">Rows with problems are skipped; those employees keep their current numbers.</p>
          )}
        </div>
      )}

      {save.isError && <p className="mt-3 text-sm text-danger">{save.error.message}</p>}
      <Button
        className="mt-5 w-full"
        disabled={!r?.changes.length || save.isPending}
        onClick={async () => {
          await save.mutateAsync({ periodId: period.id, source: 'upload', rows: r!.changes.map((c) => c.input) })
          onClose()
        }}
      >
        {save.isPending
          ? 'Saving…'
          : r?.changes.length
            ? `Update ${r.changes.length} employee${r.changes.length > 1 ? 's' : ''}`
            : 'Nothing to update yet'}
      </Button>
    </Dialog>
  )
}

function Diff({ from, to }: { from: number; to: number }) {
  return (
    <td className="px-2 py-1.5 text-right tabular-nums">
      {from === to ? (
        <span className="text-muted">{to}</span>
      ) : (
        <>
          <span className="text-muted line-through">{from}</span> <b className="text-navy">{to}</b>
        </>
      )}
    </td>
  )
}
