import { useMemo, useState } from 'react'
import { ChevronDown, HandCoins } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { useLoans } from '@/services/queries'
import type { Loan, LoanType } from '@/services/types'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'

export const loanTypeLabels: Record<LoanType, string> = {
  sss: 'SSS Loan',
  pagibig: 'Pag-IBIG Loan',
  company: 'Company Loan',
  cash_advance: 'Cash Advance',
  other: 'Other Loan',
}

/** How much of the loan is paid, 0–100 (null when the amount borrowed isn't recorded) */
export function paidPercent(l: Pick<Loan, 'principal' | 'balance'>) {
  const p = Number(l.principal ?? 0)
  if (!p) return null
  return Math.min(100, Math.max(0, Math.round(((p - Number(l.balance ?? 0)) / p) * 100)))
}

/**
 * Loan ledger (checklist #37): every loan with its amount borrowed, balance and the payments deducted on released payslips.
 * Pass `employeeId` for one employee (employee page), or leave it out for everyone.
 */
export function LoanLedger({
  employeeId,
  search = '',
  statusFilter = 'all',
  className,
}: {
  employeeId?: string
  search?: string
  statusFilter?: 'all' | 'active' | 'inactive'
  className?: string
}) {
  const { data, isLoading } = useLoans(employeeId)
  const [open, setOpen] = useState<string | null>(null)

  const loans = useMemo(() => {
    const q = search.trim().toLowerCase()
    return (data ?? []).filter((l) => {
      if (statusFilter === 'active' && !l.active) return false
      if (statusFilter === 'inactive' && l.active) return false
      if (!q) return true
      return `${l.employeeName} ${l.name} ${l.typeLabel}`.toLowerCase().includes(q)
    })
  }, [data, search, statusFilter])

  if (isLoading) {
    return (
      <div className={cn('space-y-3', className)}>
        {Array.from({ length: 3 }, (_, i) => (
          <div key={i} className="card space-y-3 p-4">
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Skeleton className="size-9 rounded-full" />
                <div className="space-y-1.5">
                  <Skeleton className="h-4 w-44" />
                  <Skeleton className="h-3 w-32" />
                </div>
              </div>
              <Skeleton className="h-5 w-24" />
            </div>
            <Skeleton className="h-1.5 w-full rounded-full" />
          </div>
        ))}
      </div>
    )
  }

  if (!loans.length) {
    return (
      <div className={cn('card p-6', className)}>
        <EmptyState
          icon={HandCoins}
          title={data?.length ? 'No matching loans' : 'No loans recorded'}
          description={
            data?.length
              ? 'Try clearing your search or status filter.'
              : 'Add a loan using “Add item” with Kind set to Deduction and Category set to Loan.'
          }
        />
      </div>
    )
  }

  return (
    <div className={cn('space-y-3', className)}>
      {loans.map((l) => {
        const pct = paidPercent(l)
        const expanded = open === l.id
        return (
          <div key={l.id} className={cn('card overflow-hidden transition', !l.active && 'opacity-80')}>
            <button
              type="button"
              onClick={() => setOpen(expanded ? null : l.id)}
              aria-expanded={expanded}
              className="w-full p-4 text-left transition hover:bg-primary-50/25"
            >
              <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                {/* Identity */}
                <div className="flex min-w-0 items-center gap-3">
                  {!employeeId && <Avatar name={l.employeeName} className="size-9 shrink-0 text-xs" />}
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="truncate text-[13.5px] font-bold text-navy">{l.name}</span>
                      <Badge size="sm" tone={l.active ? 'primary' : 'neutral'}>
                        {l.active ? l.typeLabel : 'Paid off / stopped'}
                      </Badge>
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">
                      {!employeeId && <span className="font-medium text-ink">{l.employeeName} · </span>}
                      {l.startDate ? `Started ${formatDate(l.startDate)}` : 'Start date not recorded'}
                      {` · ${l.payments.length} payment${l.payments.length === 1 ? '' : 's'}`}
                    </p>
                  </div>
                </div>

                {/* 4-stat hairline figures + chevron */}
                <div className="flex items-center justify-between gap-4 border-t border-line pt-3 lg:border-t-0 lg:pt-0">
                  <div className="grid flex-1 grid-cols-2 gap-x-5 gap-y-2 sm:grid-cols-4 lg:flex-none">
                    <Stat label="Borrowed" value={l.principal ? formatPeso(l.principal) : '—'} />
                    <Stat label="Per cut-off" value={formatPeso(l.amortization)} />
                    <Stat label="Paid so far" value={formatPeso(l.totalPaid)} />
                    <Stat label="Balance" value={l.balance ? formatPeso(l.balance) : '—'} strong />
                  </div>
                  <ChevronDown
                    className={cn('size-4 shrink-0 text-muted transition-transform duration-200', expanded && 'rotate-180 text-primary')}
                  />
                </div>
              </div>

              {/* Repayment progress bar */}
              {pct !== null && (
                <div className="mt-3 flex items-center gap-3">
                  <span className="block h-1.5 flex-1 overflow-hidden rounded-full bg-bg" aria-label={`${pct}% paid`}>
                    <span
                      className={cn('block h-full rounded-full transition-all', pct >= 100 ? 'bg-success' : 'bg-primary')}
                      style={{ width: `${pct}%` }}
                    />
                  </span>
                  <span className="shrink-0 text-[11px] font-semibold text-muted tabular-nums">{pct}% paid</span>
                </div>
              )}
            </button>

            {expanded && (
              <div className="border-t border-line bg-bg/40 px-4 py-3">
                {l.payments.length ? (
                  <table className="w-full table-fixed text-xs sm:text-[13px]">
                    <thead>
                      <tr className="border-b border-line text-[10.5px] font-bold tracking-wider text-muted uppercase">
                        <th className="w-[45%] py-2 text-left">Payroll cut-off</th>
                        <th className="w-[30%] py-2 text-left">Pay date</th>
                        <th className="w-[25%] py-2 text-right">Deducted</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-line">
                      {l.payments.map((p) => (
                        <tr key={p.periodId}>
                          <td className="truncate py-2 font-medium text-navy">{p.period}</td>
                          <td className="truncate py-2 text-muted">{formatDate(p.payDate)}</td>
                          <td className="py-2 text-right font-semibold text-navy tabular-nums">{formatPeso(p.amount)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="py-1 text-xs text-muted">
                    No payments yet — deductions appear here once a payroll covering this loan is released.
                  </p>
                )}
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}

function Stat({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="text-left lg:text-right">
      <p className="text-[10px] font-bold tracking-wider text-muted uppercase">{label}</p>
      <p className={cn('mt-0.5 text-xs tabular-nums sm:text-[13px]', strong ? 'font-bold text-primary' : 'font-semibold text-ink')}>
        {value}
      </p>
    </div>
  )
}
