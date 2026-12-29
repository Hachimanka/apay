import { useMemo, useRef, useState, type ReactNode } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, CalendarPlus, Download, FileSpreadsheet, Pencil, Printer, Trash2, Upload, UserX } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Select } from '@/components/ui/Field'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { useTrainee, useTraineeAttendance, useTraineeMutations } from '@/services/queries'
import type { Trainee, TraineeDay } from '@/services/types'
import { useAuth } from '@/store/auth'
import { useDetailCrumb } from '@/store/breadcrumb'
import { can } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { downloadCsv, parseCsv } from '@/lib/csv'
import { formatDate } from '@/lib/format'
import { formatMinutes, manilaToday } from '@/lib/timeRecords'
import { DayDialog, TraineeDialog } from '@/features/trainees/TraineeDialogs'
import { dayStatusMeta, errorText, formatHours, kindLabels, readTraineeDays, traineeStatusMeta, traineeTemplateColumns } from '@/features/trainees/shared'

const th = 'px-3 py-2 text-left text-[10px] font-bold tracking-wider text-muted uppercase whitespace-nowrap'
const td = 'px-3 py-2 align-middle text-[13px]'
const clock = (t: string | null) => t ?? '—'

/** One trainee: profile, attendance summary and the day-by-day attendance HR keeps. */
export function TraineeDetailPage() {
  const { id = '' } = useParams()
  const trainee = useTrainee(id)
  useDetailCrumb(trainee.data?.fullName)

  if (trainee.isLoading)
    return (
      <div className="space-y-3.5">
        <Skeleton className="h-16 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
        <Skeleton className="h-72 w-full rounded-2xl" />
      </div>
    )
  if (!trainee.data)
    return (
      <div className="card">
        <EmptyState icon={UserX} title="Trainee not found" description={errorText(trainee.error) || 'They may have been removed.'} />
        <div className="pb-6 text-center">
          <Link to="/app/trainees" className="text-sm font-semibold text-primary">
            Back to Trainees
          </Link>
        </div>
      </div>
    )
  return <TraineeDetail t={trainee.data} />
}

function TraineeDetail({ t }: { t: Trainee }) {
  const navigate = useNavigate()
  const role = useAuth((s) => s.session?.user.role)
  const canEdit = can(role, 'trainees.manage')
  const { remove } = useTraineeMutations()
  const [editing, setEditing] = useState(false)
  const ojt = t.kind === 'ojt'
  const backTo = `/app/trainees${ojt ? '?tab=ojt' : ''}`

  function del() {
    if (!confirm(`Remove ${t.fullName} and all their attendance? This can’t be undone.`)) return
    remove.mutate(t.id, { onSuccess: () => navigate(backTo, { replace: true }) })
  }

  const details: [string, ReactNode][] = [
    ['Department', t.department],
    ['Supervisor', t.supervisor],
    ['Period', `${formatDate(t.startDate)} – ${t.endDate ? formatDate(t.endDate) : 'open'}`],
    ...((ojt
      ? [
          ['School', t.school],
          ['Course & year', t.course],
          ['Coordinator', [t.coordinator, t.coordinatorContact].filter(Boolean).join(' · ')],
        ]
      : [
          ['Trade', t.trade],
          ['TESDA agreement no.', t.agreementNo],
        ]) as [string, ReactNode][]),
    ['Email', t.email],
    ['Phone', t.phone],
  ]

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <Link to={backTo} className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-muted uppercase hover:text-primary print:hidden">
            <ArrowLeft className="size-3" /> Trainees · {kindLabels[t.kind]}
          </Link>
          <h1 className="mt-0.5 flex flex-wrap items-center gap-2 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">
            {t.fullName}
            <Badge tone={traineeStatusMeta[t.status].tone} size="sm">
              {traineeStatusMeta[t.status].label}
            </Badge>
          </h1>
          <p className="mt-0.5 text-xs text-muted">{kindLabels[t.kind]} · attendance only, not part of payroll</p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 items-center gap-2 print:hidden">
            <Button variant="ghost" size="sm" className="h-9 px-3 text-xs text-danger hover:bg-danger-50 hover:text-danger" disabled={remove.isPending} onClick={del}>
              <Trash2 className="size-3.5" /> Remove
            </Button>
            <Button variant="outline" size="sm" className="h-9 px-3.5 text-xs sm:text-[13px]" onClick={() => setEditing(true)}>
              <Pencil className="size-3.5" /> Edit profile
            </Button>
          </div>
        )}
      </div>
      {remove.error && <p className="rounded-xl bg-danger-50 px-3 py-2 text-sm font-medium text-danger">{errorText(remove.error)}</p>}

      <div className="grid gap-3.5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="card p-4">
          <p className="mb-3 text-[10.5px] font-bold tracking-wider text-muted uppercase">Profile</p>
          <dl className="grid gap-x-4 gap-y-2.5 sm:grid-cols-2">
            {details.map(([k, v]) => (
              <div key={k} className="min-w-0">
                <dt className="text-[11px] text-muted">{k}</dt>
                <dd className="truncate text-[13px] font-medium text-navy">{v || '—'}</dd>
              </div>
            ))}
          </dl>
          {t.remarks && <p className="mt-3 rounded-xl bg-bg px-3 py-2 text-xs text-ink">{t.remarks}</p>}
        </div>

        <div className="card p-4">
          <p className="mb-3 text-[10.5px] font-bold tracking-wider text-muted uppercase">Attendance summary</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Figure label="Present" value={t.daysPresent} color="text-success" />
            <Figure label="Absent" value={t.absences} color={t.absences ? 'text-danger' : 'text-navy'} />
            <Figure label="Excused" value={t.excused} color="text-warning" />
            <Figure label="Hours" value={formatHours(t.hours)} color="text-primary" />
          </div>
          {t.requiredHours ? (
            <div className="mt-4">
              <div className="mb-1.5 flex items-baseline justify-between text-xs">
                <span className="font-semibold text-navy">
                  {formatHours(t.hours)} of {t.requiredHours} required hours
                </span>
                <span className="font-bold text-primary tabular-nums">{t.progress ?? 0}%</span>
              </div>
              <div className="h-2 overflow-hidden rounded-full bg-line">
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${t.progress ?? 0}%` }} />
              </div>
              <p className="mt-1.5 text-[11px] text-muted">{remainingText(t)}</p>
            </div>
          ) : null}
        </div>
      </div>

      <AttendanceSection t={t} canEdit={canEdit} />

      {editing && <TraineeDialog trainee={t} kind={t.kind} onClose={() => setEditing(false)} />}
    </div>
  )
}

function remainingText(t: Trainee) {
  const left = Math.max(0, (t.requiredHours ?? 0) - t.hours)
  if (!left) return 'Required hours completed.'
  const perDay = t.daysPresent ? t.hours / t.daysPresent : 8
  const days = Math.ceil(left / (perDay || 8))
  return `${formatHours(Math.round(left * 100) / 100)} hours to go — about ${days} more working day${days === 1 ? '' : 's'} at ${formatHours(Math.round(perDay * 10) / 10)}h/day.`
}

function Figure({ label, value, color }: { label: string; value: ReactNode; color: string }) {
  return (
    <div className="rounded-xl bg-bg/70 px-3 py-2">
      <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">{label}</p>
      <p className={cn('text-lg font-bold tabular-nums', color)}>{value}</p>
    </div>
  )
}

/* -------------------------------- Attendance -------------------------------- */

type Outcome = { file: string; saved: number; errors: string[] }

function AttendanceSection({ t, canEdit }: { t: Trainee; canEdit: boolean }) {
  const days = useTraineeAttendance(t.id)
  const { saveDays } = useTraineeMutations()
  const [month, setMonth] = useState('all')
  const [modal, setModal] = useState<TraineeDay | 'new' | null>(null)
  const [outcome, setOutcome] = useState<Outcome | null>(null)
  const [importing, setImporting] = useState(false)
  const fileInput = useRef<HTMLInputElement>(null)

  const months = useMemo(() => [...new Set((days.data ?? []).map((d) => d.date.slice(0, 7)))].sort().reverse(), [days.data])
  const rows = useMemo(() => (days.data ?? []).filter((d) => month === 'all' || d.date.startsWith(month)).slice().reverse(), [days.data, month])
  const shownMinutes = rows.reduce((n, d) => n + d.minutes, 0)

  async function importFile(file: File) {
    const name = file.name
    setOutcome(null)
    if (!/\.(csv|xlsx)$/i.test(name)) return setOutcome({ file: name, saved: 0, errors: ['Use a .csv or .xlsx file.'] })
    setImporting(true)
    try {
      const sheet = /\.xlsx$/i.test(name) ? await (await import('read-excel-file/browser')).readSheet(file) : parseCsv(await file.text())
      const read = readTraineeDays(sheet as Parameters<typeof readTraineeDays>[0], manilaToday())
      let saved = 0
      if (read.rows.length) saved = (await saveDays.mutateAsync({ id: t.id, rows: read.rows })).saved
      setOutcome({ file: name, saved, errors: read.errors })
    } catch (e) {
      setOutcome({ file: name, saved: 0, errors: [errorText(e) || 'Couldn’t read that file'] })
    } finally {
      setImporting(false)
    }
  }

  const template = () =>
    downloadCsv(`trainee-attendance-template.csv`, [
      Object.fromEntries(traineeTemplateColumns.map((c, i) => [c, [manilaToday(), 'Present', '08:00', '12:00', '13:00', '17:00', ''][i]])),
    ])

  const exportCsv = () =>
    downloadCsv(
      `attendance-${t.lastName}-${t.firstName}${month === 'all' ? '' : `-${month}`}.csv`.toLowerCase().replace(/\s+/g, '-'),
      rows
        .slice()
        .reverse()
        .map((d) => ({
          Date: d.date,
          Status: dayStatusMeta[d.status].label,
          'Time In': d.timeIn ?? '',
          'Break Out': d.breakOut ?? '',
          'Break In': d.breakIn ?? '',
          'Time Out': d.timeOut ?? '',
          Hours: (d.minutes / 60).toFixed(2),
          Remarks: d.remarks,
        })),
    )

  return (
    <div className="card overflow-hidden">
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
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5 sm:p-3">
        <p className="mr-1 text-sm font-bold text-navy">Attendance</p>
        <Select value={month} onChange={(e) => setMonth(e.target.value)} className="h-8 w-auto py-0 pr-8 pl-2.5 text-xs print:hidden">
          <option value="all">All months</option>
          {months.map((m) => (
            <option key={m} value={m}>
              {formatDate(`${m}-01`, 'MMMM yyyy')}
            </option>
          ))}
        </Select>
        <span className="hidden print:inline text-xs text-muted">{month === 'all' ? 'All months' : formatDate(`${month}-01`, 'MMMM yyyy')}</span>
        <div className="ml-auto flex flex-wrap items-center gap-1.5 print:hidden">
          <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={() => window.print()} disabled={!rows.length}>
            <Printer className="size-3.5" /> Print
          </Button>
          <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={exportCsv} disabled={!rows.length}>
            <Download className="size-3.5" /> Export
          </Button>
          {canEdit && (
            <>
              <Button variant="ghost" size="sm" className="h-8 px-2.5 text-xs" onClick={template}>
                <FileSpreadsheet className="size-3.5" /> Template
              </Button>
              <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" disabled={importing} onClick={() => fileInput.current?.click()}>
                <Upload className="size-3.5" /> {importing ? 'Uploading…' : 'Upload'}
              </Button>
              <Button size="sm" className="h-8 px-3 text-xs" onClick={() => setModal('new')}>
                <CalendarPlus className="size-3.5" /> Add day
              </Button>
            </>
          )}
        </div>
      </div>

      {outcome && (
        <div className={cn('border-b border-line px-3.5 py-2.5 text-xs print:hidden', outcome.errors.length ? 'bg-warning-50' : 'bg-success-50')}>
          <p className="font-semibold text-navy">
            {outcome.file}: {outcome.saved} day{outcome.saved === 1 ? '' : 's'} saved
            {outcome.errors.length ? `, ${outcome.errors.length} row${outcome.errors.length === 1 ? '' : 's'} skipped` : ''}
            <button type="button" className="ml-2 font-semibold text-muted hover:text-navy" onClick={() => setOutcome(null)}>
              Dismiss
            </button>
          </p>
          {outcome.errors.slice(0, 6).map((e) => (
            <p key={e} className="text-danger">
              {e}
            </p>
          ))}
        </div>
      )}

      <div className="overflow-x-auto">
        {days.isLoading ? (
          <div className="space-y-2 p-4">
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
            <Skeleton className="h-9" />
          </div>
        ) : rows.length === 0 ? (
          <EmptyState
            icon={CalendarPlus}
            title="No attendance yet"
            description={canEdit ? 'Add days one by one, or upload a CSV/Excel file (download the template first).' : 'HR hasn’t entered any days yet.'}
          />
        ) : (
          <table className="w-full">
            <thead className="bg-bg">
              <tr>
                <th className={th}>Date</th>
                <th className={th}>Status</th>
                <th className={th}>Time in</th>
                <th className={th}>Break out</th>
                <th className={th}>Break in</th>
                <th className={th}>Time out</th>
                <th className={th}>Hours</th>
                <th className={th}>Remarks</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {rows.map((d) => (
                <tr
                  key={d.id}
                  className={cn('hover:bg-bg/60', canEdit && 'cursor-pointer')}
                  onClick={canEdit ? () => setModal(d) : undefined}
                  title={canEdit ? 'Edit this day' : undefined}
                >
                  <td className={cn(td, 'whitespace-nowrap font-semibold text-navy')}>{formatDate(d.date, 'EEE, MMM d, yyyy')}</td>
                  <td className={td}>
                    <Badge tone={dayStatusMeta[d.status].tone} size="sm">
                      {dayStatusMeta[d.status].label}
                    </Badge>
                  </td>
                  <td className={cn(td, 'tabular-nums')}>{clock(d.timeIn)}</td>
                  <td className={cn(td, 'tabular-nums text-muted')}>{clock(d.breakOut)}</td>
                  <td className={cn(td, 'tabular-nums text-muted')}>{clock(d.breakIn)}</td>
                  <td className={cn(td, 'tabular-nums')}>{clock(d.timeOut)}</td>
                  <td className={cn(td, 'whitespace-nowrap font-semibold text-navy tabular-nums')}>{formatMinutes(d.minutes)}</td>
                  <td className={cn(td, 'max-w-56 truncate text-xs text-muted')}>{d.remarks || '—'}</td>
                </tr>
              ))}
            </tbody>
            <tfoot className="bg-bg">
              <tr>
                <td className={cn(td, 'text-xs font-bold text-muted uppercase')} colSpan={6}>
                  {rows.length} day{rows.length === 1 ? '' : 's'} shown
                </td>
                <td className={cn(td, 'font-bold text-navy tabular-nums')} colSpan={2}>
                  {formatMinutes(shownMinutes)}
                </td>
              </tr>
            </tfoot>
          </table>
        )}
      </div>

      {modal && <DayDialog trainee={t} day={modal} onClose={() => setModal(null)} />}
    </div>
  )
}
