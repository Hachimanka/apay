import { useMemo } from 'react'
import { Link } from 'react-router-dom'
import {
  AlertTriangle,
  Award,
  Briefcase,
  Building2,
  Cake,
  CheckCircle2,
  Heart,
  Users,
  Wallet,
  type LucideIcon,
} from 'lucide-react'
import { EmptyState } from '@/components/ui/Misc'
import type { Report } from '@/services/types'
import { cn } from '@/lib/cn'

type DemoItem = {
  value: string
  count: number
  percent: number
  isUnset: boolean
}

type DemoGroup = {
  dimension: string
  items: DemoItem[]
  unsetCount: number
}

const dimensionMeta: Record<string, { icon: LucideIcon; iconBg: string; bar: string }> = {
  Department: { icon: Building2, iconBg: 'bg-primary-50 text-primary', bar: 'bg-primary' },
  Gender: { icon: Users, iconBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300', bar: 'bg-violet-500' },
  'Civil status': { icon: Heart, iconBg: 'bg-rose-50 text-rose-600 dark:bg-rose-950/40 dark:text-rose-300', bar: 'bg-rose-500' },
  'Employment type': { icon: Briefcase, iconBg: 'bg-success-50 text-success', bar: 'bg-success' },
  'Pay basis': { icon: Wallet, iconBg: 'bg-sky-50 text-sky-600 dark:bg-sky-950/40 dark:text-sky-300', bar: 'bg-sky-500' },
  Level: { icon: Award, iconBg: 'bg-warning-50 text-warning', bar: 'bg-warning' },
  Age: { icon: Cake, iconBg: 'bg-indigo-50 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-300', bar: 'bg-indigo-500' },
}

export function DemographicsView({ report, mode }: { report: Report; mode: 'cards' | 'table' }) {
  const groups: DemoGroup[] = useMemo(() => {
    const map = new Map<string, DemoItem[]>()
    for (const row of report.rows) {
      const dimension = String(row.dimension ?? 'Other')
      const value = String(row.value ?? 'Not set')
      const count = Number(row.count ?? 0)
      const percent = Number(row.percent ?? 0)
      const isUnset = value.toLowerCase() === 'not set' || value.toLowerCase() === 'unknown'
      const list = map.get(dimension) ?? []
      list.push({ value, count, percent, isUnset })
      map.set(dimension, list)
    }
    return [...map.entries()].map(([dimension, items]) => ({
      dimension,
      items,
      unsetCount: items.filter((i) => i.isUnset).reduce((s, i) => s + i.count, 0),
    }))
  }, [report.rows])

  const summary = useMemo(() => {
    const deptGroup = groups.find((g) => g.dimension === 'Department')
    const headcount = deptGroup
      ? deptGroup.items.reduce((s, i) => s + i.count, 0)
      : groups[0]?.items.reduce((s, i) => s + i.count, 0) ?? 0
    const deptCount = deptGroup ? deptGroup.items.filter((i) => !i.isUnset).length : 0
    const topDept = deptGroup?.items.find((i) => !i.isUnset)
    const totalSlots = groups.length * Math.max(1, headcount)
    const missingSlots = groups.reduce((s, g) => s + g.unsetCount, 0)
    const completeness = headcount > 0 ? Math.max(0, Math.round(((totalSlots - missingSlots) / totalSlots) * 100)) : 100
    return { headcount, deptCount, topDept, missingSlots, completeness }
  }, [groups])

  if (!groups.length) {
    return (
      <div className="card p-6">
        <EmptyState icon={Users} title="No demographic data" description="Add active employees to see workforce demographics." />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Users className="size-3.5 text-primary" /> Active workforce
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{summary.headcount}</p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Building2 className="size-3.5 text-primary" /> Departments
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{summary.deptCount}</p>
        </div>

        <div className="px-4 py-3">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Largest department</p>
          <p className="mt-1 truncate text-base font-extrabold tracking-tight text-navy">
            {summary.topDept ? (
              <>
                {summary.topDept.value}{' '}
                <span className="text-xs font-semibold text-muted tabular-nums">({summary.topDept.count})</span>
              </>
            ) : (
              '—'
            )}
          </p>
        </div>

        <div className={cn('px-4 py-3', summary.missingSlots > 0 ? 'bg-warning-50/50' : 'bg-success-50/45')}>
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              summary.missingSlots > 0 ? 'text-warning' : 'text-success',
            )}
          >
            {summary.missingSlots > 0 ? (
              <>
                <AlertTriangle className="size-3.5" /> Profile completeness
              </>
            ) : (
              <>
                <CheckCircle2 className="size-3.5" /> Profile completeness
              </>
            )}
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                'text-lg font-extrabold tracking-tight tabular-nums',
                summary.missingSlots > 0 ? 'text-warning' : 'text-success',
              )}
            >
              {summary.completeness}%
            </span>
            {summary.missingSlots > 0 && (
              <Link to="/app/employees" className="text-[11px] font-semibold text-primary hover:underline">
                Update profiles →
              </Link>
            )}
          </div>
        </div>
      </div>

      {mode === 'cards' ? (
        /* Visual Dimension Cards */
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map((g) => {
            const meta = dimensionMeta[g.dimension] ?? dimensionMeta.Department
            const Icon = meta.icon
            const maxPct = Math.max(...g.items.map((i) => i.percent), 1)
            return (
              <div key={g.dimension} className="card flex flex-col justify-between p-4">
                <div>
                  <div className="flex items-center justify-between gap-2 border-b border-line pb-3">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <span className={cn('flex size-8 shrink-0 items-center justify-center rounded-xl', meta.iconBg)}>
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-[13.5px] font-bold text-navy">{g.dimension}</h3>
                        <p className="text-[11px] text-muted tabular-nums">
                          {g.items.length} group{g.items.length === 1 ? '' : 's'}
                        </p>
                      </div>
                    </div>

                    {g.unsetCount > 0 && (
                      <span className="shrink-0 rounded-full bg-warning-50 px-2 py-0.5 text-[10px] font-bold text-warning tabular-nums">
                        {g.unsetCount} not set
                      </span>
                    )}
                  </div>

                  <ul className="mt-3.5 space-y-2.5">
                    {g.items.map((item) => {
                      const widthPct = Math.max(4, Math.round((item.percent / maxPct) * 100))
                      return (
                        <li key={item.value} className="space-y-1">
                          <div className="flex items-baseline justify-between gap-2 text-xs">
                            <span
                              className={cn(
                                'truncate font-semibold',
                                item.isUnset ? 'text-warning' : 'text-navy',
                              )}
                            >
                              {item.value}
                            </span>
                            <span className="shrink-0 text-[11.5px] tabular-nums">
                              <b className="font-bold text-navy">{item.count}</b>
                              <span className="ml-1 text-muted">({item.percent}%)</span>
                            </span>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-bg">
                            <div
                              className={cn(
                                'h-full rounded-full transition-all',
                                item.isUnset ? 'bg-warning/75' : meta.bar,
                              )}
                              style={{ width: `${widthPct}%` }}
                            />
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              </div>
            )
          })}
        </div>
      ) : (
        /* Clean Grouped Table View with Inline Share Bars */
        <div className="card overflow-hidden">
          <table className="w-full table-fixed border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-line bg-bg/60 text-[11px] font-bold tracking-wider text-muted uppercase">
                <th className="w-[24%] py-3 pr-2 pl-4">Grouped by</th>
                <th className="w-[32%] px-2 py-3">Group</th>
                <th className="w-[14%] px-2 py-3 text-right">Employees</th>
                <th className="w-[30%] py-3 pr-4 pl-3">Share</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-line">
              {groups.flatMap((g) => {
                const meta = dimensionMeta[g.dimension] ?? dimensionMeta.Department
                return g.items.map((item, idx) => (
                  <tr key={`${g.dimension}-${item.value}`} className="transition hover:bg-primary-50/30">
                    <td className="py-2.5 pr-2 pl-4 font-semibold text-navy">
                      {idx === 0 ? g.dimension : <span className="text-muted/35">—</span>}
                    </td>
                    <td className="truncate px-2 py-2.5">
                      {item.isUnset ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-[11px] font-semibold text-warning">
                          Not set
                        </span>
                      ) : (
                        <span className="font-medium text-ink">{item.value}</span>
                      )}
                    </td>
                    <td className="px-2 py-2.5 text-right font-bold text-navy tabular-nums">{item.count}</td>
                    <td className="py-2.5 pr-4 pl-3">
                      <div className="flex items-center gap-2.5">
                        <div className="h-2 flex-1 overflow-hidden rounded-full bg-bg">
                          <div
                            className={cn('h-full rounded-full', item.isUnset ? 'bg-warning/75' : meta.bar)}
                            style={{ width: `${Math.min(100, Math.max(3, item.percent))}%` }}
                          />
                        </div>
                        <span className="w-11 shrink-0 text-right text-xs font-semibold text-muted tabular-nums">
                          {item.percent}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}
