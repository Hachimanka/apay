import { useMemo, useRef, useState } from 'react'
import { format, parseISO } from 'date-fns'
import {
  AlertTriangle,
  CalendarCheck,
  CalendarClock,
  CalendarX,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eraser,
  Lock,
  MapPin,
  Pencil,
  Plane,
  Printer,
  Wand2,
} from 'lucide-react'
import { Card } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Skeleton } from '@/components/ui/Misc'
import { useEmployeeMonthlyAttendance, useSaveTimeRecords } from '@/services/queries'
import type { EmployeeMonthDayStatus, EmployeeMonthlyAttendance, EmployeeMonthlyDay, Punches } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { downloadCsv } from '@/lib/csv'
import { cn } from '@/lib/cn'
import { emptyPunches, punchError, punchKeys, punchLabels } from '@/lib/timeRecords'

type FilterKind = 'all' | 'present' | 'late' | 'partial' | 'absent' | 'incomplete' | 'leave'

type StatusStyle = {
  label: string
  short: string
  pillClass: string
  tileClass: string
  dotColor: string
}

const STATUS_STYLE: Record<EmployeeMonthDayStatus, StatusStyle> = {
  present: {
    label: 'Present',
    short: 'P',
    pillClass: 'bg-success-50 text-success border-success/25',
    tileClass: 'bg-success-50/70 border-success/30 text-success',
    dotColor: 'var(--color-success)',
  },
  late: {
    label: 'Late',
    short: 'LT',
    pillClass: 'bg-warning-50 text-warning border-warning/30',
    tileClass: 'bg-warning-50/75 border-warning/35 text-warning',
    dotColor: 'var(--color-warning)',
  },
  partial: {
    label: 'Partial Duty',
    short: 'PD',
    pillClass: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-800/70',
    tileClass: 'bg-sky-50/80 border-sky-300/70 text-sky-700 dark:bg-sky-950/60 dark:border-sky-700/60 dark:text-sky-300',
    dotColor: '#0284c7',
  },
  absent: {
    label: 'Absent',
    short: 'AB',
    pillClass: 'bg-danger-50 text-danger border-danger/30',
    tileClass: 'bg-danger-50/75 border-danger/35 text-danger',
    dotColor: 'var(--color-danger)',
  },
  incomplete: {
    label: 'Missing Punch',
    short: 'MP',
    pillClass: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-800/70',
    tileClass: 'bg-orange-50/80 border-orange-300/70 text-orange-700 dark:bg-orange-950/60 dark:border-orange-700/60 dark:text-orange-300',
    dotColor: '#ea580c',
  },
  leave: {
    label: 'On Leave',
    short: 'LV',
    pillClass: 'bg-violet-50 text-violet border-violet/30',
    tileClass: 'bg-violet-50/75 border-violet/35 text-violet',
    dotColor: 'var(--color-violet)',
  },
  ob: {
    label: 'Official Bus.',
    short: 'OB',
    pillClass: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/60 dark:text-teal-300 dark:border-teal-800/70',
    tileClass: 'bg-teal-50/75 border-teal-300/70 text-teal-700 dark:bg-teal-950/60 dark:border-teal-700/60 dark:text-teal-300',
    dotColor: '#0d9488',
  },
  holiday: {
    label: 'Holiday',
    short: 'HOL',
    pillClass: 'bg-primary-50 text-primary border-primary/25',
    tileClass: 'bg-primary-50/75 border-primary/30 text-primary',
    dotColor: 'var(--color-primary)',
  },
  rest: {
    label: 'Rest Day',
    short: 'RD',
    pillClass: 'bg-bg text-muted border-line',
    tileClass: 'bg-bg/70 border-line text-muted',
    dotColor: 'var(--color-muted)',
  },
  upcoming: {
    label: 'Upcoming',
    short: '—',
    pillClass: 'bg-surface text-muted border-line',
    tileClass: 'bg-surface border-line/70 text-muted',
    dotColor: 'var(--color-line)',
  },
}

const sourceLabel: Record<NonNullable<EmployeeMonthlyDay['source']>, string> = {
  azone: 'AZONE',
  biometric: 'Biometric',
  manual: 'HR',
  upload: 'Uploaded',
}

const leaveLabels: Record<NonNullable<EmployeeMonthlyDay['leaveType']>, string> = {
  vacation: 'Vacation Leave',
  sick: 'Sick Leave',
  emergency: 'Emergency Leave',
  birthday: 'Birthday Leave',
  unpaid: 'Unpaid Leave',
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export function shiftMonth(month: string, delta: number) {
  const [y, m] = month.split('-').map(Number)
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1))
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`
}

function monthHeading(month: string) {
  const [y, m] = month.split('-').map(Number)
  return format(new Date(y, m - 1, 1), 'MMMM yyyy')
}

function clockToMinutes(clock: string | null) {
  if (!clock) return null
  const [h, m] = clock.split(':').map(Number)
  return h * 60 + m
}

function formatClock12(clock: string | null) {
  if (!clock) return '—'
  const [h, m] = clock.split(':').map(Number)
  const suffix = h >= 12 ? 'PM' : 'AM'
  const h12 = h % 12 || 12
  return `${h12}:${String(m).padStart(2, '0')} ${suffix}`
}

function dayRemark(d: EmployeeMonthlyDay) {
  if (d.beforeHire) return 'Before hire date'
  if (d.holidayName) return `${d.holidayName}${d.holidayType === 'regular' ? ' (Regular)' : ' (Special)'}`
  if (d.officialBusiness) return 'Approved Official Business'
  if (d.leaveType) return `${leaveLabels[d.leaveType]} (${d.leavePaid ? 'Paid' : 'Unpaid'})`
  if (d.status === 'incomplete') return 'Missing time out — needs HR review'
  if (d.status === 'partial') {
    const windowTag = d.dutyWindow === 'am' ? 'AM duty only' : d.dutyWindow === 'pm' ? 'PM duty only' : 'Short duty'
    return `${windowTag} · ${d.hoursWorked.toFixed(1)}h worked`
  }
  if (d.status === 'absent') return 'No time record / no leave filed'
  if (d.status === 'rest') return d.hoursWorked > 0 ? `Rest day work (${d.hoursWorked.toFixed(1)}h)` : 'Scheduled rest day'
  if (d.status === 'upcoming') return 'Upcoming workday'
  return d.overtimeHours > 0 ? `Approved OT +${d.overtimeHours}h` : ''
}

function statusPillText(d: EmployeeMonthlyDay) {
  if (d.status === 'partial') {
    if (d.dutyWindow === 'am') return 'Partial · AM'
    if (d.dutyWindow === 'pm') return 'Partial · PM'
    return 'Partial Duty'
  }
  if (d.status === 'late' && d.lateMinutes > 0) return `Late · ${d.lateMinutes}m`
  if (d.status === 'leave' && d.leaveType) {
    const abbr = { vacation: 'VL', sick: 'SL', emergency: 'EL', birthday: 'BL', unpaid: 'LWOP' }[d.leaveType]
    return `Leave · ${abbr}`
  }
  return STATUS_STYLE[d.status].label
}

function exportMonthlyCsv(data: EmployeeMonthlyAttendance) {
  const rows = data.days.map((d) => ({
    Date: d.date,
    Day: format(parseISO(d.date), 'EEE'),
    Status: statusPillText(d),
    'Time In': d.timeIn ?? '',
    'Break Out': d.breakOut ?? '',
    'Break In': d.breakIn ?? '',
    'Time Out': d.timeOut ?? '',
    'Hours Worked': d.hoursWorked ? Number(d.hoursWorked.toFixed(1)) : 0,
    'Late (min)': d.lateMinutes,
    'Undertime (min)': d.undertimeMinutes,
    'OT (hrs)': d.overtimeHours,
    Source: d.source ? sourceLabel[d.source] : '',
    Remarks: dayRemark(d),
  }))
  downloadCsv(`dtr-${data.employee.employeeNo}-${data.month}.csv`, rows)
}

/**
 * Look 2: Compact 1-Month Status Matrix + Attendance Breakdown Donut + Synchronized Full-Month DTR Log Table.
 * Used on both the standalone `/app/attendance/employee/:id` page and inside EmployeeDetailPage's Attendance tab.
 */
export function EmployeeMonthlyDtr({
  employeeId,
  month,
  onMonthChange,
  embedded = false,
}: {
  employeeId: string
  month: string
  onMonthChange: (nextMonth: string) => void
  embedded?: boolean
}) {
  const { data, isLoading, error } = useEmployeeMonthlyAttendance(employeeId, month)
  const role = useAuth((s) => s.session?.user.role)
  const canManage = can(role, 'attendance.manage')

  const [filter, setFilter] = useState<FilterKind>('all')
  const [selectedDate, setSelectedDate] = useState<string | null>(null)
  const [editingDay, setEditingDay] = useState<EmployeeMonthlyDay | null>(null)
  const rowRefs = useRef<Record<string, HTMLTableRowElement | null>>({})

  const matchesFilter = (d: EmployeeMonthlyDay) => {
    if (filter === 'all') return true
    if (filter === 'present') return d.status === 'present' || d.status === 'ob'
    return d.status === filter
  }

  const days = data?.days ?? []
  const filteredDays = useMemo(() => days.filter(matchesFilter), [days, filter])

  const selectedDay = useMemo(() => {
    if (!days.length) return null
    return days.find((d) => d.date === selectedDate) ?? days.find((d) => d.date === data?.today) ?? days[0]
  }, [days, selectedDate, data?.today])

  const firstWeekday = useMemo(() => {
    if (!days.length) return 0
    return new Date(`${days[0].date}T00:00:00Z`).getUTCDay()
  }, [days])

  const handleSelectDay = (d: EmployeeMonthlyDay, scrollToRow = false) => {
    setSelectedDate(d.date)
    if (scrollToRow) {
      if (!matchesFilter(d)) setFilter('all')
      requestAnimationFrame(() => {
        rowRefs.current[d.date]?.scrollIntoView({ behavior: 'smooth', block: 'center' })
      })
    }
  }

  const isDayEditable = (d: EmployeeMonthlyDay) =>
    canManage && !!data && !d.locked && !d.beforeHire && d.date <= data.today

  if (error) {
    return (
      <p className="flex items-center gap-2 rounded-xl bg-danger-50 px-4 py-3 text-xs font-medium text-danger">
        <AlertTriangle className="size-4 shrink-0" /> Couldn’t load monthly attendance: {error.message}
      </p>
    )
  }

  const summary = data?.summary
  const donutGradient = (() => {
    if (!summary || summary.workingDays === 0) return 'conic-gradient(var(--color-line) 0% 100%)'
    const total = summary.workingDays
    const p = (summary.presentDays / total) * 100
    const pd = (summary.partialDays / total) * 100
    const lv = (summary.leaveDays / total) * 100
    const ab = (summary.absentDays / total) * 100
    const s1 = p
    const s2 = s1 + pd
    const s3 = s2 + lv
    const s4 = s3 + ab
    return `conic-gradient(var(--color-success) 0% ${s1}%, #0284c7 ${s1}% ${s2}%, var(--color-violet) ${s2}% ${s3}%, var(--color-danger) ${s3}% ${s4}%, #ea580c ${s4}% 100%)`
  })()

  const filterChips: { id: FilterKind; label: string; count: number; dot?: string }[] = [
    { id: 'all', label: 'All days', count: days.length },
    { id: 'present', label: 'Present / OB', count: (summary?.presentDays ?? 0) - (summary?.lateDays ?? 0), dot: 'var(--color-success)' },
    { id: 'late', label: 'Late', count: summary?.lateDays ?? 0, dot: 'var(--color-warning)' },
    { id: 'partial', label: 'Partial Duty', count: summary?.partialDays ?? 0, dot: '#0284c7' },
    { id: 'absent', label: 'Absent', count: summary?.absentDays ?? 0, dot: 'var(--color-danger)' },
    { id: 'incomplete', label: 'Missing Punch', count: summary?.incompleteDays ?? 0, dot: '#ea580c' },
    { id: 'leave', label: 'On Leave', count: summary?.leaveDays ?? 0, dot: 'var(--color-violet)' },
  ]

  const currentManilaMonth = data?.today?.slice(0, 7) ?? month

  return (
    <div className="space-y-3.5">
      {/* Embedded month toolbar (standalone page renders month controls in its hero header) */}
      {embedded && (
        <div className="card flex flex-wrap items-center justify-between gap-2.5 p-3 sm:px-4">
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-xl border border-line bg-bg p-0.5">
              <button
                type="button"
                aria-label="Previous month"
                onClick={() => {
                  onMonthChange(shiftMonth(month, -1))
                  setFilter('all')
                  setSelectedDate(null)
                }}
                className="flex size-8 items-center justify-center rounded-lg text-navy transition hover:bg-surface hover:text-primary"
              >
                <ChevronLeft className="size-4" />
              </button>
              <span className="min-w-32 px-2 text-center text-xs font-bold text-navy">{monthHeading(month)}</span>
              <button
                type="button"
                aria-label="Next month"
                disabled={month >= currentManilaMonth}
                onClick={() => {
                  onMonthChange(shiftMonth(month, 1))
                  setFilter('all')
                  setSelectedDate(null)
                }}
                className="flex size-8 items-center justify-center rounded-lg text-navy transition hover:bg-surface hover:text-primary disabled:opacity-35"
              >
                <ChevronRight className="size-4" />
              </button>
            </div>
            {month !== currentManilaMonth && (
              <Button variant="soft" size="sm" className="h-8 text-xs" onClick={() => onMonthChange(currentManilaMonth)}>
                This month
              </Button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {data && (
              <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => exportMonthlyCsv(data)}>
                <Download className="size-3.5" /> Export CSV
              </Button>
            )}
          </div>
        </div>
      )}

      {/* 6-Stat Hairline KPI Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-3 lg:grid-cols-6 lg:divide-x lg:divide-y-0">
        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'present' ? 'all' : 'present'))}
          className={cn('px-4 py-3 text-left transition hover:bg-bg/70', filter === 'present' && 'bg-success-50/40')}
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <CalendarCheck className="size-3.5 text-success" /> Present
          </p>
          <p className="mt-0.5 flex items-baseline gap-1.5 text-xl font-extrabold text-success tabular-nums">
            <span>{isLoading ? '—' : summary?.presentDays ?? 0}</span>
            {!isLoading && summary && (
              <span className="text-[11px] font-semibold text-muted">/ {summary.workingDays}d</span>
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'partial' ? 'all' : 'partial'))}
          className={cn('px-4 py-3 text-left transition hover:bg-bg/70', filter === 'partial' && 'bg-sky-50/50 dark:bg-sky-950/30')}
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <CalendarClock className="size-3.5 text-sky-600 dark:text-sky-400" /> Partial Duty
          </p>
          <p className="mt-0.5 flex items-baseline gap-1.5 text-xl font-extrabold text-sky-700 tabular-nums dark:text-sky-300">
            <span>{isLoading ? '—' : summary?.partialDays ?? 0}</span>
            {!isLoading && summary && (
              <span className="text-[11px] font-semibold text-muted">
                {summary.partialDays === 1 ? 'day' : 'days'}
              </span>
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'absent' ? 'all' : 'absent'))}
          className={cn('px-4 py-3 text-left transition hover:bg-bg/70', filter === 'absent' && 'bg-danger-50/40')}
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <CalendarX className="size-3.5 text-danger" /> Absent
          </p>
          <p className="mt-0.5 flex items-baseline gap-1.5 text-xl font-extrabold text-danger tabular-nums">
            <span>{isLoading ? '—' : summary?.absentDays ?? 0}</span>
            <span className="text-[11px] font-semibold text-muted">full days</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'late' ? 'all' : 'late'))}
          className={cn('px-4 py-3 text-left transition hover:bg-bg/70', filter === 'late' && 'bg-warning-50/40')}
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Clock className="size-3.5 text-warning" /> Late
          </p>
          <p className="mt-0.5 flex items-baseline gap-1.5 text-xl font-extrabold text-warning tabular-nums">
            <span>{isLoading ? '—' : summary?.lateDays ?? 0}</span>
            {!isLoading && summary && (
              <span className="text-[11px] font-semibold text-muted">{summary.lateMinutes}m</span>
            )}
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'incomplete' ? 'all' : 'incomplete'))}
          className={cn('px-4 py-3 text-left transition hover:bg-bg/70', filter === 'incomplete' && 'bg-orange-50/50 dark:bg-orange-950/30')}
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <AlertTriangle className="size-3.5 text-orange-600 dark:text-orange-400" /> Missing Punch
          </p>
          <p className="mt-0.5 flex items-baseline gap-1.5 text-xl font-extrabold text-orange-600 tabular-nums dark:text-orange-400">
            <span>{isLoading ? '—' : summary?.incompleteDays ?? 0}</span>
            <span className="text-[11px] font-semibold text-muted">to fix</span>
          </p>
        </button>

        <button
          type="button"
          onClick={() => setFilter((f) => (f === 'leave' ? 'all' : 'leave'))}
          className={cn('px-4 py-3 text-left transition hover:bg-bg/70', filter === 'leave' && 'bg-violet-50/40')}
        >
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Plane className="size-3.5 text-violet" /> Leave / OT
          </p>
          <p className="mt-0.5 flex items-baseline gap-1.5 text-xl font-extrabold text-navy tabular-nums">
            <span>{isLoading ? '—' : summary?.leaveDays ?? 0}</span>
            {!isLoading && summary && (
              <span className="text-[11px] font-semibold text-muted">lv · {summary.overtimeHours}h OT</span>
            )}
          </p>
        </button>
      </div>

      {/* Look 2 Top Row: Compact 1-Month Status Matrix (left) + Attendance Breakdown Donut (right) */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        {/* Left: Compact 1-Month Status Matrix */}
        <Card className="p-4">
          <div className="mb-2.5 flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-navy">Monthly Status Matrix</h2>
              <p className="text-[11px] text-muted">Click any day to jump to its DTR record</p>
            </div>
            <span className="text-[11px] font-bold text-primary">{monthHeading(month)}</span>
          </div>

          {isLoading ? (
            <div className="grid grid-cols-7 gap-1.5">
              {Array.from({ length: 35 }, (_, i) => (
                <Skeleton key={i} className="aspect-square rounded-xl" />
              ))}
            </div>
          ) : (
            <>
              <div className="mb-1.5 grid grid-cols-7 gap-1.5 text-center text-[10px] font-extrabold tracking-wider text-muted uppercase">
                {WEEKDAYS.map((w) => (
                  <div key={w}>{w}</div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstWeekday }, (_, i) => (
                  <div key={`pad-${i}`} className="aspect-[1/0.92]" />
                ))}
                {days.map((d) => {
                  const st = STATUS_STYLE[d.status]
                  const dayNum = Number(d.date.slice(8, 10))
                  const selected = selectedDay?.date === d.date
                  const isToday = data?.today === d.date
                  const dim = !matchesFilter(d)
                  return (
                    <button
                      key={d.date}
                      type="button"
                      title={`${d.date} · ${statusPillText(d)}${d.timeIn ? ` (${d.timeIn}–${d.timeOut ?? '?'})` : ''}`}
                      onClick={() => handleSelectDay(d, true)}
                      className={cn(
                        'relative flex aspect-[1/0.92] flex-col items-center justify-between rounded-xl border p-1.5 transition hover:-translate-y-px hover:border-primary',
                        st.tileClass,
                        selected && 'ring-2 ring-primary ring-offset-1 ring-offset-surface',
                        dim && 'opacity-25',
                      )}
                    >
                      <span
                        className={cn(
                          'text-xs leading-none font-extrabold tabular-nums',
                          isToday
                            ? 'flex size-5 items-center justify-center rounded-full bg-primary text-[10.5px] text-white'
                            : 'text-navy',
                        )}
                      >
                        {dayNum}
                      </span>
                      <span className="text-[9px] leading-none font-extrabold tracking-wide uppercase">
                        {d.status === 'partial' && d.dutyWindow === 'am'
                          ? 'PD·A'
                          : d.status === 'partial' && d.dutyWindow === 'pm'
                            ? 'PD·P'
                            : st.short}
                      </span>
                    </button>
                  )
                })}
              </div>

              {/* Compact legend */}
              <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2.5 text-[10.5px] font-semibold text-muted">
                {(['present', 'late', 'partial', 'absent', 'incomplete', 'leave', 'ob', 'holiday'] as EmployeeMonthDayStatus[]).map((k) => (
                  <span key={k} className="inline-flex items-center gap-1">
                    <span className="size-2 rounded-xs" style={{ backgroundColor: STATUS_STYLE[k].dotColor }} />
                    {STATUS_STYLE[k].short} {STATUS_STYLE[k].label}
                  </span>
                ))}
              </div>
            </>
          )}
        </Card>

        {/* Right: Attendance Breakdown Donut + Cut-off Info */}
        <Card className="flex flex-col justify-between gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold text-navy">Monthly Attendance Breakdown</h2>
              <p className="text-[11.5px] text-muted">
                {summary
                  ? `Based on ${summary.workingDays} elapsed working day${summary.workingDays === 1 ? '' : 's'} (${summary.totalWorkingDays} total in month)`
                  : 'Loading attendance summary…'}
              </p>
            </div>
            {data && (
              <div className="flex flex-wrap items-center gap-1.5">
                {data.periods.map((p) => (
                  <span
                    key={p.id}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10.5px] font-bold',
                      p.locked ? 'border-line bg-bg text-muted' : 'border-primary/25 bg-primary-50 text-primary',
                    )}
                  >
                    {p.locked && <Lock className="size-3" />}
                    {p.label} · {p.status}
                  </span>
                ))}
              </div>
            )}
          </div>

          {isLoading ? (
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-[140px_1fr]">
              <Skeleton className="mx-auto size-32 rounded-full" />
              <div className="grid grid-cols-3 gap-2">
                {Array.from({ length: 6 }, (_, i) => (
                  <Skeleton key={i} className="h-16 rounded-xl" />
                ))}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 items-center gap-5 sm:grid-cols-[144px_1fr]">
              {/* Conic-gradient Donut Ring */}
              <div
                className="mx-auto grid size-34 place-items-center rounded-full"
                style={{ background: donutGradient }}
                aria-label={`Attendance rate ${summary?.attendanceRate ?? 0}%`}
              >
                <div className="flex size-24 flex-col items-center justify-center rounded-full bg-surface shadow-xs">
                  <span className="text-2xl leading-none font-extrabold text-navy tabular-nums">
                    {summary?.attendanceRate !== null && summary?.attendanceRate !== undefined ? `${summary.attendanceRate}%` : '—'}
                  </span>
                  <span className="mt-1 text-[10px] font-bold tracking-wider text-muted uppercase">Duty Rate</span>
                </div>
              </div>

              {/* 6 Breakdown Tiles */}
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
                  <p className="text-[10.5px] font-semibold text-muted">Full Present</p>
                  <p className="mt-0.5 text-lg font-extrabold text-success tabular-nums">{summary?.presentDays ?? 0}d</p>
                </div>
                <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
                  <p className="text-[10.5px] font-semibold text-muted">Partial Duty</p>
                  <p className="mt-0.5 text-lg font-extrabold text-sky-700 tabular-nums dark:text-sky-300">
                    {summary?.partialDays ?? 0}d
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
                  <p className="text-[10.5px] font-semibold text-muted">Absent</p>
                  <p className="mt-0.5 text-lg font-extrabold text-danger tabular-nums">{summary?.absentDays ?? 0}d</p>
                </div>
                <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
                  <p className="text-[10.5px] font-semibold text-muted">Late / UT</p>
                  <p className="mt-0.5 text-base font-extrabold text-warning tabular-nums">
                    {summary?.lateMinutes ?? 0}m
                    {summary && summary.undertimeMinutes > 0 ? ` · ${summary.undertimeMinutes}m` : ''}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
                  <p className="text-[10.5px] font-semibold text-muted">Total Hours</p>
                  <p className="mt-0.5 text-lg font-extrabold text-navy tabular-nums">
                    {summary ? `${summary.totalHoursWorked.toFixed(1)}h` : '0h'}
                  </p>
                </div>
                <div className="rounded-xl border border-line bg-bg/60 px-3 py-2.5">
                  <p className="text-[10.5px] font-semibold text-muted">Approved OT</p>
                  <p className="mt-0.5 text-lg font-extrabold text-primary tabular-nums">{summary?.overtimeHours ?? 0}h</p>
                </div>
              </div>
            </div>
          )}

          {/* Shift footer + quick actions */}
          {data && (
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line pt-3 text-xs">
              <span className="text-muted">
                Assigned shift: <strong className="text-navy">{data.shift.name}</strong> ({data.shift.regular.timeIn} – {data.shift.regular.timeOut} · {data.shift.netHours}h net)
              </span>
              <div className="flex items-center gap-1.5 print:hidden">
                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => exportMonthlyCsv(data)}>
                  <Download className="size-3.5" /> CSV
                </Button>
                <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => window.print()}>
                  <Printer className="size-3.5" /> Print
                </Button>
              </div>
            </div>
          )}
        </Card>
      </div>

      {/* Filter Bar */}
      <div className="card flex flex-wrap items-center justify-between gap-2.5 px-3.5 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {filterChips.map((c) => {
            const active = filter === c.id
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setFilter(c.id)}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-xs font-bold transition',
                  active
                    ? 'border-primary bg-primary text-white shadow-2xs'
                    : 'border-line bg-surface text-ink hover:border-primary-200 hover:text-primary',
                )}
              >
                {c.dot && (
                  <span
                    className="size-2 rounded-full"
                    style={{ backgroundColor: active ? '#ffffff' : c.dot }}
                  />
                )}
                <span>{c.label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.25 text-[10px] font-extrabold tabular-nums',
                    active ? 'bg-white/20 text-white' : 'bg-bg text-navy',
                  )}
                >
                  {c.count}
                </span>
              </button>
            )
          })}
        </div>

        <div className="flex items-center gap-2 text-xs text-muted">
          <span className="tabular-nums">
            Showing <strong className="text-navy">{filteredDays.length}</strong> of {days.length} days
          </span>
          {selectedDay && isDayEditable(selectedDay) && (
            <Button variant="soft" size="sm" className="h-8 px-3 text-xs" onClick={() => setEditingDay(selectedDay)}>
              <Pencil className="size-3.5" /> Edit {format(parseISO(selectedDay.date), 'MMM d')}
            </Button>
          )}
        </div>
      </div>

      {/* Look 2 Bottom Card: Synchronized Full-Month DTR Log Table */}
      <Card className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
          <div>
            <h3 className="text-sm font-extrabold text-navy">Daily Time Record Log · {monthHeading(month)}</h3>
            <p className="text-[11.5px] text-muted">
              Full chronological log synchronized with the status matrix above
              {canManage ? ' · click any editable day to adjust punches' : ''}
            </p>
          </div>
          {data?.periods.some((p) => p.locked) && (
            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-muted">
              <Lock className="size-3" /> Lock icon marks finalized cut-off days
            </span>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full text-xs xl:text-[13px]">
            <thead className="bg-bg/70 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <tr>
                <th className="py-2.5 pr-2 pl-4 text-left">Date</th>
                <th className="px-2 py-2.5 text-left">Status</th>
                <th className="px-2 py-2.5 text-left">Shift Coverage</th>
                <th className="px-2 py-2.5 text-left">Time In</th>
                <th className="px-2 py-2.5 text-left">Break</th>
                <th className="px-2 py-2.5 text-left">Time Out</th>
                <th className="px-2 py-2.5 text-right">Hours</th>
                <th className="px-2 py-2.5 text-right">Late / UT</th>
                <th className="px-2 py-2.5 text-left">Source / Remarks</th>
                {canManage && <th className="w-10 py-2.5 pr-4" />}
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {isLoading &&
                Array.from({ length: 8 }, (_, i) => (
                  <tr key={i}>
                    <td colSpan={canManage ? 10 : 9} className="px-4 py-2.5">
                      <Skeleton className="h-7 w-full" />
                    </td>
                  </tr>
                ))}
              {!isLoading &&
                filteredDays.map((d) => {
                  const st = STATUS_STYLE[d.status]
                  const selected = selectedDay?.date === d.date
                  const editable = isDayEditable(d)
                  const isMutedRow = d.status === 'rest' || d.status === 'upcoming'
                  return (
                    <tr
                      key={d.date}
                      ref={(el) => {
                        rowRefs.current[d.date] = el
                      }}
                      onClick={() => {
                        setSelectedDate(d.date)
                        if (editable) setEditingDay(d)
                      }}
                      className={cn(
                        'transition-colors hover:bg-primary-50/40',
                        editable && 'cursor-pointer',
                        selected && 'bg-primary-50/65',
                        isMutedRow && !selected && 'opacity-70',
                      )}
                    >
                      <td className="py-2.5 pr-2 pl-4 whitespace-nowrap tabular-nums">
                        <span className="font-bold text-navy">{format(parseISO(d.date), 'MMM dd')}</span>
                        <span className="ml-1.5 text-[11px] font-semibold text-muted">{format(parseISO(d.date), 'EEE')}</span>
                        {d.locked && <Lock className="ml-1.5 inline size-3 text-muted/70" />}
                      </td>
                      <td className="px-2 py-2.5 whitespace-nowrap">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold', st.pillClass)}>
                          <span className="size-1.5 rounded-full bg-current" />
                          {statusPillText(d)}
                        </span>
                      </td>
                      <td className="px-2 py-2.5">
                        <ShiftCoverageBar day={d} shift={data?.shift} />
                      </td>
                      <td className="px-2 py-2.5 font-semibold text-navy tabular-nums">
                        {d.timeIn ? formatClock12(d.timeIn) : <span className="font-normal text-muted">—</span>}
                      </td>
                      <td className="px-2 py-2.5 text-muted tabular-nums">
                        {d.breakOut && d.breakIn ? `${d.breakOut}–${d.breakIn}` : '—'}
                      </td>
                      <td className="px-2 py-2.5 font-semibold text-navy tabular-nums">
                        {d.timeOut ? (
                          formatClock12(d.timeOut)
                        ) : d.status === 'incomplete' ? (
                          <span className="font-bold text-orange-600 dark:text-orange-400">Missing</span>
                        ) : (
                          <span className="font-normal text-muted">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-right font-bold text-navy tabular-nums">
                        {d.hoursWorked > 0 ? `${d.hoursWorked.toFixed(1)}h` : <span className="font-normal text-muted">—</span>}
                      </td>
                      <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                        {d.lateMinutes || d.undertimeMinutes ? (
                          <span className="font-semibold text-warning">
                            {d.lateMinutes ? `${d.lateMinutes}m L` : ''}
                            {d.lateMinutes && d.undertimeMinutes ? ' · ' : ''}
                            {d.undertimeMinutes ? `${d.undertimeMinutes}m UT` : ''}
                          </span>
                        ) : (
                          <span className="text-muted">—</span>
                        )}
                      </td>
                      <td className="px-2 py-2.5 text-[11.5px] text-muted">
                        <div className="flex items-center gap-1.5">
                          {d.source && <span className="font-semibold text-ink">{sourceLabel[d.source]}</span>}
                          <GeoDots geo={d.geo} />
                          {dayRemark(d) && <span className="truncate">{d.source ? `· ${dayRemark(d)}` : dayRemark(d)}</span>}
                        </div>
                      </td>
                      {canManage && (
                        <td className="py-2.5 pr-4 text-right">
                          {editable ? (
                            <button
                              type="button"
                              aria-label={`Edit ${d.date}`}
                              onClick={(e) => {
                                e.stopPropagation()
                                setSelectedDate(d.date)
                                setEditingDay(d)
                              }}
                              className="rounded-lg p-1.5 text-muted transition hover:bg-primary-50 hover:text-primary"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                          ) : (
                            <span className="text-muted/40">—</span>
                          )}
                        </td>
                      )}
                    </tr>
                  )
                })}
              {!isLoading && filteredDays.length === 0 && (
                <tr>
                  <td colSpan={canManage ? 10 : 9} className="px-5 py-10 text-center text-sm text-muted">
                    No days match this filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile & Tablet Cards */}
        <div className="divide-y divide-line lg:hidden">
          {isLoading ? (
            <div className="space-y-2.5 p-3">
              {Array.from({ length: 6 }, (_, i) => (
                <Skeleton key={i} className="h-20 rounded-xl" />
              ))}
            </div>
          ) : filteredDays.length === 0 ? (
            <p className="py-10 text-center text-sm text-muted">No days match this filter.</p>
          ) : (
            filteredDays.map((d) => {
              const st = STATUS_STYLE[d.status]
              const editable = isDayEditable(d)
              return (
                <div
                  key={d.date}
                  onClick={() => {
                    setSelectedDate(d.date)
                    if (editable) setEditingDay(d)
                  }}
                  className={cn(
                    'p-3.5 transition',
                    editable && 'cursor-pointer hover:bg-primary-50/35',
                    selectedDay?.date === d.date && 'bg-primary-50/50',
                  )}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-[13px] font-bold text-navy">
                        {format(parseISO(d.date), 'EEE, MMM d, yyyy')}
                        {d.locked && <Lock className="ml-1.5 inline size-3 text-muted" />}
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted">
                        {d.hoursWorked > 0 ? `${d.hoursWorked.toFixed(1)}h worked` : dayRemark(d) || 'No record'}
                      </p>
                    </div>
                    <span className={cn('inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10.5px] font-bold', st.pillClass)}>
                      <span className="size-1.5 rounded-full bg-current" />
                      {statusPillText(d)}
                    </span>
                  </div>

                  {(d.timeIn || d.timeOut) && (
                    <div className="mt-2.5 grid grid-cols-4 gap-1.5 rounded-xl bg-bg p-2 text-center text-[11px] tabular-nums">
                      <div>
                        <p className="text-[9.5px] text-muted">In</p>
                        <p className="font-bold text-navy">{d.timeIn ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-[9.5px] text-muted">Brk Out</p>
                        <p className="font-semibold text-ink">{d.breakOut ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-[9.5px] text-muted">Brk In</p>
                        <p className="font-semibold text-ink">{d.breakIn ?? '—'}</p>
                      </div>
                      <div>
                        <p className="text-[9.5px] text-muted">Out</p>
                        <p className={cn('font-bold', d.status === 'incomplete' ? 'text-orange-600' : 'text-navy')}>
                          {d.timeOut ?? (d.status === 'incomplete' ? 'Missing' : '—')}
                        </p>
                      </div>
                    </div>
                  )}
                </div>
              )
            })
          )}
        </div>
      </Card>

      {editingDay && data && (
        <EditDayDialog
          day={editingDay}
          employeeId={employeeId}
          employeeName={data.employee.fullName}
          regularShift={data.shift.regular}
          onClose={() => setEditingDay(null)}
        />
      )}
    </div>
  )
}

/** Visual horizontal shift-coverage bar representing how much of the shift was worked and when. */
function ShiftCoverageBar({
  day,
  shift,
}: {
  day: EmployeeMonthlyDay
  shift?: EmployeeMonthlyAttendance['shift']
}) {
  if (day.status === 'rest' || day.status === 'holiday' || day.status === 'upcoming') {
    return <span className="text-[11px] text-muted/60">—</span>
  }
  if (day.status === 'absent') {
    return <div className="h-2.5 w-28 rounded-full border border-danger/25 bg-danger-50/70" title="Absent" />
  }
  if (day.status === 'leave') {
    return (
      <div className="h-2.5 w-28 overflow-hidden rounded-full border border-violet/25 bg-violet-50" title="Approved Leave">
        <div className="h-full w-full bg-violet/45" />
      </div>
    )
  }
  if (day.status === 'ob') {
    return (
      <div className="h-2.5 w-28 overflow-hidden rounded-full border border-teal-300/60 bg-teal-50 dark:bg-teal-950/60" title="Official Business">
        <div className="h-full w-full bg-teal-600 dark:bg-teal-400" />
      </div>
    )
  }
  if (day.status === 'incomplete') {
    return (
      <div
        className="h-2.5 w-28 overflow-hidden rounded-full border border-orange-300 bg-orange-50 dark:border-orange-800 dark:bg-orange-950/50"
        title="Missing time-out punch"
      >
        <div
          className="h-full w-[58%] rounded-full"
          style={{
            backgroundImage: 'repeating-linear-gradient(45deg, #ea580c, #ea580c 4px, transparent 4px, transparent 8px)',
          }}
        />
      </div>
    )
  }

  const start = shift?.startMinutes ?? 480
  const span = shift ? (shift.endMinutes - shift.startMinutes + 1440) % 1440 || 540 : 540
  const inMin = clockToMinutes(day.timeIn)
  const outMin = clockToMinutes(day.timeOut)

  let leftPct = 0
  let widthPct = 100
  if (inMin !== null && outMin !== null) {
    const relIn = Math.max(0, Math.min(span, (inMin - start + 1440) % 1440 > 720 ? 0 : inMin - start))
    const relOut = Math.max(relIn + 30, Math.min(span, outMin >= inMin ? outMin - start : span))
    leftPct = Math.max(0, Math.min(92, (relIn / span) * 100))
    widthPct = Math.max(10, Math.min(100 - leftPct, ((relOut - relIn) / span) * 100))
  }

  const barColor =
    day.status === 'partial'
      ? 'bg-sky-600 dark:bg-sky-400'
      : day.status === 'late'
        ? 'bg-warning'
        : 'bg-success'

  return (
    <div
      className="relative h-2.5 w-28 overflow-hidden rounded-full border border-line bg-bg"
      title={`${day.timeIn ?? '?'} – ${day.timeOut ?? '?'} (${day.hoursWorked.toFixed(1)}h)`}
    >
      <div
        className={cn('absolute inset-y-0 rounded-full', barColor)}
        style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
      />
    </div>
  )
}

function GeoDots({ geo }: { geo?: EmployeeMonthlyDay['geo'] }) {
  if (!geo) return null
  const entries = Object.entries(geo).filter(([, g]) => !!g)
  if (!entries.length) return null
  return (
    <>
      {entries.map(([k, g]) => {
        if (!g) return null
        const where = g.site ? `${g.distance} m from ${g.site}${g.outside ? ' (outside)' : ''}` : `±${g.accuracy} m`
        return (
          <a
            key={k}
            href={`https://www.google.com/maps?q=${g.lat},${g.lng}`}
            target="_blank"
            rel="noreferrer noopener"
            onClick={(e) => e.stopPropagation()}
            title={`${k}: ${where}`}
            className={cn('inline-flex', g.outside ? 'text-danger' : 'text-success')}
          >
            <MapPin className="size-3" />
          </a>
        )
      })}
    </>
  )
}

function EditDayDialog({
  day,
  employeeId,
  employeeName,
  regularShift,
  onClose,
}: {
  day: EmployeeMonthlyDay
  employeeId: string
  employeeName: string
  regularShift: Punches
  onClose: () => void
}) {
  const save = useSaveTimeRecords()
  const [punches, setPunches] = useState<Punches>({
    timeIn: day.timeIn,
    breakOut: day.breakOut,
    breakIn: day.breakIn,
    timeOut: day.timeOut,
  })
  const err = punchError(punches)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (err) return
    await save.mutateAsync({
      source: 'manual',
      rows: [{ employeeId, date: day.date, ...punches }],
    })
    onClose()
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={`Edit DTR · ${format(parseISO(day.date), 'EEEE, MMM d, yyyy')}`}
      description={`${employeeName}${day.periodLabel ? ` · ${day.periodLabel}` : ''}`}
    >
      {day.periodStatus === 'computed' && (
        <p className="mb-3 flex gap-2 rounded-xl bg-warning-50 px-3.5 py-2.5 text-xs text-warning">
          <AlertTriangle className="mt-0.5 size-4 shrink-0" />
          This cut-off’s payroll is already computed. Saving sends it back to Draft — recompute afterwards.
        </p>
      )}

      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          {punchKeys.map((k) => (
            <label key={k} className="block">
              <span className="mb-1 block text-[11px] font-bold tracking-wider text-muted uppercase">{punchLabels[k]}</span>
              <input
                type="time"
                value={punches[k] ?? ''}
                onChange={(e) => setPunches((p) => ({ ...p, [k]: e.target.value || null }))}
                className="w-full rounded-xl border border-line bg-surface px-3 py-2 text-sm font-semibold text-navy tabular-nums focus:border-primary focus:ring-3 focus:ring-primary-100 focus:outline-none"
              />
            </label>
          ))}
        </div>

        {/* Quick-fill duty presets */}
        <div>
          <p className="mb-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">Quick presets</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            <Button
              type="button"
              variant="soft"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() => setPunches({ ...regularShift })}
            >
              <Wand2 className="size-3" /> Full shift
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() =>
                setPunches({
                  timeIn: regularShift.timeIn,
                  breakOut: null,
                  breakIn: null,
                  timeOut: regularShift.breakOut,
                })
              }
            >
              Partial AM
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-[11px]"
              onClick={() =>
                setPunches({
                  timeIn: regularShift.breakIn,
                  breakOut: null,
                  breakIn: null,
                  timeOut: regularShift.timeOut,
                })
              }
            >
              Partial PM
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 text-[11px] text-danger hover:border-danger/40 hover:bg-danger-50 hover:text-danger"
              onClick={() => setPunches({ ...emptyPunches })}
            >
              <Eraser className="size-3" /> Clear
            </Button>
          </div>
        </div>

        {(err || save.isError) && <p className="text-xs font-medium text-danger">{err ?? save.error?.message}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={save.isPending}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={save.isPending || !!err}>
            {save.isPending ? 'Saving…' : 'Save day DTR'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
