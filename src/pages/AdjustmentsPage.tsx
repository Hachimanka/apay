import { useMemo, useState } from 'react'
import * as DropdownMenu from '@radix-ui/react-dropdown-menu'
import * as RD from '@radix-ui/react-dialog'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import {
  ArrowDownCircle,
  ArrowUpCircle,
  Check,
  ChevronDown,
  Download,
  Filter,
  HandCoins,
  LayoutGrid,
  List,
  PauseCircle,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Field'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { EmployeePicker } from '@/components/shared/EmployeePicker'
import { LoanLedger, loanTypeLabels } from '@/features/loans/LoanLedger'
import { useAdjustments, useEmployees, useSaveAdjustment } from '@/services/queries'
import type { Adjustment, AdjustmentCategory, LoanType } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { downloadCsv } from '@/lib/csv'
import { formatPeso } from '@/lib/format'
import { sum } from '@/lib/payroll'
import { cn } from '@/lib/cn'

const categoryLabel: Record<AdjustmentCategory, string> = {
  de_minimis: 'De minimis (non-taxable)',
  taxable: 'Taxable allowance',
  loan: 'Loan',
  other: 'Other deduction',
}

const shortCategoryLabel: Record<AdjustmentCategory, string> = {
  de_minimis: 'De minimis',
  taxable: 'Taxable',
  loan: 'Loan',
  other: 'Other deduction',
}

type TabFilter = 'all' | 'allowance' | 'deduction' | 'loans'
type StatusFilter = 'all' | 'active' | 'inactive'
type ViewMode = 'cards' | 'table'

const PAGE_SIZE = 20

const statusOptions: { value: StatusFilter; label: string; dot: string }[] = [
  { value: 'all', label: 'All statuses', dot: 'bg-slate-400' },
  { value: 'active', label: 'Active only', dot: 'bg-emerald-500' },
  { value: 'inactive', label: 'Paused only', dot: 'bg-amber-500' },
]

export function AdjustmentsPage() {
  const { data, isLoading } = useAdjustments()
  const save = useSaveAdjustment()
  const role = useAuth((s) => s.session?.user.role)
  const canManage = can(role, 'adjustments.manage')

  const [tab, setTab] = useState<TabFilter>('all')
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [search, setSearch] = useState('')
  const [view, setView] = useState<ViewMode>('cards')
  const [page, setPage] = useState(0)
  const [open, setOpen] = useState(false)

  const items = data ?? []

  // Live KPI metrics
  const stats = useMemo(() => {
    const activeAllowances = items.filter((a) => a.kind === 'allowance' && a.active)
    const activeDeductions = items.filter((a) => a.kind === 'deduction' && a.active)
    const activeLoans = items.filter((a) => a.category === 'loan' && a.active)
    const paused = items.filter((a) => !a.active)
    return {
      allowanceCount: activeAllowances.length,
      allowanceTotal: sum(activeAllowances.map((a) => a.amount)),
      deductionCount: activeDeductions.length,
      deductionTotal: sum(activeDeductions.map((a) => a.amount)),
      loanCount: activeLoans.length,
      loanBalance: sum(activeLoans.map((a) => a.balance ?? '0')),
      pausedCount: paused.length,
      allAllowances: items.filter((a) => a.kind === 'allowance').length,
      allDeductions: items.filter((a) => a.kind === 'deduction').length,
      allLoans: items.filter((a) => a.category === 'loan').length,
    }
  }, [items])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return items.filter((a) => {
      if (tab === 'allowance' && a.kind !== 'allowance') return false
      if (tab === 'deduction' && a.kind !== 'deduction') return false
      if (tab === 'loans' && a.category !== 'loan') return false
      if (statusFilter === 'active' && !a.active) return false
      if (statusFilter === 'inactive' && a.active) return false
      if (!q) return true
      return `${a.employeeName} ${a.name} ${categoryLabel[a.category]}`.toLowerCase().includes(q)
    })
  }, [items, tab, statusFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const hasFilters = search.trim() !== '' || statusFilter !== 'all' || tab !== 'all'

  const toggleActive = (a: Adjustment) => {
    if (!canManage) return
    save.mutate({ ...a, active: !a.active })
  }

  const exportCsv = () => {
    if (!filtered.length) return
    downloadCsv(
      'allowances-deductions.csv',
      filtered.map((a) => ({
        Employee: a.employeeName,
        Item: a.name,
        Kind: a.kind,
        Category: categoryLabel[a.category],
        'Per Cut-off': a.amount,
        Balance: a.balance ?? '',
        Status: a.active ? 'Active' : 'Paused',
      })),
    )
  }

  const tabs: { key: TabFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: items.length },
    { key: 'allowance', label: 'Allowances', count: stats.allAllowances },
    { key: 'deduction', label: 'Deductions', count: stats.allDeductions },
    { key: 'loans', label: 'Loan ledger', count: stats.allLoans },
  ]

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Payroll</p>
          <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy sm:text-[26px]">Allowances & Deductions</h1>
          <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
            Recurring earnings, loans and other deductions applied automatically on every cut-off.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {filtered.length > 0 && tab !== 'loans' && (
            <Button variant="outline" size="sm" className="h-9 px-3 text-xs" onClick={exportCsv}>
              <Download className="size-3.5" /> Export CSV
            </Button>
          )}
          {canManage && (
            <Button size="sm" className="h-9 px-3.5 text-xs" onClick={() => setOpen(true)}>
              <Plus className="size-3.5" /> Add item
            </Button>
          )}
        </div>
      </div>

      {/* Interactive 4-Stat Hairline KPI Strip */}
      {isLoading ? (
        <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="space-y-2 p-4">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-6 w-28" />
              <Skeleton className="h-3 w-20" />
            </div>
          ))}
        </div>
      ) : (
        <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
          <button
            type="button"
            onClick={() => {
              setTab(tab === 'allowance' ? 'all' : 'allowance')
              setStatusFilter('active')
              setPage(0)
            }}
            className={cn(
              'p-4 text-left transition hover:bg-primary-50/30',
              tab === 'allowance' && 'bg-primary-50/50',
            )}
          >
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <ArrowUpCircle className="size-3.5 text-success" /> Active allowances
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {formatPeso(stats.allowanceTotal)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted tabular-nums">
              {stats.allowanceCount} recurring / cut-off
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab(tab === 'deduction' ? 'all' : 'deduction')
              setStatusFilter('active')
              setPage(0)
            }}
            className={cn(
              'p-4 text-left transition hover:bg-primary-50/30',
              tab === 'deduction' && 'bg-primary-50/50',
            )}
          >
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <ArrowDownCircle className="size-3.5 text-danger" /> Active deductions
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {formatPeso(stats.deductionTotal)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted tabular-nums">
              {stats.deductionCount} recurring / cut-off
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab(tab === 'loans' ? 'all' : 'loans')
              setPage(0)
            }}
            className={cn(
              'p-4 text-left transition hover:bg-primary-50/30',
              tab === 'loans' && 'bg-primary-50/50',
            )}
          >
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <HandCoins className="size-3.5 text-primary" /> Outstanding loans
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-primary tabular-nums">
              {formatPeso(stats.loanBalance)}
            </p>
            <p className="mt-0.5 text-[11px] text-muted tabular-nums">
              {stats.loanCount} active loan{stats.loanCount === 1 ? '' : 's'}
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setTab('all')
              setStatusFilter(statusFilter === 'inactive' ? 'all' : 'inactive')
              setPage(0)
            }}
            className={cn(
              'p-4 text-left transition hover:bg-primary-50/30',
              statusFilter === 'inactive' && 'bg-primary-50/50',
            )}
          >
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <PauseCircle className="size-3.5 text-warning" /> Paused items
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{stats.pausedCount}</p>
            <p className="mt-0.5 text-[11px] text-muted">Excluded from next run</p>
          </button>
        </div>
      )}

      {/* Unified Tabs + Search + Status Filter + View Toggle */}
      <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between">
        {/* Segmented tabs */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-surface p-1">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              onClick={() => {
                setTab(t.key)
                setPage(0)
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition',
                tab === t.key ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
              )}
            >
              <span>{t.label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.5 text-[10px] font-bold tabular-nums',
                  tab === t.key ? 'bg-white/20 text-white' : 'bg-bg text-muted',
                )}
              >
                {t.count}
              </span>
            </button>
          ))}
        </div>

        {/* Search + Status + View switcher */}
        <div className="flex flex-1 flex-wrap items-center gap-2 xl:justify-end">
          <div className="relative min-w-52 flex-1 sm:max-w-xs">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              placeholder="Search employee or item…"
              className="h-9.5 w-full rounded-xl border border-line bg-surface pr-8 pl-9 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15 sm:text-[13px]"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setPage(0)
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-0.5 text-muted hover:bg-bg hover:text-navy"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>

          {/* Status Dropdown */}
          <DropdownMenu.Root>
            <DropdownMenu.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex h-9.5 items-center gap-2 rounded-xl border bg-surface px-3 text-xs font-medium transition outline-none',
                  statusFilter !== 'all'
                    ? 'border-primary/40 bg-primary-50/40 text-primary'
                    : 'border-line text-ink hover:border-primary/40',
                )}
              >
                <Filter className="size-3.5 shrink-0 text-muted" />
                <span>{statusOptions.find((o) => o.value === statusFilter)?.label}</span>
                <ChevronDown className="size-3.5 shrink-0 text-muted" />
              </button>
            </DropdownMenu.Trigger>
            <DropdownMenu.Portal>
              <DropdownMenu.Content
                align="end"
                sideOffset={6}
                className="z-50 min-w-44 overflow-hidden rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                {statusOptions.map((opt) => (
                  <DropdownMenu.Item
                    key={opt.value}
                    onSelect={() => {
                      setStatusFilter(opt.value)
                      setPage(0)
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs outline-none transition',
                      statusFilter === opt.value ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', opt.dot)} />
                      {opt.label}
                    </span>
                    {statusFilter === opt.value && <Check className="size-3.5 text-primary" />}
                  </DropdownMenu.Item>
                ))}
              </DropdownMenu.Content>
            </DropdownMenu.Portal>
          </DropdownMenu.Root>

          {/* Cards / Table toggle (hidden on Loan Ledger tab which has its own expandable ledger cards) */}
          {tab !== 'loans' && (
            <div className="inline-flex h-9.5 items-center rounded-xl border border-line bg-surface p-0.5">
              <button
                type="button"
                onClick={() => setView('cards')}
                aria-pressed={view === 'cards'}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  view === 'cards' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                )}
              >
                <LayoutGrid className="size-3.5" /> Cards
              </button>
              <button
                type="button"
                onClick={() => setView('table')}
                aria-pressed={view === 'table'}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  view === 'table' ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                )}
              >
                <List className="size-3.5" /> Table
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Main Content */}
      {tab === 'loans' ? (
        <div className="space-y-3">
          <div className="flex items-center gap-2 rounded-xl border border-primary/15 bg-primary-50/45 px-3.5 py-2.5 text-xs text-ink">
            <HandCoins className="size-4 shrink-0 text-primary" />
            <span>
              Loan ledger tracks amount borrowed, remaining balance, and every payment deducted automatically from released payslips.
            </span>
          </div>
          <LoanLedger search={search} statusFilter={statusFilter} />
        </div>
      ) : isLoading ? (
        view === 'cards' ? (
          <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="card space-y-3 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <Skeleton className="size-9 rounded-full" />
                    <div className="space-y-1.5">
                      <Skeleton className="h-3.5 w-28" />
                      <Skeleton className="h-3 w-20" />
                    </div>
                  </div>
                  <Skeleton className="h-5 w-9 rounded-full" />
                </div>
                <Skeleton className="h-5 w-32 rounded-full" />
                <Skeleton className="h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : (
          <div className="card space-y-2.5 p-4">
            {Array.from({ length: 8 }, (_, i) => (
              <Skeleton key={i} className="h-11 w-full" />
            ))}
          </div>
        )
      ) : !filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={Sparkles}
            title={items.length ? 'No matching items' : 'No allowances or deductions yet'}
            description={
              items.length
                ? 'Try clearing your search or changing the active tab and status filter.'
                : 'Add recurring allowances, loans, or deductions with the “Add item” button.'
            }
          />
          {hasFilters ? (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                setTab('all')
                setStatusFilter('all')
                setSearch('')
                setPage(0)
              }}
            >
              Reset filters
            </Button>
          ) : (
            canManage && (
              <Button size="sm" className="mt-2" onClick={() => setOpen(true)}>
                <Plus className="size-3.5" /> Add first item
              </Button>
            )
          )}
        </div>
      ) : view === 'cards' ? (
        /* 4-per-row responsive cards (5+ fluid on 2xl big screens) */
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {visible.map((a) => (
            <AdjustmentCard key={a.id} item={a} canManage={canManage} onToggle={() => toggleActive(a)} />
          ))}
        </div>
      ) : (
        /* Zero-clip Table View (desktop table + mobile rows) */
        <div className="card overflow-hidden">
          <div className="hidden md:block">
            <table className="w-full table-fixed border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[11px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[24%] py-3 pr-3 pl-4">Employee</th>
                  <th className="w-[18%] px-3 py-3">Item</th>
                  <th className="w-[12%] px-3 py-3">Kind</th>
                  <th className="w-[18%] px-3 py-3">Category</th>
                  <th className="w-[11%] px-3 py-3 text-right">Per cut-off</th>
                  <th className="w-[10%] px-3 py-3 text-right">Balance</th>
                  <th className="w-[7%] py-3 pr-4 pl-2 text-right">Active</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {visible.map((a) => (
                  <tr key={a.id} className={cn('transition hover:bg-primary-50/30', !a.active && 'opacity-65')}>
                    <td className="py-3 pr-3 pl-4">
                      <div className="flex min-w-0 items-center gap-2.5">
                        <Avatar name={a.employeeName} className="size-8 shrink-0 text-[11px]" />
                        <span className="truncate font-semibold text-navy">{a.employeeName}</span>
                      </div>
                    </td>
                    <td className="truncate px-3 py-3 font-medium text-ink">{a.name}</td>
                    <td className="px-3 py-3">
                      <Badge size="sm" tone={a.kind === 'allowance' ? 'success' : 'danger'}>
                        {a.kind}
                      </Badge>
                    </td>
                    <td className="truncate px-3 py-3 text-muted">{categoryLabel[a.category]}</td>
                    <td
                      className={cn(
                        'px-3 py-3 text-right font-semibold tabular-nums',
                        a.kind === 'allowance' ? 'text-navy' : 'text-danger',
                      )}
                    >
                      {a.kind === 'allowance' ? '+' : '−'}
                      {formatPeso(a.amount)}
                    </td>
                    <td className="px-3 py-3 text-right text-muted tabular-nums">{a.balance ? formatPeso(a.balance) : '—'}</td>
                    <td className="py-3 pr-4 pl-2 text-right">
                      <ActiveSwitch checked={a.active} disabled={!canManage} onClick={() => toggleActive(a)} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* Mobile rows: zero sideways scrolling */}
          <ul className="divide-y divide-line md:hidden">
            {visible.map((a) => (
              <li key={a.id} className={cn('flex items-center justify-between gap-3 p-3.5', !a.active && 'opacity-65')}>
                <div className="flex min-w-0 items-center gap-2.5">
                  <Avatar name={a.employeeName} className="size-9 shrink-0 text-xs" />
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-semibold text-navy">{a.employeeName}</p>
                    <p className="truncate text-xs text-ink">{a.name}</p>
                    <div className="mt-1 flex items-center gap-1.5">
                      <Badge size="sm" tone={a.kind === 'allowance' ? 'success' : 'danger'}>
                        {a.kind}
                      </Badge>
                      <span className="truncate text-[11px] text-muted">{shortCategoryLabel[a.category]}</span>
                    </div>
                  </div>
                </div>
                <div className="flex shrink-0 flex-col items-end gap-1.5">
                  <span
                    className={cn(
                      'text-[13px] font-bold tabular-nums',
                      a.kind === 'allowance' ? 'text-navy' : 'text-danger',
                    )}
                  >
                    {a.kind === 'allowance' ? '+' : '−'}
                    {formatPeso(a.amount)}
                  </span>
                  <ActiveSwitch checked={a.active} disabled={!canManage} onClick={() => toggleActive(a)} />
                </div>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Shared Centered Pagination (20 per page) */}
      {tab !== 'loans' && !isLoading && (
        <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />
      )}

      {open && <AdjustmentDialog onClose={() => setOpen(false)} />}
    </div>
  )
}

function AdjustmentCard({
  item: a,
  canManage,
  onToggle,
}: {
  item: Adjustment
  canManage: boolean
  onToggle: () => void
}) {
  const isAllowance = a.kind === 'allowance'

  return (
    <div
      className={cn(
        'flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 shadow-card transition hover:border-primary/35',
        !a.active && 'opacity-65',
      )}
    >
      <div>
        {/* Top row: Employee + Active switch */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={a.employeeName} className="size-9 shrink-0 text-xs" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold text-navy">{a.employeeName}</p>
              <p className="truncate text-xs font-medium text-ink">{a.name}</p>
            </div>
          </div>
          <ActiveSwitch checked={a.active} disabled={!canManage} onClick={onToggle} />
        </div>

        {/* Badges */}
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <Badge size="sm" tone={isAllowance ? 'success' : 'danger'}>
            {a.kind}
          </Badge>
          <span className="truncate rounded-lg bg-bg px-2 py-0.5 text-[11px] font-medium text-muted">
            {shortCategoryLabel[a.category]}
          </span>
          {!a.active && (
            <span className="rounded-lg bg-warning-50 px-2 py-0.5 text-[10.5px] font-semibold text-warning">Paused</span>
          )}
        </div>
      </div>

      {/* Bottom hairline metrics */}
      <div className="mt-3.5 flex items-center justify-between gap-2 rounded-xl bg-bg/70 px-3 py-2">
        <div>
          <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Per cut-off</p>
          <p className={cn('text-sm font-extrabold tabular-nums', isAllowance ? 'text-navy' : 'text-danger')}>
            {isAllowance ? '+' : '−'}
            {formatPeso(a.amount)}
          </p>
        </div>
        {a.balance && (
          <div className="text-right">
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Balance</p>
            <p className="text-xs font-bold text-primary tabular-nums">{formatPeso(a.balance)}</p>
          </div>
        )}
      </div>
    </div>
  )
}

function ActiveSwitch({ checked, disabled, onClick }: { checked: boolean; disabled: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={checked ? 'Deactivate recurring item' : 'Activate recurring item'}
      disabled={disabled}
      onClick={onClick}
      className={cn(
        'relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition disabled:opacity-45',
        checked ? 'bg-primary' : 'bg-line',
      )}
    >
      <span
        className={cn(
          'inline-block size-4 translate-x-0.5 rounded-full bg-white shadow transition-transform',
          checked && 'translate-x-4.5',
        )}
      />
    </button>
  )
}

const schema = z.object({
  employeeId: z.string().min(1, 'Choose an employee'),
  kind: z.enum(['allowance', 'deduction']),
  category: z.enum(['de_minimis', 'taxable', 'loan', 'other']),
  name: z.string().trim().min(2, 'Enter a clear item name'),
  amount: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Enter an amount like 1000 or 1000.50'),
  balance: z
    .string()
    .regex(/^(\d+(\.\d{1,2})?)?$/, 'Enter an amount like 15000')
    .optional(),
  loanType: z.enum(['sss', 'pagibig', 'company', 'cash_advance', 'other']).optional(),
  principal: z
    .string()
    .regex(/^(\d+(\.\d{1,2})?)?$/, 'Enter an amount like 20000')
    .optional(),
  startDate: z.string().optional(),
})

type FormValues = z.infer<typeof schema>

function AdjustmentDialog({ onClose }: { onClose: () => void }) {
  const employees = useEmployees()
  const save = useSaveAdjustment()

  const activeEmployees = useMemo(
    () => (employees.data ?? []).filter((e) => e.status !== 'resigned').sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employees.data],
  )

  const {
    register,
    handleSubmit,
    watch,
    setValue,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: { kind: 'allowance', category: 'de_minimis', employeeId: '', loanType: 'company' },
  })

  const employeeId = watch('employeeId')
  const kind = watch('kind')
  const category = watch('category')
  const loan = category === 'loan'

  const setKind = (nextKind: 'allowance' | 'deduction') => {
    setValue('kind', nextKind, { shouldValidate: true })
    setValue('category', nextKind === 'allowance' ? 'de_minimis' : 'loan', { shouldValidate: true })
  }

  const categoriesForKind: AdjustmentCategory[] = kind === 'allowance' ? ['de_minimis', 'taxable'] : ['loan', 'other']

  const onSubmit = handleSubmit(async (v) => {
    const peso = (x?: string) => (x ? Number(x).toFixed(2) : undefined)
    await save.mutateAsync({
      ...v,
      amount: Number(v.amount).toFixed(2),
      balance: peso(v.balance || (loan ? v.principal : undefined)),
      loanType: loan ? (v.loanType ?? 'company') : undefined,
      principal: loan ? peso(v.principal) : undefined,
      startDate: loan && v.startDate ? v.startDate : undefined,
      active: true,
    })
    onClose()
  })

  return (
    <RD.Root open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content
          onPointerDownOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest('[data-employee-picker-menu]')) e.preventDefault()
          }}
          onFocusOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest('[data-employee-picker-menu]')) e.preventDefault()
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl"
        >
          {/* Pinned Header */}
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 py-4 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <HandCoins className="size-5" />
              </span>
              <div>
                <RD.Title className="text-base font-bold text-navy sm:text-lg">Add recurring allowance or deduction</RD.Title>
                <RD.Description className="mt-0.5 text-xs text-muted">
                  Applied automatically on every payroll cut-off until paused or paid off.
                </RD.Description>
              </div>
            </div>
            <RD.Close
              aria-label="Close"
              className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy"
            >
              <X className="size-5" />
            </RD.Close>
          </div>

          {/* Scrollable Form Body */}
          <form id="adjustment-form" onSubmit={onSubmit} className="flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
            {/* Employee Picker */}
            <Field label="Employee" error={errors.employeeId?.message}>
              <EmployeePicker
                employees={activeEmployees}
                value={employeeId}
                onChange={(id) => setValue('employeeId', id, { shouldValidate: true })}
              />
            </Field>

            {/* Visual Kind Selector */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-navy">Type</p>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => setKind('allowance')}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border p-3 text-left transition',
                    kind === 'allowance'
                      ? 'border-success bg-success-50/50 ring-2 ring-success/20'
                      : 'border-line bg-surface hover:border-primary/40',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl',
                      kind === 'allowance' ? 'bg-success text-white' : 'bg-bg text-muted',
                    )}
                  >
                    <ArrowUpCircle className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-navy">Allowance</p>
                    <p className="truncate text-[11px] text-muted">Adds to cut-off pay</p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setKind('deduction')}
                  className={cn(
                    'flex items-center gap-3 rounded-2xl border p-3 text-left transition',
                    kind === 'deduction'
                      ? 'border-danger bg-danger-50/50 ring-2 ring-danger/20'
                      : 'border-line bg-surface hover:border-primary/40',
                  )}
                >
                  <span
                    className={cn(
                      'flex size-9 shrink-0 items-center justify-center rounded-xl',
                      kind === 'deduction' ? 'bg-danger text-white' : 'bg-bg text-muted',
                    )}
                  >
                    <ArrowDownCircle className="size-4" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-navy">Deduction</p>
                    <p className="truncate text-[11px] text-muted">Loans or recurring cut</p>
                  </div>
                </button>
              </div>
            </div>

            {/* Category Pills */}
            <div>
              <p className="mb-1.5 text-xs font-semibold text-navy">Category</p>
              <div className="grid grid-cols-2 gap-2">
                {categoriesForKind.map((c) => (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setValue('category', c, { shouldValidate: true })}
                    className={cn(
                      'rounded-xl border px-3 py-2 text-left text-xs font-semibold transition',
                      category === c
                        ? 'border-primary bg-primary-50 text-primary'
                        : 'border-line bg-surface text-ink hover:border-primary/40',
                    )}
                  >
                    {categoryLabel[c]}
                  </button>
                ))}
              </div>
            </div>

            {/* Item Name & Amounts */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <Field label="Item name" error={errors.name?.message}>
                  <Input
                    placeholder={kind === 'allowance' ? 'e.g. Rice Subsidy, Meal Allowance' : 'e.g. SSS Salary Loan, Cash Advance'}
                    {...register('name')}
                  />
                </Field>
              </div>

              <Field label="Amount per cut-off (₱)" error={errors.amount?.message}>
                <Input inputMode="decimal" placeholder="e.g. 1000" {...register('amount')} />
              </Field>

              {kind === 'deduction' && (
                <Field label={loan ? 'Remaining balance (₱)' : 'Total balance (₱)'} error={errors.balance?.message}>
                  <Input inputMode="decimal" placeholder={loan ? 'Blank = amount borrowed' : 'Optional'} {...register('balance')} />
                </Field>
              )}
            </div>

            {/* Conditional Loan Details Section */}
            {loan && (
              <div className="space-y-3 rounded-2xl border border-line bg-bg/50 p-4">
                <p className="flex items-center gap-1.5 text-xs font-bold text-navy">
                  <HandCoins className="size-3.5 text-primary" /> Loan ledger details
                </p>
                <div className="grid gap-3 sm:grid-cols-3">
                  <Field label="Loan type">
                    <Select {...register('loanType')}>
                      {(Object.keys(loanTypeLabels) as LoanType[]).map((t) => (
                        <option key={t} value={t}>
                          {loanTypeLabels[t]}
                        </option>
                      ))}
                    </Select>
                  </Field>
                  <Field label="Amount borrowed (₱)" error={errors.principal?.message}>
                    <Input inputMode="decimal" placeholder="e.g. 20000" {...register('principal')} />
                  </Field>
                  <Field label="Deductions start">
                    <Input type="date" {...register('startDate')} />
                  </Field>
                </div>
              </div>
            )}

            {save.error && (
              <p className="rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{save.error.message}</p>
            )}
          </form>

          {/* Pinned Footer */}
          <div className="flex items-center justify-end gap-2 border-t border-line bg-bg/40 px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
            <Button type="button" variant="outline" size="sm" onClick={onClose} disabled={save.isPending}>
              Cancel
            </Button>
            <Button type="submit" form="adjustment-form" size="sm" disabled={save.isPending}>
              {save.isPending ? 'Saving…' : 'Save item'}
            </Button>
          </div>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
