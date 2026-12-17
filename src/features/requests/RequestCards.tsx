import { useMemo } from 'react'
import { ArrowRight, Calendar, Check, Inbox, Search, X } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { ApprovalBadge } from '@/components/shared/StatusBadges'
import { EmployeeFilter } from '@/components/shared/EmployeeFilter'
import { formatDate } from '@/lib/format'
import { cn } from '@/lib/cn'
import { ImpactChip, KpiStrip, SOURCES, StatusDropdown, type RequestsDesignProps } from './shared'

/**
 * Responsive Triage Cards for APAY Requests:
 * - Mobile (<640px): 1 card per row
 * - Small Tablet (640–767px): 2 cards per row
 * - Tablet (768–1023px): 3 cards per row
 * - Laptop / Standard Desktop (1024–1535px): 4 cards per row (default)
 * - Big / Wide Desktop (1536px+): fluid 5+ cards per row
 */
export function RequestCards({
  all,
  shown,
  pending,
  stats,
  loading,
  canDecide,
  busy,
  source,
  setSource,
  status,
  setStatus,
  search,
  setSearch,
  picked,
  setPicked,
  employeeOptions,
  ticked,
  tickable,
  toggleTick,
  toggleAllTicks,
  onOpenRow,
  onDecide,
}: RequestsDesignProps) {
  const statusCounts = useMemo(
    () => ({
      pending: all.filter((r) => r.status === 'pending').length,
      approved: all.filter((r) => r.status === 'approved').length,
      rejected: all.filter((r) => r.status === 'rejected').length,
      all: all.length,
    }),
    [all],
  )

  const allTicked = tickable.length > 0 && tickable.every((r) => ticked.has(r.key))
  const hasActiveFilter = search !== '' || source !== 'all' || picked.length > 0 || status !== 'pending'

  const resetFilters = () => {
    setSearch('')
    setSource('all')
    setStatus('pending')
    setPicked([])
  }

  return (
    <div className="space-y-3.5">
      <KpiStrip stats={stats} loading={loading} />

      {/* Unified toolbar */}
      <div className="card space-y-2.5 p-2.5 sm:p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block flex-1 lg:max-w-xs xl:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search employee, request or details…"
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
            {canDecide && tickable.length > 0 && (
              <label className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-xl border border-line bg-bg px-2.5 text-xs font-semibold text-navy hover:border-primary-200 hover:bg-surface">
                <input
                  type="checkbox"
                  className="size-3.5 accent-primary"
                  checked={allTicked}
                  onChange={(e) => toggleAllTicks(e.target.checked)}
                />
                <span>Select all ({tickable.length})</span>
              </label>
            )}
            <StatusDropdown value={status} onChange={setStatus} counts={statusCounts} />
            <EmployeeFilter options={employeeOptions} value={picked} onChange={setPicked} />
          </div>
        </div>

        {/* Category pills */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1">
            {SOURCES.map((s) => {
              const count = pending.filter((r) => s.id === 'all' || r.source === s.id).length
              const active = source === s.id
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setSource(s.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                    active ? 'bg-primary text-white shadow-xs' : 'bg-bg text-ink hover:bg-primary-50 hover:text-primary',
                  )}
                >
                  <span>{s.label}</span>
                  {count > 0 && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums',
                        active ? 'bg-white/25 text-white' : 'bg-warning-50 text-warning',
                      )}
                    >
                      {count}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {hasActiveFilter && (
            <button type="button" onClick={resetFilters} className="text-xs font-semibold text-primary hover:underline">
              Reset filters
            </button>
          )}
        </div>
      </div>

      {/* Responsive Triage Card Grid */}
      {loading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="card overflow-hidden">
              <div className="flex items-center justify-between border-b border-line/70 px-3.5 py-2.5">
                <Skeleton className="h-4 w-28" />
                <Skeleton className="h-4 w-14 rounded-full" />
              </div>
              <div className="space-y-2.5 p-3.5">
                <div className="flex items-center gap-2">
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-3 w-full" />
                <Skeleton className="h-3 w-2/3" />
              </div>
              <div className="grid grid-cols-2 gap-2 border-t border-line bg-bg/70 px-3 py-2">
                <Skeleton className="h-7.5 w-full rounded-lg" />
                <Skeleton className="h-7.5 w-full rounded-lg" />
              </div>
            </div>
          ))}
        </div>
      ) : shown.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Inbox}
            title={status === 'pending' ? 'All caught up' : 'No matching requests'}
            description={status === 'pending' ? 'There are no pending requests waiting for your decision.' : 'Try adjusting your filters.'}
          />
          {hasActiveFilter && (
            <div className="pb-8 text-center">
              <Button variant="soft" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {shown.map((row) => {
            const Icon = row.icon
            const isPending = row.status === 'pending'
            const isTicked = ticked.has(row.key)
            return (
              <div
                key={row.key}
                onClick={() => onOpenRow(row)}
                className={cn(
                  'card card-hover group flex min-w-0 cursor-pointer flex-col overflow-hidden transition',
                  isTicked && 'border-primary ring-2 ring-primary-100',
                )}
              >
                {/* Top bar: checkbox + request type + status */}
                <div className="flex items-center justify-between gap-1.5 border-b border-line/70 px-2.5 py-2 xl:gap-2 xl:px-3.5 xl:py-2.5">
                  <div className="flex min-w-0 items-center gap-1.5 xl:gap-2">
                    {canDecide && isPending && (
                      <span onClick={(e) => e.stopPropagation()} className="flex shrink-0 items-center">
                        <input
                          type="checkbox"
                          className="size-3.5 accent-primary"
                          aria-label={`Select ${row.type} for ${row.employeeName}`}
                          checked={isTicked}
                          onChange={() => toggleTick(row.key)}
                        />
                      </span>
                    )}
                    <span className="flex size-6.5 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary xl:size-7">
                      <Icon className="size-3.5" />
                    </span>
                    <span className="truncate text-[12.5px] font-bold text-navy group-hover:text-primary xl:text-[13px]">{row.type}</span>
                  </div>
                  <div className="shrink-0">
                    <ApprovalBadge status={row.status} />
                  </div>
                </div>

                {/* Employee + Details */}
                <div className="flex flex-1 flex-col gap-2 p-2.5 xl:gap-2.5 xl:p-3.5">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar name={row.employeeName} className="size-7.5 shrink-0 text-[10.5px] xl:size-8 xl:text-[11px]" />
                      <div className="min-w-0">
                        <p className="truncate text-[12.5px] font-semibold text-navy xl:text-[13px]">{row.employeeName}</p>
                        <p className="truncate text-[10.5px] text-muted xl:text-[11px]">{row.department}</p>
                      </div>
                    </div>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[10.5px] font-medium text-muted xl:text-[11px]">
                      <Calendar className="size-3" />
                      {formatDate(row.sortDate, 'MMM d')}
                    </span>
                  </div>

                  <p className="line-clamp-2 text-[11.5px] leading-relaxed text-ink xl:text-xs">{row.summary}</p>

                  <div className="mt-auto flex items-center justify-between gap-1.5 pt-1">
                    <ImpactChip impact={row.impact} />
                    <span className="truncate text-[10.5px] font-medium text-muted xl:text-[11px]">
                      {row.request?.filedByHr ? 'Filed by HR' : 'From AZONE'}
                    </span>
                  </div>
                </div>

                {/* Action footer */}
                {isPending && canDecide ? (
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="grid grid-cols-2 gap-1.5 border-t border-line bg-bg/70 px-2.5 py-2 xl:gap-2 xl:px-3"
                  >
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDecide(row, 'rejected')}
                      className="inline-flex h-7.5 items-center justify-center gap-1 rounded-lg border border-danger/25 bg-surface text-[11.5px] font-semibold text-danger transition hover:border-danger hover:bg-danger hover:text-white disabled:opacity-50 xl:h-8 xl:gap-1.5 xl:text-xs"
                    >
                      <X className="size-3.5" /> Reject
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => onDecide(row, 'approved')}
                      className="inline-flex h-7.5 items-center justify-center gap-1 rounded-lg bg-primary text-[11.5px] font-semibold text-white shadow-xs transition hover:bg-primary-600 disabled:opacity-50 xl:h-8 xl:gap-1.5 xl:text-xs"
                    >
                      <Check className="size-3.5" /> Approve
                    </button>
                  </div>
                ) : (
                  <div className="flex items-center justify-between border-t border-line bg-bg/60 px-3 py-2 text-[11.5px] font-semibold text-primary xl:px-3.5 xl:text-xs">
                    <span>View details</span>
                    <ArrowRight className="hover-arrow size-3.5 transition-transform" />
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
