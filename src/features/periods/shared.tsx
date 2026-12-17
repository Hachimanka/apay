import * as DM from '@radix-ui/react-dropdown-menu'
import Decimal from 'decimal.js'
import { CalendarCheck2, Check, ChevronDown, CircleDot, Clock, TrendingUp, Wallet } from 'lucide-react'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import { payrollSteps } from '@/components/shared/PayrollStepper'
import { periodStatusLabel } from '@/components/shared/StatusBadges'
import type { PayrollPeriod, PeriodStatus } from '@/services/types'

export const ALL_STATUSES: PeriodStatus[] = ['draft', 'computed', 'review', 'approved', 'released']

export type PeriodsViewProps = {
  all: PayrollPeriod[]
  shown: PayrollPeriod[]
  loading: boolean
  search: string
  setSearch: (s: string) => void
  status: PeriodStatus | 'all'
  setStatus: (s: PeriodStatus | 'all') => void
  year: string
  setYear: (y: string) => void
  years: string[]
  onOpen: (period: PayrollPeriod) => void
}

export function computePeriodMetrics(periods: PayrollPeriod[]) {
  const released = periods.filter((p) => p.status === 'released')
  const inProgress = periods.filter((p) => p.status !== 'released')
  const releasedNet = released.reduce((acc, p) => acc.plus(p.net || 0), new Decimal(0))
  const releasedGross = released.reduce((acc, p) => acc.plus(p.gross || 0), new Decimal(0))
  const avgNet = released.length ? releasedNet.div(released.length) : new Decimal(0)

  // Pick the most actionable active period (for review / approved / computed first, else latest draft)
  const priorityOrder: PeriodStatus[] = ['review', 'approved', 'computed', 'draft']
  const spotlight =
    priorityOrder.map((st) => periods.find((p) => p.status === st)).find(Boolean) ?? periods[0] ?? null

  return {
    total: periods.length,
    inProgressCount: inProgress.length,
    releasedCount: released.length,
    releasedNet: releasedNet.toFixed(2),
    releasedGross: releasedGross.toFixed(2),
    avgNet: avgNet.toFixed(2),
    spotlight,
  }
}

export function exportPeriodsCsv(periods: PayrollPeriod[]) {
  downloadCsv(
    'payroll-periods.csv',
    periods.map((p) => ({
      'Cut-off': p.label,
      'Pay Date': p.payDate,
      Status: periodStatusLabel[p.status],
      Employees: p.headcount,
      Gross: p.headcount ? p.gross : '',
      Deductions: p.headcount ? p.deductions : '',
      'Net Pay': p.headcount ? p.net : '',
      'Employer Contributions': p.headcount ? p.employerContributions : '',
    })),
  )
}

export function nextActionLabel(status: PeriodStatus) {
  switch (status) {
    case 'draft':
      return 'Compute'
    case 'computed':
      return 'Submit'
    case 'review':
      return 'Review'
    case 'approved':
      return 'Release'
    case 'released':
      return 'View'
  }
}

export function StageMiniBar({ status, className }: { status: PeriodStatus; className?: string }) {
  const idx = payrollSteps.findIndex((s) => s.status === status)
  return (
    <div className={cn('flex items-center gap-1', className)} aria-label={`Stage ${idx + 1} of 5: ${periodStatusLabel[status]}`}>
      {payrollSteps.map((s, i) => {
        const filled = status === 'released' || i <= idx
        const current = i === idx && status !== 'released'
        return (
          <span
            key={s.status}
            title={s.label}
            className={cn(
              'h-1.5 flex-1 rounded-full transition-colors',
              status === 'released'
                ? 'bg-success'
                : current
                  ? 'bg-primary'
                  : filled
                    ? 'bg-primary-400'
                    : 'bg-line',
            )}
          />
        )
      })}
    </div>
  )
}

export function PeriodsKpiStrip({ periods, loading }: { periods: PayrollPeriod[]; loading: boolean }) {
  const m = computePeriodMetrics(periods)
  const items = [
    { icon: Clock, color: 'text-warning', label: 'In progress', value: String(m.inProgressCount) },
    { icon: CalendarCheck2, color: 'text-success', label: 'Released runs', value: String(m.releasedCount) },
    { icon: Wallet, color: 'text-primary', label: 'Released net pay', value: formatPeso(m.releasedNet) },
    { icon: TrendingUp, color: 'text-navy', label: 'Avg net / cut-off', value: m.releasedCount ? formatPeso(m.avgNet) : '—' },
  ]
  return (
    <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
      {items.map((it) => {
        const Icon = it.icon
        return (
          <div key={it.label} className="px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <Icon className={cn('size-3.5', it.color)} />
              {it.label}
            </p>
            <p className={cn('mt-0.5 truncate text-lg font-bold tabular-nums sm:text-xl', it.color)}>{loading ? '—' : it.value}</p>
          </div>
        )
      })}
    </div>
  )
}

const statusDot: Record<PeriodStatus, string> = {
  draft: 'bg-muted',
  computed: 'bg-primary',
  review: 'bg-warning',
  approved: 'bg-violet',
  released: 'bg-success',
}

export function PeriodStatusDropdown({
  value,
  onChange,
  periods,
}: {
  value: PeriodStatus | 'all'
  onChange: (v: PeriodStatus | 'all') => void
  periods: PayrollPeriod[]
}) {
  const countOf = (st: PeriodStatus | 'all') => (st === 'all' ? periods.length : periods.filter((p) => p.status === st).length)
  return (
    <DM.Root>
      <DM.Trigger
        aria-label="Filter by status"
        className={cn(
          'group inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-3 focus-visible:ring-primary-100',
          value !== 'all'
            ? 'border-primary/40 bg-primary-50 text-primary'
            : 'border-line bg-bg text-navy hover:border-primary-200 hover:bg-surface',
        )}
      >
        {value === 'all' ? <CircleDot className="size-3.5 text-muted" /> : <span className={cn('size-2 rounded-full', statusDot[value])} />}
        <span>{value === 'all' ? 'All statuses' : periodStatusLabel[value]}</span>
        <span className="rounded-full bg-surface px-1.5 py-0.5 text-[10px] leading-none font-bold text-muted ring-1 ring-line tabular-nums">
          {countOf(value)}
        </span>
        <ChevronDown className="size-3.5 text-muted transition-transform group-data-[state=open]:rotate-180" />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={6} className="z-50 w-48 rounded-2xl border border-line bg-surface p-1.5 shadow-float">
          <DM.Label className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">Status</DM.Label>
          <DM.Separator className="my-1 h-px bg-line" />
          {(['all', ...ALL_STATUSES] as const).map((st) => {
            const selected = st === value
            return (
              <DM.Item
                key={st}
                onSelect={() => onChange(st)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium outline-none',
                  selected ? 'bg-primary-50 font-semibold text-primary' : 'text-ink data-highlighted:bg-primary-50/70',
                )}
              >
                <span className="flex items-center gap-2">
                  {st !== 'all' && <span className={cn('size-2 rounded-full', statusDot[st])} />}
                  <span>{st === 'all' ? 'All statuses' : periodStatusLabel[st]}</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums', selected ? 'bg-primary text-white' : 'bg-bg text-muted')}>
                    {countOf(st)}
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

export function PeriodYearDropdown({
  value,
  years,
  onChange,
}: {
  value: string
  years: string[]
  onChange: (y: string) => void
}) {
  if (years.length <= 1) return null
  return (
    <DM.Root>
      <DM.Trigger
        aria-label="Filter by year"
        className={cn(
          'group inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition focus:outline-none',
          value !== 'all' ? 'border-primary/40 bg-primary-50 text-primary' : 'border-line bg-bg text-navy hover:border-primary-200 hover:bg-surface',
        )}
      >
        <span>{value === 'all' ? 'All years' : value}</span>
        <ChevronDown className="size-3.5 text-muted transition-transform group-data-[state=open]:rotate-180" />
      </DM.Trigger>
      <DM.Portal>
        <DM.Content align="end" sideOffset={6} className="z-50 w-36 rounded-2xl border border-line bg-surface p-1.5 shadow-float">
          {['all', ...years].map((y) => (
            <DM.Item
              key={y}
              onSelect={() => onChange(y)}
              className={cn(
                'flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium outline-none',
                value === y ? 'bg-primary-50 font-semibold text-primary' : 'text-ink data-highlighted:bg-primary-50/70',
              )}
            >
              <span>{y === 'all' ? 'All years' : y}</span>
              <Check className={cn('size-3.5 text-primary', value === y ? 'opacity-100' : 'opacity-0')} />
            </DM.Item>
          ))}
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  )
}

export function formatShortPayDate(iso: string) {
  return formatDate(iso, 'MMM d, yyyy')
}
