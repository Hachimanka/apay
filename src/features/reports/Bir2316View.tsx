import { useMemo, useState } from 'react'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  AlertTriangle,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  FileText,
  Landmark,
  Receipt,
  Wallet,
  X,
} from 'lucide-react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

const PAGE_SIZE = 20

type FilterBucket = 'all' | 'due' | 'refund' | 'settled' | 'missing_tin'
type SortKey = 'name' | 'gross' | 'taxable' | 'taxWithheld' | 'difference'

type BirRow = {
  raw: Record<string, ReportCell>
  employeeId: string | null
  employeeNo: string
  displayName: string
  department: string
  avatarVersion: string | null
  name: string
  tin: string
  gross: number
  nonTaxable: number
  taxable: number
  taxDue: number
  taxWithheld: number
  difference: number
  cutoffs: number
}

function str(v: ReportCell | undefined) {
  return v === null || v === undefined ? '' : String(v).trim()
}

function BirAvatar({ row }: { row: BirRow }) {
  if (row.employeeId && row.avatarVersion) {
    return (
      <EmployeeAvatar
        employee={{ id: row.employeeId, fullName: row.displayName, avatarVersion: row.avatarVersion }}
        className="size-8 shrink-0 text-[11px] ring-2"
      />
    )
  }
  return <Avatar name={row.displayName} className="size-8 shrink-0 text-[11px] ring-2" />
}

/** Executive BIR Form 2316 report view: zero-clip year-end tax summary with status filters & one-click certificate preview. */
export function Bir2316View({
  report,
  year,
  onOpenCert,
}: {
  report: Report
  year: string
  onOpenCert: (row: Record<string, ReportCell>) => void
}) {
  const [bucket, setBucket] = useState<FilterBucket>('all')
  const [deptFilter, setDeptFilter] = useState<string>('ALL')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false })
  const [page, setPage] = useState(0)

  const parsed: BirRow[] = useMemo(
    () =>
      report.rows.map((raw) => {
        const name = str(raw.name)
        const displayName =
          str(raw.displayName) || (name.includes(',') ? name.split(',').reverse().map((s) => s.trim()).join(' ') : name)
        const gross = Number(raw.gross ?? 0)
        const nonTaxable =
          Number(raw.thirteenthAndBenefits ?? 0) + Number(raw.otherNonTaxable ?? 0) + Number(raw.contributions ?? 0)
        return {
          raw,
          employeeId: str(raw.employeeId) || null,
          employeeNo: str(raw.employeeNo),
          displayName,
          department: str(raw.department),
          avatarVersion: str(raw.avatarVersion) || null,
          name,
          tin: str(raw.tin),
          gross,
          nonTaxable,
          taxable: Number(raw.taxable ?? 0),
          taxDue: Number(raw.taxDue ?? 0),
          taxWithheld: Number(raw.taxWithheld ?? 0),
          difference: Number(raw.difference ?? 0),
          cutoffs: Number(raw.cutoffs ?? 0),
        }
      }),
    [report.rows],
  )

  const departments = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of parsed) {
      if (!r.department) continue
      counts.set(r.department, (counts.get(r.department) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [parsed])

  const summary = useMemo(() => {
    const gross = parsed.reduce((s, r) => s + r.gross, 0)
    const taxable = parsed.reduce((s, r) => s + r.taxable, 0)
    const taxDue = parsed.reduce((s, r) => s + r.taxDue, 0)
    const taxWithheld = parsed.reduce((s, r) => s + r.taxWithheld, 0)
    const totalRefunds = parsed.filter((r) => r.difference < -0.005).reduce((s, r) => s + Math.abs(r.difference), 0)
    const totalDue = parsed.filter((r) => r.difference > 0.005).reduce((s, r) => s + r.difference, 0)
    const dueCount = parsed.filter((r) => r.difference > 0.005).length
    const refundCount = parsed.filter((r) => r.difference < -0.005).length
    const settledCount = parsed.length - dueCount - refundCount
    const missingTin = parsed.filter((r) => !r.tin).length
    return { gross, taxable, taxDue, taxWithheld, totalRefunds, totalDue, dueCount, refundCount, settledCount, missingTin }
  }, [parsed])

  const filtered = useMemo(() => {
    const list = parsed.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false
      if (bucket === 'due' && !(r.difference > 0.005)) return false
      if (bucket === 'refund' && !(r.difference < -0.005)) return false
      if (bucket === 'settled' && Math.abs(r.difference) > 0.005) return false
      if (bucket === 'missing_tin' && r.tin) return false
      return true
    })
    return [...list].sort((a, b) => {
      let cmp = 0
      switch (sort.key) {
        case 'name':
          cmp = a.name.localeCompare(b.name)
          break
        case 'gross':
          cmp = a.gross - b.gross
          break
        case 'taxable':
          cmp = a.taxable - b.taxable
          break
        case 'taxWithheld':
          cmp = a.taxWithheld - b.taxWithheld
          break
        case 'difference':
          cmp = a.difference - b.difference
          break
      }
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, deptFilter, bucket, sort])

  const filteredTotals = useMemo(
    () => ({
      gross: filtered.reduce((s, r) => s + r.gross, 0),
      nonTaxable: filtered.reduce((s, r) => s + r.nonTaxable, 0),
      taxable: filtered.reduce((s, r) => s + r.taxable, 0),
      taxDue: filtered.reduce((s, r) => s + r.taxDue, 0),
      taxWithheld: filtered.reduce((s, r) => s + r.taxWithheld, 0),
      difference: filtered.reduce((s, r) => s + r.difference, 0),
    }),
    [filtered],
  )

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const toggleSort = (key: SortKey, defaultDesc = true) => {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: defaultDesc }))
    setPage(0)
  }

  const hasFilters = bucket !== 'all' || deptFilter !== 'ALL'

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={FileText}
          title={`No released payslips for ${year}`}
          description="BIR Form 2316 summarizes released payslips for the selected tax year. Choose another year or release a payroll cut-off first."
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Wallet className="size-3.5 text-primary" /> Gross compensation
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.gross.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            {parsed.length} employee{parsed.length === 1 ? '' : 's'} with released pay
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Receipt className="size-3.5 text-violet-600 dark:text-violet-300" /> Taxable income
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.taxable.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            Annual tax due: {formatPeso(summary.taxDue.toFixed(2))}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Landmark className="size-3.5 text-primary" /> Tax withheld
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.taxWithheld.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            Due: {formatPeso(summary.totalDue.toFixed(2))} · Refunds: {formatPeso(summary.totalRefunds.toFixed(2))}
          </p>
        </div>

        <div className={cn('px-4 py-3', summary.missingTin > 0 ? 'bg-warning-50/45' : 'bg-success-50/45')}>
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              summary.missingTin > 0 ? 'text-warning' : 'text-success',
            )}
          >
            {summary.missingTin > 0 ? (
              <>
                <AlertTriangle className="size-3.5" /> TIN readiness
              </>
            ) : (
              <>
                <CheckCircle2 className="size-3.5" /> TIN readiness
              </>
            )}
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                'text-lg font-extrabold tracking-tight tabular-nums',
                summary.missingTin > 0 ? 'text-warning' : 'text-success',
              )}
            >
              {parsed.length - summary.missingTin}/{parsed.length}
            </span>
            {summary.missingTin > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setBucket((b) => (b === 'missing_tin' ? 'all' : 'missing_tin'))
                  setPage(0)
                }}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                {bucket === 'missing_tin' ? 'Show all' : `${summary.missingTin} missing →`}
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-success">Ready to file</span>
            )}
          </div>
        </div>
      </div>

      {/* Single-Row Filter Bar + Zero-Clip Table */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5 print:hidden">
          {/* Settlement Bucket Pills */}
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-bg/60 p-0.5">
            {(
              [
                ['all', 'All', parsed.length],
                ['due', 'Tax due', summary.dueCount],
                ['refund', 'Refund', summary.refundCount],
                ['settled', 'Settled', summary.settledCount],
                ...(summary.missingTin > 0 ? ([['missing_tin', 'Missing TIN', summary.missingTin]] as const) : []),
              ] as const
            ).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setBucket(key)
                  setPage(0)
                }}
                className={cn(
                  'inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  bucket === key ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                )}
              >
                <span>{label}</span>
                <span
                  className={cn(
                    'rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums',
                    key === 'missing_tin'
                      ? 'bg-warning-50 text-warning'
                      : bucket === key
                        ? 'bg-primary-50 text-primary'
                        : 'bg-surface text-muted',
                  )}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>

          {/* Right: Department Dropdown + Reset */}
          <div className="flex items-center gap-2">
            {departments.length > 1 && (
              <DM.Root>
                <DM.Trigger asChild>
                  <button
                    type="button"
                    className={cn(
                      'inline-flex h-8.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                      deptFilter === 'ALL'
                        ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                        : 'border-primary/40 bg-primary-50/75 text-primary',
                    )}
                  >
                    <Building2 className="size-3.5 text-primary" />
                    <span className="max-w-36 truncate">{deptFilter === 'ALL' ? 'All departments' : deptFilter}</span>
                    <ChevronDown className="size-3.5 text-muted" />
                  </button>
                </DM.Trigger>
                <DM.Portal>
                  <DM.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 max-h-72 w-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
                  >
                    <DM.Item
                      onSelect={() => {
                        setDeptFilter('ALL')
                        setPage(0)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                        deptFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span>All departments</span>
                      {deptFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                    </DM.Item>
                    <DM.Separator className="my-1 h-px bg-line" />
                    {departments.map(([dept, count]) => (
                      <DM.Item
                        key={dept}
                        onSelect={() => {
                          setDeptFilter(dept)
                          setPage(0)
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                          deptFilter === dept ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                        )}
                      >
                        <span className="truncate">{dept}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                            {count}
                          </span>
                          {deptFilter === dept && <Check className="size-3.5 text-primary" />}
                        </span>
                      </DM.Item>
                    ))}
                  </DM.Content>
                </DM.Portal>
              </DM.Root>
            )}

            {hasFilters && (
              <button
                type="button"
                onClick={() => {
                  setBucket('all')
                  setDeptFilter('ALL')
                  setPage(0)
                }}
                className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-bg/60 px-2.5 text-xs font-semibold text-muted transition hover:border-primary/40 hover:text-navy"
              >
                <X className="size-3.5" /> Reset
              </button>
            )}
          </div>
        </div>

        {!filtered.length ? (
          <div className="p-6 text-center">
            <EmptyState
              icon={FileText}
              title="No matching employees"
              description="Try switching back to All or clearing the department filter."
            />
          </div>
        ) : (
          <>
            {/* Zero-Clip Desktop Table */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                    <th className="w-[23%] py-3 pr-2 pl-4">
                      <SortBtn label="Employee" active={sort.key === 'name'} desc={sort.desc} onClick={() => toggleSort('name', false)} />
                    </th>
                    <th className="w-[13%] px-2 py-3">TIN</th>
                    <th className="w-[14%] px-2 py-3 text-right">
                      <SortBtn label="Gross / Exempt" align="right" active={sort.key === 'gross'} desc={sort.desc} onClick={() => toggleSort('gross')} />
                    </th>
                    <th className="w-[13%] px-2 py-3 text-right">
                      <SortBtn label="Taxable" align="right" active={sort.key === 'taxable'} desc={sort.desc} onClick={() => toggleSort('taxable')} />
                    </th>
                    <th className="w-[14%] px-2 py-3 text-right">
                      <SortBtn
                        label="Withheld / Due"
                        align="right"
                        active={sort.key === 'taxWithheld'}
                        desc={sort.desc}
                        onClick={() => toggleSort('taxWithheld')}
                      />
                    </th>
                    <th className="w-[12%] px-2 py-3 text-right">
                      <SortBtn
                        label="Settlement"
                        align="right"
                        active={sort.key === 'difference'}
                        desc={sort.desc}
                        onClick={() => toggleSort('difference')}
                      />
                    </th>
                    <th className="w-[11%] py-3 pr-4 pl-2 text-right">Certificate</th>
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">
                  {visible.map((row) => {
                    const isRefund = row.difference < -0.005
                    const isDue = row.difference > 0.005
                    return (
                      <tr
                        key={row.employeeId ?? row.name}
                        onClick={() => onOpenCert(row.raw)}
                        className="group cursor-pointer transition hover:bg-primary-50/35"
                      >
                        <td className="py-2.5 pr-2 pl-4">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <BirAvatar row={row} />
                            <div className="min-w-0">
                              <p className="truncate font-bold text-navy transition group-hover:text-primary">{row.name}</p>
                              <p className="truncate text-[11px] text-muted">
                                {row.department || row.employeeNo || `${row.cutoffs} cut-offs`}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 whitespace-nowrap">
                          {row.tin ? (
                            <span className="font-mono text-[11.5px] text-ink tabular-nums">{row.tin}</span>
                          ) : (
                            <span className="inline-flex rounded-md bg-warning-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
                              Missing
                            </span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          <p className="font-bold text-navy">{formatPeso(row.gross.toFixed(2))}</p>
                          <p className="text-[10.5px] text-muted">Ex: {formatPeso(row.nonTaxable.toFixed(2))}</p>
                        </td>
                        <td className="px-2 py-2.5 text-right font-semibold whitespace-nowrap text-ink tabular-nums">
                          {formatPeso(row.taxable.toFixed(2))}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          <p className="font-bold text-navy">{formatPeso(row.taxWithheld.toFixed(2))}</p>
                          <p className="text-[10.5px] text-muted">Due: {formatPeso(row.taxDue.toFixed(2))}</p>
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                          {isRefund ? (
                            <span className="inline-block rounded-full bg-success-50 px-2 py-0.5 text-[10.5px] font-bold text-success">
                              Refund {formatPeso(Math.abs(row.difference).toFixed(2))}
                            </span>
                          ) : isDue ? (
                            <span className="inline-block rounded-full bg-warning-50 px-2 py-0.5 text-[10.5px] font-bold text-warning">
                              Due {formatPeso(row.difference.toFixed(2))}
                            </span>
                          ) : (
                            <span className="inline-block rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                              Settled
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 pr-4 pl-2 text-right">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation()
                              onOpenCert(row.raw)
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-line bg-surface px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-primary/45 hover:bg-primary-50/60 hover:text-primary"
                          >
                            <FileText className="size-3 text-primary" /> 2316
                          </button>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>

                <tfoot className="border-t-2 border-line bg-bg/70 text-xs font-extrabold text-navy">
                  <tr>
                    <td className="py-3 pr-2 pl-4" colSpan={2}>
                      Total ({filtered.length} employee{filtered.length === 1 ? '' : 's'})
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.gross.toFixed(2))}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.taxable.toFixed(2))}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.taxWithheld.toFixed(2))}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.difference.toFixed(2))}
                    </td>
                    <td className="py-3 pr-4 pl-2" />
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile / Tablet Compact Rows */}
            <ul className="divide-y divide-line lg:hidden">
              {visible.map((row) => {
                const isRefund = row.difference < -0.005
                const isDue = row.difference > 0.005
                return (
                  <li key={row.employeeId ?? row.name}>
                    <button
                      type="button"
                      onClick={() => onOpenCert(row.raw)}
                      className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-primary-50/35"
                    >
                      <div className="flex min-w-0 items-center gap-2.5">
                        <BirAvatar row={row} />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
                          <p className="truncate font-mono text-[11px] text-muted">
                            {row.tin || 'Missing TIN'} · Gross {formatPeso(row.gross.toFixed(2))}
                          </p>
                          <p className="mt-0.5 text-[11px] text-muted tabular-nums">
                            Withheld {formatPeso(row.taxWithheld.toFixed(2))} · Due {formatPeso(row.taxDue.toFixed(2))}
                          </p>
                        </div>
                      </div>
                      <span
                        className={cn(
                          'shrink-0 rounded-full px-2 py-0.5 text-[10.5px] font-bold tabular-nums',
                          isRefund
                            ? 'bg-success-50 text-success'
                            : isDue
                              ? 'bg-warning-50 text-warning'
                              : 'bg-bg text-muted',
                        )}
                      >
                        {isRefund
                          ? `-${formatPeso(Math.abs(row.difference).toFixed(2))}`
                          : isDue
                            ? formatPeso(row.difference.toFixed(2))
                            : 'Settled'}
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          </>
        )}
      </div>

      <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} className="print:hidden" />
    </div>
  )
}

function SortBtn({
  label,
  active,
  desc,
  align = 'left',
  onClick,
}: {
  label: string
  active: boolean
  desc: boolean
  align?: 'left' | 'right'
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 uppercase transition hover:text-primary',
        align === 'right' && 'ml-auto justify-end',
        active && 'text-primary',
      )}
    >
      <span>{label}</span>
      {active && <span>{desc ? '↓' : '↑'}</span>}
    </button>
  )
}
