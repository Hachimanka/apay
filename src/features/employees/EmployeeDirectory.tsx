import { useMemo, useState, type ReactNode } from 'react'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  ArrowRight,
  ArrowUpDown,
  Briefcase,
  Building2,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleDot,
  Download,
  Search,
  Users,
  X,
} from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { EmploymentBadge } from '@/components/shared/StatusBadges'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Employee, EmploymentStatus } from '@/services/types'
import {
  defaultFilters,
  exportEmployeesCsv,
  filterAndSortEmployees,
  getDailyRateStr,
  getDepartments,
  type EmployeeFilters,
  type SortKey,
} from './shared'

type EmployeeDirectoryProps = {
  employees: Employee[]
  loading?: boolean
  onSelectEmployee: (employee: Employee) => void
}

const PAGE_SIZE = 20

const SORT_OPTIONS: { value: SortKey; label: string }[] = [
  { value: 'name_asc', label: 'Name A–Z' },
  { value: 'name_desc', label: 'Name Z–A' },
  { value: 'salary_desc', label: 'Highest pay' },
  { value: 'salary_asc', label: 'Lowest pay' },
  { value: 'dept_asc', label: 'Department' },
  { value: 'hire_desc', label: 'Newest hire' },
]

/**
 * Responsive HRIS Employee Directory Cards:
 * - Mobile (<640px): 1 card per row
 * - Small Tablet (640–767px): 2 cards per row
 * - Tablet (768–1023px): 3 cards per row
 * - Laptop & Standard Desktop (1024–1535px): 4 cards per row (default)
 * - Big / Wide / 2K / 4K Screens (1536px+): fluid auto-fill (5, 6, 7+ cards)
 */
export function EmployeeDirectory({ employees, loading, onSelectEmployee }: EmployeeDirectoryProps) {
  const [filters, setFilters] = useState<EmployeeFilters>(defaultFilters)
  const [page, setPage] = useState(0)

  const departments = useMemo(() => getDepartments(employees), [employees])
  const statusCounts = useMemo(() => {
    const counts = { active: 0, on_leave: 0, resigned: 0 }
    for (const e of employees) counts[e.status]++
    return counts
  }, [employees])

  const filtered = useMemo(() => filterAndSortEmployees(employees, filters), [employees, filters])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(
    () => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filtered, safePage],
  )

  const hasActiveFilter = filters.search !== '' || filters.department !== 'all' || filters.status !== 'all'

  const updateFilter = <K extends keyof EmployeeFilters>(key: K, value: EmployeeFilters[K]) => {
    setFilters((f) => ({ ...f, [key]: value }))
    setPage(0)
  }

  const resetFilters = () => {
    setFilters(defaultFilters)
    setPage(0)
  }

  const deptOptions: DropdownOption<string>[] = useMemo(
    () => [
      { value: 'all', label: 'All departments', count: employees.length },
      ...departments.map((d) => ({ value: d.name, label: d.name, count: d.count })),
    ],
    [departments, employees.length],
  )

  const statusOptions: DropdownOption<'all' | EmploymentStatus>[] = useMemo(
    () => [
      { value: 'all', label: 'All statuses', count: employees.length },
      { value: 'active', label: 'Active', count: statusCounts.active, dotClass: 'bg-success' },
      { value: 'on_leave', label: 'On leave', count: statusCounts.on_leave, dotClass: 'bg-warning' },
      { value: 'resigned', label: 'Resigned', count: statusCounts.resigned, dotClass: 'bg-muted' },
    ],
    [employees.length, statusCounts],
  )

  const activeDeptCount =
    filters.department === 'all' ? employees.length : (departments.find((d) => d.name === filters.department)?.count ?? 0)

  return (
    <div className="flex flex-1 flex-col gap-3.5">
      {/* Single-row toolbar: Search left, polished Department + Status + Sort dropdowns & Export right */}
      <div className="card p-2.5 sm:p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <label className="relative block flex-1 lg:max-w-xs xl:max-w-sm">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={filters.search}
              onChange={(e) => updateFilter('search', e.target.value)}
              placeholder="Search name, ID, position, email…"
              className="h-9 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:ring-3 focus:ring-primary-100 focus:outline-none sm:text-[13px]"
            />
            {filters.search && (
              <button
                type="button"
                onClick={() => updateFilter('search', '')}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
              >
                <X className="size-3.5" />
              </button>
            )}
          </label>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <FilterDropdown
              label="Department"
              value={filters.department}
              options={deptOptions}
              onChange={(v) => updateFilter('department', v)}
              icon={<Building2 className="size-3.5 shrink-0" />}
              active={filters.department !== 'all'}
              displayLabel={filters.department === 'all' ? 'All departments' : filters.department}
              badge={activeDeptCount}
              menuWidth="w-60"
            />

            <FilterDropdown
              label="Status"
              value={filters.status}
              options={statusOptions}
              onChange={(v) => updateFilter('status', v)}
              icon={
                filters.status === 'all' ? (
                  <CircleDot className="size-3.5 shrink-0" />
                ) : (
                  <span
                    className={cn(
                      'size-2 shrink-0 rounded-full',
                      filters.status === 'active' ? 'bg-success' : filters.status === 'on_leave' ? 'bg-warning' : 'bg-muted',
                    )}
                  />
                )
              }
              active={filters.status !== 'all'}
              displayLabel={statusOptions.find((o) => o.value === filters.status)?.label ?? 'All statuses'}
              menuWidth="w-48"
            />

            <FilterDropdown
              label="Sort by"
              value={filters.sort}
              options={SORT_OPTIONS}
              onChange={(v) => updateFilter('sort', v)}
              icon={<ArrowUpDown className="size-3.5 shrink-0" />}
              active={filters.sort !== 'name_asc'}
              displayLabel={SORT_OPTIONS.find((o) => o.value === filters.sort)?.label ?? 'Name A–Z'}
              menuWidth="w-44"
            />

            <Button variant="soft" size="sm" className="h-9 px-3 text-xs" onClick={() => exportEmployeesCsv(filtered)}>
              <Download className="size-3.5" /> Export
            </Button>
          </div>
        </div>

        {hasActiveFilter && (
          <div className="mt-2.5 flex items-center justify-between border-t border-line pt-2 text-xs text-muted">
            <span>
              Showing <strong className="text-navy">{filtered.length}</strong> of {employees.length} employees
            </span>
            <button type="button" onClick={resetFilters} className="font-semibold text-primary hover:underline">
              Reset filters
            </button>
          </div>
        )}
      </div>

      {/* Responsive Card Grid: 1 mobile · 2 sm · 3 md · 4 default laptop/desktop (lg–xl) · auto-fill 5+ on big screens (2xl+) */}
      {loading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} className="card overflow-hidden">
              <div className="space-y-3 p-3.5">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Skeleton className="h-3 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                </div>
              </div>
              <div className="flex justify-between border-t border-line bg-bg/60 px-3.5 py-2.5">
                <Skeleton className="h-4 w-16" />
                <Skeleton className="h-4 w-14" />
              </div>
            </div>
          ))}
        </div>
      ) : visible.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={Users}
            title="No matching employees"
            description={hasActiveFilter ? 'Try clearing or adjusting your search and filters.' : 'No employee records found yet.'}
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
          {visible.map((e) => (
            <button
              key={e.id}
              type="button"
              onClick={() => onSelectEmployee(e)}
              className="card card-hover group flex min-w-0 flex-col overflow-hidden text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
            >
              {/* Main identity + metadata */}
              <div className="flex flex-1 flex-col p-2.5 xl:p-3.5">
                <div className="flex items-start justify-between gap-1.5 xl:gap-2">
                  <div className="flex min-w-0 items-center gap-2 xl:gap-2.5">
                    <EmployeeAvatar employee={e} className="size-8 shrink-0 text-[11px] ring-2 xl:size-9 xl:text-xs" />
                    <div className="min-w-0">
                      <p className="truncate text-[12.5px] font-bold text-navy group-hover:text-primary xl:text-[13.5px]">{e.fullName}</p>
                      <p className="truncate text-[10px] font-medium text-muted xl:text-[11px]">{e.employeeNo}</p>
                    </div>
                  </div>
                  <div className="shrink-0">
                    <EmploymentBadge status={e.status} />
                  </div>
                </div>

                {/* Role & org details */}
                <div className="mt-2.5 space-y-1 text-[11px] xl:text-xs">
                  <div className="flex items-center gap-1.5 text-ink">
                    <Briefcase className="size-3 shrink-0 text-muted xl:size-3.5" />
                    <span className="truncate font-medium">{e.position}</span>
                  </div>
                  <div className="flex items-center justify-between gap-1.5 text-muted">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Building2 className="size-3 shrink-0 xl:size-3.5" />
                      <span className="truncate">{e.department}</span>
                    </span>
                    <span className="shrink-0 rounded-md bg-bg px-1.5 py-0.5 text-[9.5px] font-semibold text-ink xl:px-2 xl:text-[10.5px]">
                      {e.employmentType}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-[10px] text-muted xl:text-[11px]">
                    <Calendar className="size-3 shrink-0" />
                    <span className="truncate">Hired {formatDate(e.hireDate, 'MMM yyyy')}</span>
                  </div>
                </div>
              </div>

              {/* Dedicated payroll rate footer */}
              <div className="flex items-center justify-between gap-1.5 border-t border-line bg-bg/70 px-2.5 py-2 xl:px-3.5 xl:py-2.5">
                <div className="min-w-0">
                  <p className="text-[9px] font-semibold tracking-wider text-muted uppercase xl:text-[9.5px]">Monthly Basic</p>
                  <p className="truncate text-[12px] font-bold text-navy tabular-nums xl:text-[13.5px]">{formatPeso(e.monthlyBasic)}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="text-[9px] font-semibold tracking-wider text-muted uppercase xl:text-[9.5px]">Daily Rate</p>
                  <p className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-ink tabular-nums xl:gap-1 xl:text-xs">
                    {formatPeso(getDailyRateStr(e.monthlyBasic))}
                    <ArrowRight className="hover-arrow size-3 text-muted transition-transform xl:size-3.5" />
                  </p>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Minimal centered pagination (20 per page, no outer card) */}
      {!loading && filtered.length > 0 && (
        <nav aria-label="Pagination" className="mt-auto flex flex-col items-center gap-2 pt-4">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              disabled={safePage === 0}
              className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy shadow-2xs transition hover:border-primary-200 hover:bg-primary-50 hover:text-primary disabled:pointer-events-none disabled:opacity-40"
              aria-label="Previous page"
            >
              <ChevronLeft className="size-3.5" />
              <span>Prev</span>
            </button>

            <div className="flex items-center gap-1">
              {getPageNumbers(safePage, totalPages).map((item, idx) =>
                item === 'ellipsis' ? (
                  <span key={`e-${idx}`} className="px-1 text-xs text-muted">
                    …
                  </span>
                ) : (
                  <button
                    key={item}
                    type="button"
                    onClick={() => setPage(item)}
                    aria-current={item === safePage ? 'page' : undefined}
                    className={cn(
                      'inline-flex size-8.5 items-center justify-center rounded-xl text-xs font-semibold tabular-nums transition',
                      item === safePage
                        ? 'bg-primary text-white shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-primary)_65%,transparent)]'
                        : 'border border-transparent text-ink hover:border-primary-200 hover:bg-surface hover:text-primary',
                    )}
                  >
                    {item + 1}
                  </button>
                ),
              )}
            </div>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              disabled={safePage >= totalPages - 1}
              className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy shadow-2xs transition hover:border-primary-200 hover:bg-primary-50 hover:text-primary disabled:pointer-events-none disabled:opacity-40"
              aria-label="Next page"
            >
              <span>Next</span>
              <ChevronRight className="size-3.5" />
            </button>
          </div>

          <p className="text-[11.5px] text-muted tabular-nums">
            Showing <strong className="font-semibold text-navy">{safePage * PAGE_SIZE + 1}–{Math.min((safePage + 1) * PAGE_SIZE, filtered.length)}</strong> of{' '}
            <strong className="font-semibold text-navy">{filtered.length}</strong>
          </p>
        </nav>
      )}
    </div>
  )
}

type DropdownOption<T extends string> = {
  value: T
  label: string
  count?: number
  dotClass?: string
}

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i)
  const pages: (number | 'ellipsis')[] = [0]
  const start = Math.max(1, current - 1)
  const end = Math.min(total - 2, current + 1)
  if (start > 1) pages.push('ellipsis')
  for (let i = start; i <= end; i++) pages.push(i)
  if (end < total - 2) pages.push('ellipsis')
  pages.push(total - 1)
  return pages
}

function FilterDropdown<T extends string>({
  label,
  value,
  options,
  onChange,
  icon,
  active,
  displayLabel,
  badge,
  menuWidth = 'w-52',
}: {
  label: string
  value: T
  options: DropdownOption<T>[]
  onChange: (value: T) => void
  icon: ReactNode
  active?: boolean
  displayLabel: string
  badge?: number
  menuWidth?: string
}) {
  return (
    <DM.Root>
      <DM.Trigger
        aria-label={label}
        className={cn(
          'group inline-flex h-9 max-w-[210px] items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-3 focus-visible:ring-primary-100',
          active
            ? 'border-primary/40 bg-primary-50 text-primary hover:border-primary'
            : 'border-line bg-bg text-navy hover:border-primary-200 hover:bg-surface',
        )}
      >
        <span className={cn(active ? 'text-primary' : 'text-muted group-hover:text-primary')}>{icon}</span>
        <span className="truncate">{displayLabel}</span>
        {badge !== undefined && (
          <span
            className={cn(
              'shrink-0 rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums',
              active ? 'bg-primary text-white' : 'bg-surface text-muted ring-1 ring-line',
            )}
          >
            {badge}
          </span>
        )}
        <ChevronDown className="size-3.5 shrink-0 text-muted transition-transform duration-200 group-data-[state=open]:rotate-180" />
      </DM.Trigger>

      <DM.Portal>
        <DM.Content
          align="end"
          sideOffset={6}
          className={cn(
            'z-50 max-h-72 overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-float',
            menuWidth,
          )}
        >
          <DM.Label className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">{label}</DM.Label>
          <DM.Separator className="my-1 h-px bg-line" />
          {options.map((opt) => {
            const selected = opt.value === value
            return (
              <DM.Item
                key={opt.value}
                onSelect={() => onChange(opt.value)}
                className={cn(
                  'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium outline-none transition-colors',
                  selected
                    ? 'bg-primary-50 font-semibold text-primary'
                    : 'text-ink data-highlighted:bg-primary-50/70 data-highlighted:text-primary',
                )}
              >
                <span className="flex min-w-0 items-center gap-2">
                  {opt.dotClass && <span className={cn('size-2 shrink-0 rounded-full', opt.dotClass)} />}
                  <span className="truncate">{opt.label}</span>
                </span>
                <span className="flex shrink-0 items-center gap-1.5">
                  {opt.count !== undefined && (
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums',
                        selected ? 'bg-primary text-white' : 'bg-bg text-muted',
                      )}
                    >
                      {opt.count}
                    </span>
                  )}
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
