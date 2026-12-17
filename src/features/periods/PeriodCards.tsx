import { ArrowRight, Calendar, CalendarRange, Download, Search, Users, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { PayrollStepper } from '@/components/shared/PayrollStepper'
import { PeriodStatusBadge } from '@/components/shared/StatusBadges'
import { formatPeso } from '@/lib/format'
import {
  PeriodStatusDropdown,
  PeriodYearDropdown,
  PeriodsKpiStrip,
  StageMiniBar,
  computePeriodMetrics,
  exportPeriodsCsv,
  formatShortPayDate,
  nextActionLabel,
  type PeriodsViewProps,
} from './shared'

/**
 * Active Cut-off Spotlight + Responsive 4-Column Payroll Period Cards:
 * - Mobile (<640px): 1 card per row
 * - Small Tablet (640–767px): 2 cards per row
 * - Tablet (768–1023px): 3 cards per row
 * - Laptop & Standard Desktop (1024–1535px): 4 cards per row
 * - Big / Wide Desktop (1536px+): fluid 5+ cards per row
 */
export function PeriodCards({
  all,
  shown,
  loading,
  search,
  setSearch,
  status,
  setStatus,
  year,
  setYear,
  years,
  onOpen,
}: PeriodsViewProps) {
  const { spotlight } = computePeriodMetrics(all)
  const hasFilter = search !== '' || status !== 'all' || year !== 'all'

  return (
    <div className="space-y-3.5">
      {/* Active Cut-off Spotlight */}
      {loading ? (
        <Skeleton className="h-36 w-full rounded-2xl" />
      ) : (
        spotlight && (
          <div className="card overflow-hidden border-primary-200/80">
            <div className="flex flex-col gap-4 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10.5px] font-bold tracking-wider text-primary uppercase">Current focus</span>
                  <PeriodStatusBadge status={spotlight.status} />
                </div>
                <h2 className="text-lg font-bold text-navy sm:text-xl">{spotlight.label}</h2>
                <p className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="size-3.5" /> Pay date: <strong className="text-ink">{formatShortPayDate(spotlight.payDate)}</strong>
                  </span>
                  <span>·</span>
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3.5" /> <strong className="text-ink">{spotlight.headcount}</strong> employees
                  </span>
                </p>
              </div>

              <div className="grid grid-cols-3 divide-x divide-line border-y border-line py-2.5 lg:flex lg:items-center lg:border-y-0 lg:py-0">
                <div className="px-3 first:pl-0 sm:px-4">
                  <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">Gross</p>
                  <p className="mt-0.5 text-xs font-bold text-navy tabular-nums sm:text-sm">
                    {spotlight.headcount ? formatPeso(spotlight.gross) : '—'}
                  </p>
                </div>
                <div className="px-3 sm:px-4">
                  <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">Deductions</p>
                  <p className="mt-0.5 text-xs font-bold text-danger tabular-nums sm:text-sm">
                    {spotlight.headcount ? formatPeso(spotlight.deductions) : '—'}
                  </p>
                </div>
                <div className="px-3 last:pr-0 sm:px-4">
                  <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">Net pay</p>
                  <p className="mt-0.5 text-xs font-bold text-primary tabular-nums sm:text-sm">
                    {spotlight.headcount ? formatPeso(spotlight.net) : '—'}
                  </p>
                </div>
              </div>

              <Button size="sm" className="h-9 shrink-0 px-4 text-xs sm:text-[13px]" onClick={() => onOpen(spotlight)}>
                {nextActionLabel(spotlight.status)} cut-off <ArrowRight className="size-3.5" />
              </Button>
            </div>

            <div className="border-t border-line bg-bg/55 px-4 py-3 sm:px-5">
              <PayrollStepper status={spotlight.status} />
            </div>
          </div>
        )
      )}

      <PeriodsKpiStrip periods={all} loading={loading} />

      {/* Unified toolbar */}
      <div className="card flex flex-col gap-2 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:p-3">
        <label className="relative block flex-1 sm:max-w-xs">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search cut-off or pay date…"
            className="h-9 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:ring-3 focus:ring-primary-100 focus:outline-none sm:text-[13px]"
          />
          {search && (
            <button
              type="button"
              onClick={() => setSearch('')}
              aria-label="Clear search"
              className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
            >
              <X className="size-3.5" />
            </button>
          )}
        </label>

        <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
          <PeriodStatusDropdown value={status} onChange={setStatus} periods={all} />
          <PeriodYearDropdown value={year} years={years} onChange={setYear} />
          <Button variant="soft" size="sm" className="h-9 px-3 text-xs" disabled={!shown.length} onClick={() => exportPeriodsCsv(shown)}>
            <Download className="size-3.5" /> Export
          </Button>
        </div>
      </div>

      {/* 4-Column Responsive Card Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(275px,1fr))]">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="card overflow-hidden">
              <div className="space-y-3 p-3.5">
                <div className="flex justify-between">
                  <Skeleton className="h-4 w-28" />
                  <Skeleton className="h-4 w-16 rounded-full" />
                </div>
                <Skeleton className="h-1.5 w-full rounded-full" />
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-3 w-1/2" />
              </div>
              <div className="flex justify-between border-t border-line bg-bg/60 px-3.5 py-2.5">
                <Skeleton className="h-4 w-20" />
                <Skeleton className="h-4 w-12" />
              </div>
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={CalendarRange}
            title="No matching payroll periods"
            description={hasFilter ? 'Try clearing your search or status filter.' : 'No payroll periods found.'}
          />
          {hasFilter && (
            <div className="pb-8 text-center">
              <Button
                variant="soft"
                size="sm"
                onClick={() => {
                  setSearch('')
                  setStatus('all')
                  setYear('all')
                }}
              >
                Reset filters
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(275px,1fr))]">
          {shown.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpen(p)}
              className="card card-hover group flex min-w-0 flex-col overflow-hidden text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
            >
              <div className="flex flex-1 flex-col p-3 xl:p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13.5px] font-bold text-navy group-hover:text-primary">{p.label}</p>
                    <p className="mt-0.5 flex items-center gap-1 text-[11px] text-muted">
                      <Calendar className="size-3 shrink-0" />
                      <span>Pay {formatShortPayDate(p.payDate)}</span>
                    </p>
                  </div>
                  <div className="shrink-0">
                    <PeriodStatusBadge status={p.status} />
                  </div>
                </div>

                <StageMiniBar status={p.status} className="mt-3" />

                <div className="mt-3 space-y-1 text-[11.5px]">
                  <div className="flex items-center justify-between text-muted">
                    <span className="inline-flex items-center gap-1">
                      <Users className="size-3" /> Headcount
                    </span>
                    <span className="font-semibold text-navy tabular-nums">{p.headcount}</span>
                  </div>
                  <div className="flex items-center justify-between text-muted">
                    <span>Gross pay</span>
                    <span className="font-medium text-ink tabular-nums">{p.headcount ? formatPeso(p.gross) : '—'}</span>
                  </div>
                  <div className="flex items-center justify-between text-muted">
                    <span>Deductions</span>
                    <span className="font-medium text-danger/90 tabular-nums">{p.headcount ? formatPeso(p.deductions) : '—'}</span>
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-between gap-2 border-t border-line bg-bg/70 px-3 py-2 xl:px-3.5 xl:py-2.5">
                <div className="min-w-0">
                  <p className="text-[9.5px] font-bold tracking-wider text-muted uppercase">Net pay</p>
                  <p className="truncate text-[13.5px] font-bold text-navy tabular-nums">
                    {p.headcount ? formatPeso(p.net) : <span className="font-normal text-muted">Not computed</span>}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary">
                  {nextActionLabel(p.status)}
                  <ArrowRight className="hover-arrow size-3.5 transition-transform" />
                </span>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}
