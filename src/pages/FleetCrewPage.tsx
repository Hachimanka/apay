import { useMemo, useState, type ReactNode } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Anchor, CalendarClock, GraduationCap, History, Pencil, Plus, Ship, Trash2, UserMinus, UserPlus, Users, type LucideIcon } from 'lucide-react'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Button } from '@/components/ui/Button'
import { Badge } from '@/components/ui/Badge'
import { Select } from '@/components/ui/Field'
import { IconTile } from '@/components/ui/IconTile'
import { useCadets, useCrew, useRotations, useShippingMutations, useVessels } from '@/services/queries'
import type { Cadet, CadetStage, CrewRotation, CrewRotationStatus, CrewStint, Vessel } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { formatDate } from '@/lib/format'
import { CadetDialog, CompleteRotationDialog, DeleteVesselDialog, DisembarkDialog, RotationDialog, StintDialog, VesselDialog } from '@/features/crew/CrewDialogs'
import {
  cadetStageMeta,
  courseLabels,
  daysFromToday,
  disembarkReasonLabels,
  errorText,
  nextCadetStages,
  rotationStatusMeta,
  vesselStatusMeta,
  vesselTypeLabels,
  whenLabel,
} from '@/features/crew/shared'

const tabs = [
  { id: 'plan', label: 'Crew plan', icon: CalendarClock },
  { id: 'aboard', label: 'Crew aboard', icon: Users },
  { id: 'vessels', label: 'Vessels', icon: Ship },
  { id: 'history', label: 'Movement history', icon: History },
  { id: 'cadets', label: 'Cadets', icon: GraduationCap },
] as const
type TabId = (typeof tabs)[number]['id']

type Modal =
  | { kind: 'vessel'; vessel: Vessel | 'new' }
  | { kind: 'deleteVessel'; vessel: Vessel }
  | { kind: 'stint'; stint?: CrewStint; vesselId?: string }
  | { kind: 'disembark'; stint: CrewStint }
  | { kind: 'rotation'; rotation?: CrewRotation; relieve?: CrewStint }
  | { kind: 'complete'; rotation: CrewRotation }
  | { kind: 'cadet'; cadet: Cadet | 'new' }

/** Fleet & Crew: who is aboard which vessel, the crew change plan, movement history and cadets. Crew are employees; this is their sea side. */
export function FleetCrewPage() {
  const [params, setParams] = useSearchParams()
  const tab: TabId = tabs.find((t) => t.id === params.get('tab'))?.id ?? 'plan'
  const role = useAuth((s) => s.session?.user.role)
  const canEdit = can(role, 'employees.manage')
  const [modal, setModal] = useState<Modal | null>(null)
  const close = () => setModal(null)

  const vessels = useVessels()
  const aboard = useCrew({ aboard: true })
  const planned = useRotations('planned')

  const stats = useMemo(() => {
    const active = (vessels.data ?? []).filter((v) => v.status === 'active')
    const open = active.reduce((n, v) => n + Math.max(0, (v.complement ?? 0) - v.aboard), 0)
    const soon = (planned.data ?? []).filter((r) => daysFromToday(r.plannedDate) <= 30)
    return {
      vessels: active.length,
      aboard: aboard.data?.length ?? 0,
      open,
      soon: soon.length,
      overdue: soon.filter((r) => r.overdue).length,
      unfilled: (planned.data ?? []).filter((r) => !r.joiningEmployeeId).length,
    }
  }, [vessels.data, aboard.data, planned.data])

  return (
    <div className="space-y-3.5">
      {/* Compact header (same as Recruitment) */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">People & Time</p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Fleet & Crew</h1>
          <p className="mt-0.5 text-xs text-muted">Plan crew changes, see who is aboard each vessel and keep every seafarer’s sea service.</p>
        </div>
        {canEdit && (
          <div className="flex shrink-0 items-center gap-2">
            <Button variant="outline" size="sm" className="h-9 px-3.5 text-xs sm:text-[13px]" onClick={() => setModal({ kind: 'stint' })}>
              <UserPlus className="size-3.5" /> Embark crew
            </Button>
            <Button size="sm" className="h-9 px-3.5 text-xs sm:text-[13px]" onClick={() => setModal({ kind: 'rotation' })}>
              <CalendarClock className="size-3.5" /> Plan crew change
            </Button>
          </div>
        )}
      </div>

      {/* Hairline KPI strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        <Stat icon={Ship} color="text-primary" label="Active vessels" value={stats.vessels} />
        <Stat icon={Anchor} color="text-success" label="Crew aboard" value={stats.aboard} />
        <Stat icon={UserPlus} color={stats.open ? 'text-warning' : 'text-success'} label="Open positions" value={stats.open} />
        <Stat
          icon={CalendarClock}
          color={stats.overdue ? 'text-danger' : 'text-violet'}
          label="Changes · 30 days"
          value={stats.soon}
          hint={[stats.overdue && `${stats.overdue} overdue`, stats.unfilled && `${stats.unfilled} unfilled`].filter(Boolean).join(' · ') || undefined}
        />
      </div>

      <div role="tablist" aria-label="Fleet & Crew" className="card flex gap-1 overflow-x-auto p-1.5 [scrollbar-width:none]">
        {tabs.map((t) => {
          const on = t.id === tab
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => setParams(t.id === 'plan' ? {} : { tab: t.id }, { replace: true })}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition',
                on ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-primary-50 hover:text-primary',
              )}
            >
              <t.icon className="size-3.5" />
              {t.label}
            </button>
          )
        })}
      </div>

      {tab === 'plan' && <PlanTab canEdit={canEdit} setModal={setModal} />}
      {tab === 'aboard' && <AboardTab canEdit={canEdit} setModal={setModal} />}
      {tab === 'vessels' && <VesselsTab canEdit={canEdit} setModal={setModal} />}
      {tab === 'history' && <HistoryTab canEdit={canEdit} setModal={setModal} />}
      {tab === 'cadets' && <CadetsTab canEdit={canEdit} setModal={setModal} />}

      {modal?.kind === 'vessel' && <VesselDialog vessel={modal.vessel} onClose={close} onDelete={(v) => setModal({ kind: 'deleteVessel', vessel: v })} />}
      {modal?.kind === 'deleteVessel' && <DeleteVesselDialog vessel={modal.vessel} onClose={close} />}
      {modal?.kind === 'stint' && <StintDialog stint={modal.stint} vesselId={modal.vesselId} onClose={close} />}
      {modal?.kind === 'disembark' && <DisembarkDialog stint={modal.stint} onClose={close} />}
      {modal?.kind === 'rotation' && <RotationDialog rotation={modal.rotation} relieve={modal.relieve} onClose={close} />}
      {modal?.kind === 'complete' && <CompleteRotationDialog rotation={modal.rotation} onClose={close} />}
      {modal?.kind === 'cadet' && <CadetDialog cadet={modal.cadet} onClose={close} />}
    </div>
  )
}

type TabProps = { canEdit: boolean; setModal: (m: Modal) => void }

function Stat({ icon: Icon, color, label, value, hint }: { icon: LucideIcon; color: string; label: string; value: ReactNode; hint?: string }) {
  return (
    <div className="px-4 py-3">
      <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
        <Icon className={cn('size-3.5', color)} />
        {label}
      </p>
      <p className="mt-0.5 flex items-baseline gap-2">
        <span className={cn('text-xl font-bold tabular-nums', color)}>{value}</span>
        {hint && <span className="truncate text-[11px] font-semibold text-danger">{hint}</span>}
      </p>
    </div>
  )
}

/** Card wrapper with a toolbar and a scrollable table */
function TableCard({ toolbar, children }: { toolbar?: ReactNode; children: ReactNode }) {
  return (
    <div className="card overflow-hidden">
      {toolbar && <div className="flex flex-wrap items-center gap-2 border-b border-line p-2.5 sm:p-3">{toolbar}</div>}
      <div className="overflow-x-auto">{children}</div>
    </div>
  )
}

const th = 'px-3 py-2 text-left text-[10px] font-bold tracking-wider text-muted uppercase whitespace-nowrap'
const td = 'px-3 py-2 align-middle text-[13px]'

function VesselFilter({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const vessels = useVessels()
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)} className="h-8 w-auto py-0 pr-8 pl-2.5 text-xs">
      <option value="">All vessels</option>
      {(vessels.data ?? []).map((v) => (
        <option key={v.id} value={v.id}>
          {v.name}
        </option>
      ))}
    </Select>
  )
}

function PersonLink({ id, name, sub }: { id: string; name?: string; sub?: string }) {
  return (
    <Link to={`/app/employees/${id}?tab=sea`} className="group block">
      <span className="font-semibold text-navy group-hover:text-primary">{name ?? '—'}</span>
      {sub && <span className="block text-xs text-muted">{sub}</span>}
    </Link>
  )
}

function Loading() {
  return (
    <div className="space-y-2 p-4">
      <Skeleton className="h-10" />
      <Skeleton className="h-10" />
      <Skeleton className="h-10" />
    </div>
  )
}

/* -------------------------------- Crew plan -------------------------------- */

function PlanTab({ canEdit, setModal }: TabProps) {
  const [status, setStatus] = useState<CrewRotationStatus | 'all'>('planned')
  const [vessel, setVessel] = useState('')
  const list = useRotations(status)
  const { cancelRotation, deleteRotation } = useShippingMutations()
  const rows = (list.data ?? []).filter((r) => !vessel || r.vesselId === vessel)
  const err = cancelRotation.error ?? deleteRotation.error

  return (
    <TableCard
      toolbar={
        <>
          <Select value={status} onChange={(e) => setStatus(e.target.value as CrewRotationStatus | 'all')} className="h-8 w-auto py-0 pr-8 pl-2.5 text-xs">
            <option value="planned">Planned</option>
            <option value="completed">Completed</option>
            <option value="cancelled">Cancelled</option>
            <option value="all">All</option>
          </Select>
          <VesselFilter value={vessel} onChange={setVessel} />
          {err && <span className="text-sm font-medium text-danger">{errorText(err)}</span>}
        </>
      }
    >
      {list.isLoading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState icon={CalendarClock} title="No crew changes" description="Plan a crew change to line up reliefs before contracts end. Open slots show here until someone is assigned." />
      ) : (
        <table className="w-full">
          <thead className="bg-bg">
            <tr>
              <th className={th}>Date</th>
              <th className={th}>Vessel · rank</th>
              <th className={th}>Relieving</th>
              <th className={th}>Joining</th>
              <th className={th}>Port</th>
              <th className={th}>Status</th>
              {canEdit && <th className={th} />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.id} className="hover:bg-bg/60">
                <td className={td}>
                  <span className="font-semibold text-navy">{formatDate(r.plannedDate)}</span>
                  {r.status === 'planned' && <span className={cn('block text-xs', r.overdue ? 'font-semibold text-danger' : 'text-muted')}>{whenLabel(r.plannedDate)}</span>}
                </td>
                <td className={td}>
                  <span className="font-semibold text-navy">{r.vesselName}</span>
                  <span className="block text-xs text-muted">{r.rank}</span>
                </td>
                <td className={td}>
                  {r.relievesName ? (
                    <>
                      <span className="text-navy">{r.relievesName}</span>
                      <span className="block text-xs text-muted">
                        {r.relievesRank}
                        {r.relievesDaysAboard != null && r.status === 'planned' && ` · ${r.relievesDaysAboard}d aboard`}
                      </span>
                    </>
                  ) : (
                    <span className="text-muted">Additional crew</span>
                  )}
                </td>
                <td className={td}>
                  {r.joiningEmployeeId ? (
                    <PersonLink id={r.joiningEmployeeId} name={r.joiningName} sub={r.joiningNo} />
                  ) : (
                    <Badge tone="warning" size="sm">
                      Open slot
                    </Badge>
                  )}
                </td>
                <td className={cn(td, 'text-muted')}>{r.port || '—'}</td>
                <td className={td}>
                  <Badge tone={r.overdue ? 'danger' : rotationStatusMeta[r.status].tone} size="sm">
                    {r.overdue ? 'Overdue' : rotationStatusMeta[r.status].label}
                  </Badge>
                </td>
                {canEdit && (
                  <td className={cn(td, 'text-right whitespace-nowrap')}>
                    {r.status === 'planned' && (
                      <div className="inline-flex gap-1">
                        <Button
                          size="sm"
                          variant="soft"
                          disabled={!r.joiningEmployeeId || daysFromToday(r.plannedDate) > 0}
                          title={!r.joiningEmployeeId ? 'Line up who is joining first' : daysFromToday(r.plannedDate) > 0 ? 'Available on the crew change date' : undefined}
                          onClick={() => setModal({ kind: 'complete', rotation: r })}
                        >
                          Complete
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setModal({ kind: 'rotation', rotation: r })} aria-label="Edit">
                          <Pencil className="size-3.5" />
                        </Button>
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={cancelRotation.isPending} onClick={() => confirm('Cancel this crew change?') && cancelRotation.mutate(r.id)}>
                          Cancel
                        </Button>
                      </div>
                    )}
                    {r.status === 'cancelled' && (
                      <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" disabled={deleteRotation.isPending} onClick={() => confirm('Delete this cancelled crew change?') && deleteRotation.mutate(r.id)}>
                        Delete
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TableCard>
  )
}

/* ------------------------------- Crew aboard ------------------------------- */

function AboardTab({ canEdit, setModal }: TabProps) {
  const [vessel, setVessel] = useState('')
  const [q, setQ] = useState('')
  const aboard = useCrew({ aboard: true })
  const planned = useRotations('planned')
  const reliefFor = (id: string) => planned.data?.find((r) => r.relievesId === id)
  const rows = (aboard.data ?? [])
    .filter((c) => (!vessel || c.vesselId === vessel) && `${c.employeeName} ${c.employeeNo} ${c.rank}`.toLowerCase().includes(q.trim().toLowerCase()))
    .sort((a, b) => b.days - a.days)

  return (
    <TableCard
      toolbar={
        <>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name or rank…"
            className="h-8 rounded-lg border border-line bg-bg px-2.5 text-xs text-navy focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none sm:w-56"
          />
          <VesselFilter value={vessel} onChange={setVessel} />
          <span className="ml-auto text-xs text-muted">Longest aboard first</span>
        </>
      }
    >
      {aboard.isLoading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState icon={Anchor} title="Nobody aboard" description="Use “Embark crew” to record a seafarer boarding a vessel." />
      ) : (
        <table className="w-full">
          <thead className="bg-bg">
            <tr>
              <th className={th}>Seafarer</th>
              <th className={th}>Vessel</th>
              <th className={th}>Rank</th>
              <th className={th}>Embarked</th>
              <th className={th}>Days aboard</th>
              <th className={th}>Relief</th>
              {canEdit && <th className={th} />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((c) => {
              const relief = reliefFor(c.id)
              return (
                <tr key={c.id} className="hover:bg-bg/60">
                  <td className={td}>
                    <PersonLink id={c.employeeId} name={c.employeeName} sub={c.employeeNo} />
                  </td>
                  <td className={cn(td, 'text-navy')}>{c.vesselName}</td>
                  <td className={cn(td, 'text-navy')}>{c.rank}</td>
                  <td className={cn(td, 'text-muted')}>
                    {formatDate(c.embarkDate)}
                    {c.embarkPort && <span className="block text-xs">{c.embarkPort}</span>}
                  </td>
                  <td className={cn(td, 'font-semibold text-navy tabular-nums')}>{c.days}</td>
                  <td className={td}>
                    {relief ? (
                      <span className="text-xs">
                        <span className="font-semibold text-navy">{formatDate(relief.plannedDate)}</span>
                        <span className="block text-muted">{relief.joiningName ?? 'Open slot'}</span>
                      </span>
                    ) : (
                      <span className="text-xs text-muted">Not planned</span>
                    )}
                  </td>
                  {canEdit && (
                    <td className={cn(td, 'text-right whitespace-nowrap')}>
                      <div className="inline-flex gap-1">
                        {!relief && (
                          <Button size="sm" variant="soft" className="h-7 px-2.5 text-xs" onClick={() => setModal({ kind: 'rotation', relieve: c })}>
                            <CalendarClock className="size-3.5" /> Plan relief
                          </Button>
                        )}
                        <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setModal({ kind: 'disembark', stint: c })}>
                          <UserMinus className="size-3.5" /> Disembark
                        </Button>
                      </div>
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </TableCard>
  )
}

/* --------------------------------- Vessels --------------------------------- */

function VesselsTab({ canEdit, setModal }: TabProps) {
  const vessels = useVessels()
  const planned = useRotations('planned')

  if (vessels.isLoading) return <Loading />
  return (
    <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
      {(vessels.data ?? []).map((v) => {
        const pct = v.complement ? Math.min(100, Math.round((v.aboard / v.complement) * 100)) : null
        const next = planned.data?.find((r) => r.vesselId === v.id)
        const short = v.complement ? Math.max(0, v.complement - v.aboard) : 0
        return (
          <div key={v.id} className="card flex flex-col p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <IconTile icon={Ship} className="size-9" />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-navy">{v.name}</p>
                  <p className="truncate text-[11px] text-muted">
                    {vesselTypeLabels[v.type]}
                    {v.homePort && ` · ${v.homePort}`}
                    {v.imoNo && ` · IMO ${v.imoNo}`}
                  </p>
                </div>
              </div>
              <Badge tone={vesselStatusMeta[v.status].tone} size="sm">
                {vesselStatusMeta[v.status].label}
              </Badge>
            </div>
            <div className="mt-3">
              <div className="flex items-baseline justify-between text-xs">
                <span className="text-muted">Crew aboard</span>
                <span className="font-bold text-navy tabular-nums">
                  {v.aboard}
                  {v.complement != null && <span className="font-medium text-muted"> / {v.complement}</span>}
                </span>
              </div>
              {pct != null && (
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-line">
                  <div className={cn('h-full rounded-full', pct >= 100 ? 'bg-success' : pct >= 75 ? 'bg-primary' : 'bg-warning')} style={{ width: `${pct}%` }} />
                </div>
              )}
              {short > 0 && v.status === 'active' && <p className="mt-1.5 text-xs font-semibold text-warning">{short} open position{short > 1 ? 's' : ''}</p>}
            </div>
            <p className="mt-2.5 text-[11px] text-muted">
              Next crew change:{' '}
              {next ? (
                <span className="font-semibold text-navy">
                  {formatDate(next.plannedDate)} · {next.rank}
                </span>
              ) : (
                'none planned'
              )}
            </p>
            {canEdit && (
              <div className="mt-3 flex items-center gap-1.5 border-t border-line pt-3">
                <Button size="sm" variant="soft" className="h-7 px-2.5 text-xs" onClick={() => setModal({ kind: 'stint', vesselId: v.id })}>
                  <UserPlus className="size-3.5" /> Embark
                </Button>
                <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setModal({ kind: 'vessel', vessel: v })}>
                  <Pencil className="size-3.5" /> Edit
                </Button>
                <Button
                  size="sm"
                  variant="ghost"
                  className="ml-auto h-7 px-2 text-xs text-danger hover:bg-danger-50 hover:text-danger"
                  onClick={() => setModal({ kind: 'deleteVessel', vessel: v })}
                  aria-label={`Delete ${v.name}`}
                >
                  <Trash2 className="size-3.5" /> Delete
                </Button>
              </div>
            )}
          </div>
        )
      })}
      {canEdit && (
        <button
          type="button"
          onClick={() => setModal({ kind: 'vessel', vessel: 'new' })}
          className="card flex min-h-36 flex-col items-center justify-center gap-2 border-2 border-dashed border-line text-muted transition hover:border-primary hover:text-primary"
        >
          <Plus className="size-5" />
          <span className="text-xs font-semibold">Add vessel</span>
        </button>
      )}
    </div>
  )
}

/* ---------------------------- Movement history ---------------------------- */

function HistoryTab({ canEdit, setModal }: TabProps) {
  const [vessel, setVessel] = useState('')
  const [q, setQ] = useState('')
  const all = useCrew()
  const { deleteStint } = useShippingMutations()
  const rows = (all.data ?? []).filter(
    (c) => (!vessel || c.vesselId === vessel) && `${c.employeeName} ${c.employeeNo} ${c.rank}`.toLowerCase().includes(q.trim().toLowerCase()),
  )

  return (
    <TableCard
      toolbar={
        <>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name or rank…"
            className="h-8 rounded-lg border border-line bg-bg px-2.5 text-xs text-navy focus:border-primary focus:ring-4 focus:ring-primary-100 focus:outline-none sm:w-56"
          />
          <VesselFilter value={vessel} onChange={setVessel} />
          {deleteStint.error && <span className="text-sm font-medium text-danger">{errorText(deleteStint.error)}</span>}
        </>
      }
    >
      {all.isLoading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState icon={History} title="No sea service recorded" />
      ) : (
        <table className="w-full">
          <thead className="bg-bg">
            <tr>
              <th className={th}>Seafarer</th>
              <th className={th}>Vessel · rank</th>
              <th className={th}>Embarked</th>
              <th className={th}>Disembarked</th>
              <th className={th}>Days</th>
              {canEdit && <th className={th} />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-bg/60">
                <td className={td}>
                  <PersonLink id={c.employeeId} name={c.employeeName} sub={c.employeeNo} />
                </td>
                <td className={td}>
                  <span className="text-navy">{c.vesselName}</span>
                  <span className="block text-xs text-muted">{c.rank}</span>
                </td>
                <td className={cn(td, 'text-muted')}>
                  {formatDate(c.embarkDate)}
                  {c.embarkPort && <span className="block text-xs">{c.embarkPort}</span>}
                </td>
                <td className={td}>
                  {c.aboard ? (
                    <Badge tone="success" size="sm">
                      Aboard
                    </Badge>
                  ) : (
                    <span className="text-muted">
                      {formatDate(c.disembarkDate!)}
                      <span className="block text-xs">{c.disembarkReason ? disembarkReasonLabels[c.disembarkReason] : ''}</span>
                    </span>
                  )}
                </td>
                <td className={cn(td, 'font-semibold text-navy tabular-nums')}>{c.days}</td>
                {canEdit && (
                  <td className={cn(td, 'text-right whitespace-nowrap')}>
                    <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setModal({ kind: 'stint', stint: c })} aria-label="Edit">
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      disabled={deleteStint.isPending}
                      onClick={() => confirm(`Delete ${c.employeeName}'s stint on ${c.vesselName}? Only for records entered by mistake.`) && deleteStint.mutate(c.id)}
                    >
                      Delete
                    </Button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TableCard>
  )
}

/* ---------------------------------- Cadets ---------------------------------- */

function CadetsTab({ canEdit, setModal }: TabProps) {
  const cadets = useCadets()
  const { moveCadet } = useShippingMutations()
  const [stage, setStage] = useState<CadetStage | 'all'>('all')
  const rows = (cadets.data ?? []).filter((c) => stage === 'all' || c.stage === stage)

  function move(c: Cadet, to: CadetStage) {
    const needsNote = to === 'completed' && c.seaDays < c.requiredSeaDays
    const note = prompt(needsNote ? `Only ${c.seaDays} of ${c.requiredSeaDays} sea days. Note why it’s complete:` : `Note for moving to ${cadetStageMeta[to].label} (optional):`) ?? null
    if (note === null) return
    moveCadet.mutate({ id: c.id, stage: to, note })
  }

  return (
    <TableCard
      toolbar={
        <>
          <Select value={stage} onChange={(e) => setStage(e.target.value as CadetStage | 'all')} className="h-8 w-auto py-0 pr-8 pl-2.5 text-xs">
            <option value="all">All stages</option>
            {Object.entries(cadetStageMeta).map(([k, m]) => (
              <option key={k} value={k}>
                {m.label}
              </option>
            ))}
          </Select>
          {moveCadet.error && <span className="text-sm font-medium text-danger">{errorText(moveCadet.error)}</span>}
          {canEdit && (
            <Button size="sm" className="ml-auto h-8 px-3 text-xs" onClick={() => setModal({ kind: 'cadet', cadet: 'new' })}>
              <Plus className="size-3.5" /> Add cadet
            </Button>
          )}
        </>
      }
    >
      {cadets.isLoading ? (
        <Loading />
      ) : rows.length === 0 ? (
        <EmptyState icon={GraduationCap} title="No cadets" description="Track maritime cadets from application through shipboard training to hiring." />
      ) : (
        <table className="w-full">
          <thead className="bg-bg">
            <tr>
              <th className={th}>Cadet</th>
              <th className={th}>Course</th>
              <th className={th}>Vessel</th>
              <th className={th}>Sea service</th>
              <th className={th}>Stage</th>
              {canEdit && <th className={th} />}
            </tr>
          </thead>
          <tbody className="divide-y divide-line">
            {rows.map((c) => (
              <tr key={c.id} className="hover:bg-bg/60">
                <td className={td}>
                  <button type="button" className="text-left font-semibold text-navy hover:text-primary" onClick={() => setModal({ kind: 'cadet', cadet: c })}>
                    {c.lastName}, {c.firstName}
                  </button>
                  <span className="block text-xs text-muted">{[c.school, c.batch].filter(Boolean).join(' · ') || '—'}</span>
                </td>
                <td className={cn(td, 'text-muted')}>{courseLabels[c.course]}</td>
                <td className={cn(td, 'text-navy')}>{c.vesselName ?? '—'}</td>
                <td className={cn(td, 'min-w-36')}>
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-line">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${c.seaProgress}%` }} />
                    </div>
                    <span className="text-xs text-muted tabular-nums">
                      {c.seaDays}/{c.requiredSeaDays}
                    </span>
                  </div>
                </td>
                <td className={td}>
                  <Badge tone={cadetStageMeta[c.stage].tone} size="sm">
                    {cadetStageMeta[c.stage].label}
                  </Badge>
                </td>
                {canEdit && (
                  <td className={cn(td, 'text-right whitespace-nowrap')}>
                    <div className="inline-flex gap-1">
                      {nextCadetStages[c.stage].map((s) => (
                        <Button key={s} size="sm" className="h-7 px-2.5 text-xs" variant={s === 'dropped' ? 'ghost' : 'soft'} disabled={moveCadet.isPending} onClick={() => move(c, s)}>
                          {s === 'dropped' ? 'Drop' : `→ ${cadetStageMeta[s].label}`}
                        </Button>
                      ))}
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </TableCard>
  )
}
