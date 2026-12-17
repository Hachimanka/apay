import { useState, type ReactNode } from 'react'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  Baby,
  BookOpen,
  Briefcase,
  CalendarClock,
  Check,
  ChevronDown,
  ClipboardPen,
  ClockAlert,
  FileBadge,
  FileQuestion,
  HeartHandshake,
  LogOut,
  PlaneTakeoff,
  Timer,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Select } from '@/components/ui/Field'
import { ApprovalBadge } from '@/components/shared/StatusBadges'
import { useDailyAttendance } from '@/services/queries'
import { filingDay, filingEffect, filingFacts, filingSummary, isTimeFiling, overtimeReady } from '@/features/requests/filings'
import type { ApprovalStatus, AzoneRequest, Employee, LeaveRecord, OvertimeKind, OvertimeRequest } from '@/services/types'
import { OT_MULTIPLIERS, dailyRate } from '@/lib/payroll'
import { formatDate, formatPeso } from '@/lib/format'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'

export const otKindLabel: Record<OvertimeKind, string> = {
  regular: 'Regular day',
  restDay: 'Rest day',
  specialHoliday: 'Special holiday',
  regularHoliday: 'Regular holiday',
}

export const otRate = (k: OvertimeKind) => `${Math.round(Number(OT_MULTIPLIERS[k]) * 100)}%`

export const leaveLabel: Record<LeaveRecord['type'], string> = {
  vacation: 'Vacation leave',
  sick: 'Sick leave',
  emergency: 'Emergency leave',
  birthday: 'Birthday leave',
  unpaid: 'Leave without pay',
}

export const requestIcon: Record<string, LucideIcon> = {
  coe: FileBadge,
  schedule_change: CalendarClock,
  overtime: Timer,
  maternity_leave: Baby,
  paternity_leave: Baby,
  solo_parent_leave: HeartHandshake,
  study_leave: BookOpen,
  dtr_discrepancy: ClipboardPen,
  no_dtr: ClockAlert,
  undertime: LogOut,
  official_business: Briefcase,
}

export type Source = 'leave' | 'overtime' | 'filing' | 'request'

export type RequestRow = {
  key: string
  source: Source
  id: string
  employeeId: string
  employeeName: string
  department: string
  type: string
  icon: LucideIcon
  summary: string
  impact: { text: string; tone: 'danger' | 'success' | 'muted' } | null
  status: ApprovalStatus
  sortDate: string
  leave?: LeaveRecord
  overtime?: OvertimeRequest
  request?: AzoneRequest
}

const filingImpact: Record<string, RequestRow['impact']> = {
  dtr_discrepancy: { text: 'Fixes time record', tone: 'muted' },
  no_dtr: { text: 'Adds time record', tone: 'muted' },
  undertime: { text: 'Unpaid (excused)', tone: 'danger' },
  official_business: { text: 'Counts as worked', tone: 'success' },
}

export const SOURCES: { id: Source | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'leave', label: 'Leaves' },
  { id: 'overtime', label: 'Overtime' },
  { id: 'filing', label: 'Time filings' },
  { id: 'request', label: 'Other' },
]

export const STATUSES: { id: ApprovalStatus | 'all'; label: string; dotClass?: string }[] = [
  { id: 'pending', label: 'Pending', dotClass: 'bg-warning' },
  { id: 'approved', label: 'Approved', dotClass: 'bg-success' },
  { id: 'rejected', label: 'Rejected', dotClass: 'bg-danger' },
  { id: 'all', label: 'All statuses' },
]

export const dateRange = (start: string, end: string) =>
  start === end ? formatDate(start) : `${formatDate(start, 'MMM d')} – ${formatDate(end)}`

export function buildRequestRows(
  leaves: LeaveRecord[] | undefined,
  overtime: OvertimeRequest[] | undefined,
  requests: AzoneRequest[] | undefined,
  employees: Employee[] | undefined,
): RequestRow[] {
  const basic = new Map((employees ?? []).map((e) => [e.id, e.monthlyBasic]))
  const out: RequestRow[] = []

  for (const l of leaves ?? []) {
    const b = basic.get(l.employeeId)
    out.push({
      key: `leave-${l.id}`,
      source: 'leave',
      id: l.id,
      employeeId: l.employeeId,
      employeeName: l.employeeName,
      department: l.department,
      type: leaveLabel[l.type] ?? l.type,
      icon: PlaneTakeoff,
      summary: `${dateRange(l.start, l.end)} · ${l.days} day${l.days === 1 ? '' : 's'}`,
      impact: l.paid
        ? { text: 'With pay', tone: 'muted' }
        : { text: b ? `−${formatPeso(dailyRate(b).times(l.days).toFixed(2))}` : 'Without pay', tone: 'danger' },
      status: l.status,
      sortDate: l.start,
      leave: l,
    })
  }

  for (const o of (overtime ?? []).filter((x) => !x.requestId)) {
    out.push({
      key: `ot-${o.id}`,
      source: 'overtime',
      id: o.id,
      employeeId: o.employeeId,
      employeeName: o.employeeName,
      department: o.department,
      type: 'Overtime',
      icon: Timer,
      summary: `${formatDate(o.date)} · ${o.hours} h · ${otKindLabel[o.kind]} (${otRate(o.kind)})`,
      impact: { text: `+${o.hours} h OT`, tone: 'success' },
      status: o.status,
      sortDate: o.date,
      overtime: o,
    })
  }

  for (const r of requests ?? []) {
    const structured = filingSummary(r)
    const filedOt = overtimeReady(r) ? (r.data!.hours as number) : null
    out.push({
      key: `req-${r.id}`,
      source: r.kind === 'overtime' ? 'overtime' : isTimeFiling(r.kind) ? 'filing' : 'request',
      id: r.id,
      employeeId: r.employeeId,
      employeeName: r.employeeName,
      department: r.department,
      type: r.title,
      icon: requestIcon[r.kind] ?? FileQuestion,
      summary: r.overtime
        ? `${formatDate(r.overtime.date)} · ${r.overtime.hours} h · ${otKindLabel[r.overtime.kind]}`
        : structured
          ? `${structured} — ${r.details}`
          : r.details,
      impact: r.overtime
        ? { text: `+${r.overtime.hours} h OT`, tone: 'success' }
        : filedOt
          ? { text: `+${filedOt} h OT`, tone: 'success' }
          : (filingImpact[r.kind] ?? null),
      status: r.status,
      sortDate: r.startDate ?? r.filedAt.slice(0, 10),
      request: r,
    })
  }

  return out.sort((a, b) => b.sortDate.localeCompare(a.sortDate))
}

export type RequestsDesignProps = {
  all: RequestRow[]
  shown: RequestRow[]
  pending: RequestRow[]
  stats: { waiting: number; unpaidTotal: string; approvedOtHours: number }
  loading: boolean
  canDecide: boolean
  busy: boolean
  source: Source | 'all'
  setSource: (s: Source | 'all') => void
  status: ApprovalStatus | 'all'
  setStatus: (s: ApprovalStatus | 'all') => void
  search: string
  setSearch: (s: string) => void
  picked: string[]
  setPicked: (ids: string[]) => void
  employeeOptions: { id: string; name: string; department: string }[]
  ticked: Set<string>
  tickable: RequestRow[]
  toggleTick: (key: string) => void
  toggleAllTicks: (checked: boolean) => void
  onOpenRow: (row: RequestRow) => void
  onDecide: (row: RequestRow, to: 'approved' | 'rejected') => void
}

export function getRowFacts(row: RequestRow): [string, string][] {
  const r = row.request
  if (row.leave) {
    return [
      ['Dates', dateRange(row.leave.start, row.leave.end)],
      ['Days', String(row.leave.days)],
      ['Pay impact', row.leave.paid ? 'With pay' : `Without pay${row.impact ? ` (${row.impact.text})` : ''}`],
    ]
  }
  if (row.overtime) {
    return [
      ['Date', formatDate(row.overtime.date)],
      ['Hours', `${row.overtime.hours} h`],
      ['Type', `${otKindLabel[row.overtime.kind]} · paid at ${otRate(row.overtime.kind)}`],
      ['Reason', row.overtime.reason || '—'],
    ]
  }
  if (!r) return []
  return [
    ...filingFacts(r),
    ['Filed', `${formatDate(r.filedAt, 'MMM d, yyyy · h:mm a')}${r.filedByHr ? ' · by HR' : ''}`],
    ...(r.overtime
      ? ([['Paid as', `${r.overtime.hours} h on ${formatDate(r.overtime.date)} · ${otKindLabel[r.overtime.kind]}`]] as [string, string][])
      : []),
    ...(r.decidedBy ? ([['Decided by', r.decidedBy]] as [string, string][]) : []),
  ]
}

export function ImpactChip({ impact }: { impact: RequestRow['impact'] }) {
  if (!impact) return <span className="text-xs text-muted">—</span>
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold whitespace-nowrap tabular-nums',
        impact.tone === 'danger'
          ? 'bg-danger-50 text-danger'
          : impact.tone === 'success'
            ? 'bg-success-50 text-success'
            : 'bg-bg text-muted ring-1 ring-line',
      )}
    >
      {impact.text}
    </span>
  )
}

export function StatusDropdown({
  value,
  onChange,
  counts,
}: {
  value: ApprovalStatus | 'all'
  onChange: (v: ApprovalStatus | 'all') => void
  counts: Record<ApprovalStatus | 'all', number>
}) {
  const active = STATUSES.find((s) => s.id === value) ?? STATUSES[0]
  return (
    <DM.Root>
      <DM.Trigger
        aria-label="Filter by status"
        className={cn(
          'group inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-3 focus-visible:ring-primary-100',
          value !== 'pending'
            ? 'border-primary/40 bg-primary-50 text-primary'
            : 'border-line bg-bg text-navy hover:border-primary-200 hover:bg-surface',
        )}
      >
        {active.dotClass && <span className={cn('size-2 shrink-0 rounded-full', active.dotClass)} />}
        <span>{active.label}</span>
        <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] leading-none font-bold text-muted ring-1 ring-line tabular-nums">
          {counts[value]}
        </span>
        <ChevronDown className="size-3.5 text-muted transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={6} className="z-50 w-48 rounded-2xl border border-line bg-surface p-1.5 shadow-float">
          <DM.Label className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">Status</DM.Label>
          <DM.Separator className="my-1 h-px bg-line" />
          {STATUSES.map((opt) => {
            const selected = opt.id === value
            return (
              <DM.Item
                key={opt.id}
                onSelect={() => onChange(opt.id)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium outline-none',
                  selected ? 'bg-primary-50 font-semibold text-primary' : 'text-ink data-highlighted:bg-primary-50/70 data-highlighted:text-primary',
                )}
              >
                <span className="flex items-center gap-2">
                  {opt.dotClass && <span className={cn('size-2 rounded-full', opt.dotClass)} />}
                  <span>{opt.label}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums', selected ? 'bg-primary text-white' : 'bg-bg text-muted')}>
                    {counts[opt.id]}
                  </span>
                  <Check className={cn('size-3.5 text-primary', selected ? 'opacity-100' : 'opacity-0')} />
                </span>
              </DM.Item>
            )
          })}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  )
}

export function DayRecord({ employeeId, date }: { employeeId: string; date: string }) {
  const day = useDailyAttendance(date)
  const row = day.data?.rows.find((x) => x.employeeId === employeeId)
  const punches = row ? [row.timeIn, row.breakOut, row.breakIn, row.timeOut].map((t) => t ?? '—').join(' · ') : null
  const extras = row
    ? [
        row.lateMinutes ? `${row.lateMinutes} min late` : '',
        row.undertimeMinutes ? `${row.undertimeMinutes} min undertime` : '',
        row.officialBusiness ? 'official business' : '',
      ].filter(Boolean)
    : []
  return (
    <div className="mt-3 rounded-xl border border-line bg-bg/60 px-3.5 py-2.5 text-xs">
      <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Time record on file · {formatDate(date)}</p>
      {day.isLoading ? (
        <p className="mt-1 text-muted">Loading punches…</p>
      ) : !row ? (
        <p className="mt-1 text-muted">Not available</p>
      ) : (
        <p className="mt-1 font-semibold text-navy tabular-nums">
          {row.timeIn ? punches : 'No punches'}
          <span className="ml-2 font-normal text-muted">
            In · Break out · Break in · Out{extras.length ? ` — ${extras.join(', ')}` : ''}
          </span>
        </p>
      )}
    </div>
  )
}

export function RequestDetailBody({
  row,
  canDecide,
  busy,
  onDecide,
}: {
  row: RequestRow
  canDecide: boolean
  busy: boolean
  onDecide: (to: 'approved' | 'rejected') => void
}) {
  const r = row.request
  const facts = getRowFacts(row)

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <ApprovalBadge status={row.status} />
        <Badge size="sm" tone="neutral">
          {r?.filedByHr ? 'Filed by HR' : 'From AZONE'}
        </Badge>
        {row.impact && <ImpactChip impact={row.impact} />}
      </div>

      {r && <p className="mb-3.5 rounded-xl border border-line bg-bg/70 p-3.5 text-[13px] whitespace-pre-wrap text-ink">{r.details}</p>}

      <dl className="divide-y divide-line text-[13px]">
        {facts.map(([k, v]) => (
          <div key={k} className="flex justify-between gap-4 py-2">
            <dt className="shrink-0 text-muted">{k}</dt>
            <dd className="text-right font-semibold text-navy">{v}</dd>
          </div>
        ))}
      </dl>

      {r && filingDay(r) && (isTimeFiling(r.kind) || r.kind === 'overtime') && <DayRecord employeeId={r.employeeId} date={filingDay(r)!} />}

      {r?.kind === 'overtime' && row.status === 'pending' && (
        <p className="mt-3 text-xs text-muted">
          {overtimeReady(r)
            ? filingEffect.overtime
            : 'Approving asks for the date, hours and type so the overtime is paid in that cut-off.'}
        </p>
      )}
      {r && isTimeFiling(r.kind) && row.status === 'pending' && <p className="mt-3 text-xs text-muted">{filingEffect[r.kind]}</p>}

      {row.status === 'pending' && canDecide && (
        <div className="mt-4 grid grid-cols-2 gap-2">
          <Button variant="outline" size="sm" className="h-9 border-danger/30 text-danger hover:border-danger hover:bg-danger-50" disabled={busy} onClick={() => onDecide('rejected')}>
            <X className="size-4" /> Reject
          </Button>
          <Button size="sm" className="h-9" disabled={busy} onClick={() => onDecide('approved')}>
            <Check className="size-4" /> Approve
          </Button>
        </div>
      )}
    </div>
  )
}

export function RequestDialog({
  row,
  canDecide,
  busy,
  onDecide,
  onClose,
}: {
  row: RequestRow
  canDecide: boolean
  busy: boolean
  onDecide: (to: 'approved' | 'rejected') => void
  onClose: () => void
}) {
  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={row.type} description={`${row.employeeName} · ${row.department}`}>
      <RequestDetailBody row={row} canDecide={canDecide} busy={busy} onDecide={onDecide} />
    </Dialog>
  )
}

export function ApproveOvertimeDialog({
  request,
  busy,
  error,
  onApprove,
  onClose,
}: {
  request: AzoneRequest
  busy: boolean
  error?: string
  onApprove: (o: { date: string; hours: number; kind: OvertimeKind }) => void
  onClose: () => void
}) {
  const today = manilaToday()
  const [date, setDate] = useState(request.filedAt.slice(0, 10) > today ? today : request.filedAt.slice(0, 10))
  const [hours, setHours] = useState('')
  const [kind, setKind] = useState<OvertimeKind>('regular')
  const h = Number(hours)
  const invalid = !(h >= 0.5 && h <= 16 && Number.isInteger(h * 2))
    ? 'Enter 0.5 to 16 hours, in half hours'
    : !date || date > today
      ? 'Pick a date up to today'
      : null

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Approve overtime" description={`${request.employeeName} · confirm what to pay`}>
      <p className="mb-4 rounded-xl bg-bg p-4 text-sm whitespace-pre-wrap text-ink">“{request.details}”</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          if (!invalid) onApprove({ date, hours: h, kind })
        }}
        className="grid grid-cols-2 gap-3"
      >
        <Field label="Date worked">
          <Input type="date" max={today} value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Overtime hours">
          <Input
            type="number"
            min={0.5}
            max={16}
            step={0.5}
            inputMode="decimal"
            placeholder="e.g. 3"
            autoFocus
            value={hours}
            onChange={(e) => setHours(e.target.value)}
          />
        </Field>
        <div className="col-span-2">
          <Field label="Type">
            <Select value={kind} onChange={(e) => setKind(e.target.value as OvertimeKind)}>
              {(Object.keys(OT_MULTIPLIERS) as OvertimeKind[]).map((k) => (
                <option key={k} value={k}>
                  {otKindLabel[k]} — paid at {otRate(k)}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="col-span-2 text-xs text-muted">
          Only hours beyond 8 that day — the first 8 hours on a rest day or holiday are paid from the time records. Paid in the cut-off that
          includes this date; a computed payroll goes back to Draft.
        </p>
        {(error || (hours && invalid)) && <p className="col-span-2 text-sm text-danger">{error ?? invalid}</p>}
        <Button type="submit" className="col-span-2" disabled={busy || !!invalid}>
          <Check className="size-4" /> {busy ? 'Approving…' : 'Approve & pay overtime'}
        </Button>
      </form>
    </Dialog>
  )
}

export function ConfirmDecisionDialog({
  rows,
  action,
  busy,
  error,
  onConfirm,
  onClose,
}: {
  rows: RequestRow[]
  action: 'approved' | 'rejected'
  busy: boolean
  error?: string
  onConfirm: () => void
  onClose: () => void
}) {
  const isApprove = action === 'approved'
  const single = rows.length === 1 ? rows[0] : null
  const title = single
    ? `${isApprove ? 'Approve' : 'Reject'} ${single.type}?`
    : `${isApprove ? 'Approve' : 'Reject'} ${rows.length} selected requests?`
  const description = single
    ? `${single.employeeName} · ${single.department}`
    : `Confirm bulk ${isApprove ? 'approval' : 'rejection'} for ${rows.length} pending items`

  const effectNote = single?.request
    ? isApprove
      ? single.request.kind === 'overtime'
        ? filingEffect.overtime
        : isTimeFiling(single.request.kind)
          ? filingEffect[single.request.kind]
          : null
      : null
    : null

  return (
    <Dialog open onOpenChange={(o) => !o && !busy && onClose()} title={title} description={description}>
      <div className="space-y-4">
        {single ? (
          <div className="rounded-xl border border-line bg-bg/70 p-3.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <span className="font-semibold text-navy">{single.type}</span>
              {single.impact && <ImpactChip impact={single.impact} />}
            </div>
            <p className="mt-1.5 leading-relaxed text-ink">{single.summary}</p>
            <p className="mt-1.5 text-[11px] text-muted">Date: {formatDate(single.sortDate, 'MMM d, yyyy')}</p>
          </div>
        ) : (
          <ul className="max-h-52 divide-y divide-line overflow-y-auto rounded-xl border border-line bg-bg/60 text-xs">
            {rows.map((r) => (
              <li key={r.key} className="flex items-center justify-between gap-3 px-3 py-2">
                <div className="min-w-0">
                  <p className="truncate font-semibold text-navy">{r.employeeName}</p>
                  <p className="truncate text-[11px] text-muted">
                    {r.type} · {formatDate(r.sortDate, 'MMM d')}
                  </p>
                </div>
                {r.impact && <ImpactChip impact={r.impact} />}
              </li>
            ))}
          </ul>
        )}

        <p className="text-xs text-muted">
          {effectNote ? `${effectNote} ` : ''}
          {single
            ? `${single.employeeName} will be notified in AZONE.`
            : `All affected employees will be notified in AZONE.`}
        </p>

        {error && <p className="rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{error}</p>}

        <div className="grid grid-cols-2 gap-2 pt-1">
          <Button type="button" variant="outline" size="sm" className="h-9" disabled={busy} onClick={onClose}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={busy}
            onClick={onConfirm}
            className={cn(
              'h-9',
              !isApprove && 'bg-danger text-white shadow-[0_8px_20px_-8px_rgb(220_38_38/0.55)] hover:bg-danger/90',
            )}
          >
            {isApprove ? <Check className="size-4" /> : <X className="size-4" />}
            {busy ? (isApprove ? 'Approving…' : 'Rejecting…') : isApprove ? 'Confirm approve' : 'Confirm reject'}
          </Button>
        </div>
      </div>
    </Dialog>
  )
}

export function KpiStrip({ stats, loading }: { stats: RequestsDesignProps['stats']; loading: boolean }): ReactNode {
  return (
    <div className="card grid grid-cols-1 divide-y divide-line sm:grid-cols-3 sm:divide-x sm:divide-y-0">
      <div className="flex items-center justify-between px-4 py-3 sm:block">
        <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Waiting for you</p>
        <p className="text-lg font-bold text-warning tabular-nums sm:mt-0.5 sm:text-xl">{loading ? '—' : stats.waiting}</p>
      </div>
      <div className="flex items-center justify-between px-4 py-3 sm:block">
        <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Approved leave without pay</p>
        <p className="text-lg font-bold text-danger tabular-nums sm:mt-0.5 sm:text-xl">{loading ? '—' : formatPeso(stats.unpaidTotal)}</p>
      </div>
      <div className="flex items-center justify-between px-4 py-3 sm:block">
        <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Approved overtime</p>
        <p className="text-lg font-bold text-success tabular-nums sm:mt-0.5 sm:text-xl">{loading ? '—' : `${stats.approvedOtHours} h`}</p>
      </div>
    </div>
  )
}
