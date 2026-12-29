import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { BookOpenCheck, CalendarX2, CheckCircle2, Clock, GraduationCap, Plus, Search, Users, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Input, Select } from '@/components/ui/Field'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { useTrainees } from '@/services/queries'
import type { Trainee, TraineeKind, TraineeStatus } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { TraineeDialog } from '@/features/trainees/TraineeDialogs'
import { formatHours, traineeStatusMeta } from '@/features/trainees/shared'

const tabs = [
  { id: 'apprentice', label: 'Apprentices', icon: GraduationCap },
  { id: 'ojt', label: 'Internship / OJT', icon: BookOpenCheck },
] as const satisfies readonly { id: TraineeKind; label: string; icon: LucideIcon }[]

const th = 'px-3 py-2 text-left text-[10px] font-bold tracking-wider text-muted uppercase whitespace-nowrap'
const td = 'px-3 py-2 align-middle text-[13px]'

/** Trainees: apprentices and interns / OJT students. Profile and HR-entered attendance only — no payroll. */
export function TraineesPage() {
  const [params, setParams] = useSearchParams()
  const kind: TraineeKind = params.get('tab') === 'ojt' ? 'ojt' : 'apprentice'
  const role = useAuth((s) => s.session?.user.role)
  const canEdit = can(role, 'trainees.manage')
  const [adding, setAdding] = useState(false)
  const [status, setStatus] = useState<TraineeStatus | 'all'>('ongoing')
  const [q, setQ] = useState('')

  const all = useTrainees()
  const ofKind = useMemo(() => (all.data ?? []).filter((t) => t.kind === kind), [all.data, kind])
  const counts = useMemo(() => Object.fromEntries(tabs.map((t) => [t.id, (all.data ?? []).filter((x) => x.kind === t.id && x.status === 'ongoing').length])), [all.data])
  const rows = useMemo(() => {
    const needle = q.trim().toLowerCase()
    return ofKind.filter(
      (t) =>
        (status === 'all' || t.status === status) &&
        (!needle || [t.fullName, t.department, t.supervisor, t.school, t.course, t.trade].some((v) => v.toLowerCase().includes(needle))),
    )
  }, [ofKind, status, q])

  const stats = useMemo(() => {
    const ongoing = ofKind.filter((t) => t.status === 'ongoing')
    return {
      ongoing: ongoing.length,
      completed: ofKind.filter((t) => t.status === 'completed').length,
      hours: ongoing.reduce((n, t) => n + t.hours, 0),
      absences: ongoing.reduce((n, t) => n + t.absences, 0),
    }
  }, [ofKind])

  return (
    <div className="space-y-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">People & Time</p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Trainees</h1>
          <p className="mt-0.5 text-xs text-muted">Apprentices and interns / OJT students — their profile and attendance. Not part of payroll.</p>
        </div>
        {canEdit && (
          <Button size="sm" className="h-9 shrink-0 px-3.5 text-xs sm:text-[13px]" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" /> Add {kind === 'ojt' ? 'intern / OJT' : 'apprentice'}
          </Button>
        )}
      </div>

      <div role="tablist" aria-label="Trainees" className="card flex gap-1 overflow-x-auto p-1.5 [scrollbar-width:none]">
        {tabs.map((t) => {
          const on = t.id === kind
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => setParams(t.id === 'apprentice' ? {} : { tab: t.id }, { replace: true })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition',
                on ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-primary-50 hover:text-primary',
              )}
            >
              <t.icon className="size-3.5" />
              {t.label}
              {!!counts[t.id] && (
                <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums', on ? 'bg-white/20' : 'bg-line text-muted')}>
                  {counts[t.id]}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <Stat icon={Users} color="text-primary" label="Ongoing" value={all.isLoading ? '—' : stats.ongoing} />
        <Stat icon={CheckCircle2} color="text-success" label="Completed" value={all.isLoading ? '—' : stats.completed} />
        <Stat icon={Clock} color="text-violet" label="Hours rendered" value={all.isLoading ? '—' : formatHours(Math.round(stats.hours * 100) / 100)} />
        <Stat icon={CalendarX2} color={stats.absences ? 'text-danger' : 'text-success'} label="Absences" value={all.isLoading ? '—' : stats.absences} />
      </div>

      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5 sm:p-3">
          <div className="relative min-w-48 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, department, school…" className="h-8 py-0 pl-8 text-xs" />
          </div>
          <Select value={status} onChange={(e) => setStatus(e.target.value as TraineeStatus | 'all')} className="h-8 w-auto py-0 pr-8 pl-2.5 text-xs">
            <option value="all">All statuses</option>
            {Object.entries(traineeStatusMeta).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </Select>
        </div>
        <div className="overflow-x-auto">
          {all.isLoading ? (
            <div className="space-y-2 p-4">
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
              <Skeleton className="h-10" />
            </div>
          ) : all.error ? (
            <p className="p-4 text-sm font-medium text-danger">{all.error.message}</p>
          ) : rows.length === 0 ? (
            <EmptyState
              icon={kind === 'ojt' ? BookOpenCheck : GraduationCap}
              title={ofKind.length ? 'No trainees match' : kind === 'ojt' ? 'No interns / OJT yet' : 'No apprentices yet'}
              description={ofKind.length ? 'Try another status or search.' : 'Add a trainee to start recording their attendance.'}
            />
          ) : (
            <TraineeTable rows={rows} kind={kind} />
          )}
        </div>
      </div>

      {adding && <TraineeDialog trainee="new" kind={kind} onClose={() => setAdding(false)} />}
    </div>
  )
}

function TraineeTable({ rows, kind }: { rows: Trainee[]; kind: TraineeKind }) {
  return (
    <table className="w-full">
      <thead className="bg-bg">
        <tr>
          <th className={th}>Trainee</th>
          <th className={th}>{kind === 'ojt' ? 'School / course' : 'Trade'}</th>
          <th className={th}>Department</th>
          <th className={th}>Period</th>
          <th className={th}>Attendance</th>
          <th className={th}>Hours</th>
          <th className={th}>Status</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-line">
        {rows.map((t) => (
          <tr key={t.id} className="hover:bg-bg/60">
            <td className={td}>
              <Link to={`/app/trainees/${t.id}`} className="font-semibold text-navy hover:text-primary">
                {t.lastName}, {t.firstName}
              </Link>
              <span className="block text-xs text-muted">{t.supervisor ? `Supervisor: ${t.supervisor}` : '—'}</span>
            </td>
            <td className={cn(td, 'max-w-64')}>
              <span className="block truncate text-navy">{(kind === 'ojt' ? t.school : t.trade) || '—'}</span>
              {kind === 'ojt' && t.course && <span className="block truncate text-xs text-muted">{t.course}</span>}
              {kind === 'apprentice' && t.agreementNo && <span className="block truncate text-xs text-muted">{t.agreementNo}</span>}
            </td>
            <td className={cn(td, 'text-muted')}>{t.department || '—'}</td>
            <td className={cn(td, 'text-xs whitespace-nowrap text-muted')}>
              {formatDate(t.startDate, 'MMM d')} – {t.endDate ? formatDate(t.endDate, 'MMM d, yyyy') : 'open'}
            </td>
            <td className={cn(td, 'text-xs whitespace-nowrap')}>
              <span className="font-semibold text-success">{t.daysPresent}</span> <span className="text-muted">present</span>
              {t.absences > 0 && (
                <>
                  {' · '}
                  <span className="font-semibold text-danger">{t.absences}</span> <span className="text-muted">absent</span>
                </>
              )}
            </td>
            <td className={cn(td, 'min-w-40')}>
              {t.requiredHours ? (
                <div className="flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${t.progress ?? 0}%` }} />
                  </div>
                  <span className="text-xs whitespace-nowrap text-muted tabular-nums">
                    {formatHours(t.hours)}/{t.requiredHours}h
                  </span>
                </div>
              ) : (
                <span className="text-xs text-muted tabular-nums">{formatHours(t.hours)}h</span>
              )}
            </td>
            <td className={td}>
              <Badge tone={traineeStatusMeta[t.status].tone} size="sm">
                {traineeStatusMeta[t.status].label}
              </Badge>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function Stat({ icon: Icon, color, label, value }: { icon: LucideIcon; color: string; label: string; value: ReactNode }) {
  return (
    <div className="px-4 py-3">
      <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
        <Icon className={cn('size-3.5', color)} />
        {label}
      </p>
      <p className={cn('mt-0.5 text-xl font-bold tabular-nums', color)}>{value}</p>
    </div>
  )
}
