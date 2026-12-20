import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import { Anchor, CalendarClock, Ship } from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { useCrew, useRotations } from '@/services/queries'
import { formatDate } from '@/lib/format'
import { disembarkReasonLabels, whenLabel } from './shared'

/** An employee's sea service: every stint aboard plus any crew change planned for them. Managed on the Fleet & Crew page. */
export function SeaServiceSection({ employeeId }: { employeeId: string }) {
  const stints = useCrew({ employeeId })
  const planned = useRotations('planned')

  const mine = useMemo(() => {
    const ids = new Set((stints.data ?? []).map((s) => s.id))
    return (planned.data ?? []).filter((r) => r.joiningEmployeeId === employeeId || (r.relievesId && ids.has(r.relievesId)))
  }, [planned.data, stints.data, employeeId])

  if (stints.isLoading) return <Skeleton className="h-48" />
  const list = stints.data ?? []
  const totalDays = list.reduce((n, s) => n + s.days, 0)
  const current = list.find((s) => s.aboard)
  const vessels = new Set(list.map((s) => s.vesselId)).size

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3">
        <Summary label="Status" value={current ? `Aboard ${current.vesselName}` : 'Ashore'} />
        <Summary label="Total sea days" value={totalDays.toLocaleString()} />
        <Summary label="Vessels served" value={vessels} />
      </div>

      {mine.length > 0 && (
        <Card className="p-5">
          <CardHeader icon={CalendarClock} title="Planned crew changes" />
          <ul className="mt-3 divide-y divide-line text-sm">
            {mine.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <span>
                  <span className="font-semibold text-navy">{r.joiningEmployeeId === employeeId ? `Joins ${r.vesselName} as ${r.rank}` : `Relieved on ${r.vesselName}`}</span>
                  {r.joiningEmployeeId !== employeeId && <span className="text-muted"> · by {r.joiningName ?? 'open slot'}</span>}
                </span>
                <span className={r.overdue ? 'text-xs font-semibold text-danger' : 'text-xs text-muted'}>
                  {formatDate(r.plannedDate)} · {whenLabel(r.plannedDate)}
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card className="p-5">
        <CardHeader
          icon={Ship}
          title="Sea service"
          action={
            <Link to="/app/fleet" className="text-sm font-semibold text-primary hover:text-primary-600">
              Manage in Fleet & Crew
            </Link>
          }
        />
        {list.length === 0 ? (
          <EmptyState icon={Anchor} title="No sea service" description="Stints aboard appear here once this employee is embarked from Fleet & Crew." />
        ) : (
          <div className="mt-3 overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-line text-left text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <th className="py-2 pr-3">Vessel · rank</th>
                  <th className="py-2 pr-3">Embarked</th>
                  <th className="py-2 pr-3">Disembarked</th>
                  <th className="py-2 text-right">Days</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {list.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2.5 pr-3">
                      <span className="font-semibold text-navy">{s.vesselName}</span>
                      <span className="block text-xs text-muted">{s.rank}</span>
                    </td>
                    <td className="py-2.5 pr-3 text-muted">
                      {formatDate(s.embarkDate)}
                      {s.embarkPort && <span className="block text-xs">{s.embarkPort}</span>}
                    </td>
                    <td className="py-2.5 pr-3 text-muted">
                      {s.aboard ? (
                        <Badge tone="success" size="sm">
                          Aboard
                        </Badge>
                      ) : (
                        <>
                          {formatDate(s.disembarkDate!)}
                          <span className="block text-xs">{s.disembarkReason ? disembarkReasonLabels[s.disembarkReason] : ''}</span>
                        </>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-semibold text-navy tabular-nums">{s.days}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  )
}

function Summary({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="card p-4">
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className="mt-1 truncate text-base font-bold text-navy sm:text-lg">{value}</p>
    </div>
  )
}
