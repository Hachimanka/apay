import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  AlertTriangle,
  Banknote,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  HeartPulse,
  Home,
  Landmark,
  ShieldCheck,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

const PAGE_SIZE = 20

export type RemittanceKind = 'sss' | 'philhealth' | 'pagibig'
type FilterBucket = 'all' | 'with_loans' | 'missing_id'
type SortKey = 'name' | 'msc' | 'ee' | 'er' | 'ec' | 'total' | 'loan'

type RemitRow = {
  employeeId: string | null
  employeeNo: string
  displayName: string
  department: string
  avatarVersion: string | null
  idNo: string
  name: string
  msc: number
  ee: number
  er: number
  ec: number
  total: number
  loan: number
}

const AGENCY_META: Record<
  RemittanceKind,
  {
    name: string
    fullName: string
    idLabel: string
    icon: LucideIcon
    accentBg: string
    accentText: string
    eeBar: string
    erBar: string
  }
> = {
  sss: {
    name: 'SSS',
    fullName: 'Social Security System',
    idLabel: 'SSS No.',
    icon: ShieldCheck,
    accentBg: 'bg-primary-50 text-primary',
    accentText: 'text-primary',
    eeBar: 'bg-primary',
    erBar: 'bg-primary-200',
  },
  philhealth: {
    name: 'PhilHealth',
    fullName: 'Philippine Health Insurance Corp.',
    idLabel: 'PhilHealth No.',
    icon: HeartPulse,
    accentBg: 'bg-success-50 text-success',
    accentText: 'text-success',
    eeBar: 'bg-success',
    erBar: 'bg-emerald-300 dark:bg-emerald-700',
  },
  pagibig: {
    name: 'Pag-IBIG',
    fullName: 'Home Development Mutual Fund',
    idLabel: 'Pag-IBIG MID No.',
    icon: Home,
    accentBg: 'bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300',
    accentText: 'text-violet-600 dark:text-violet-300',
    eeBar: 'bg-violet-500',
    erBar: 'bg-violet-200 dark:bg-violet-800',
  },
}

function str(v: ReportCell | undefined) {
  return v === null || v === undefined ? '' : String(v).trim()
}

function RemitAvatar({ row }: { row: RemitRow }) {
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

/** Executive monthly remittance view tailored for SSS, PhilHealth, and Pag-IBIG filings. */
export function RemittanceView({ report, kind, month }: { report: Report; kind: RemittanceKind; month: string }) {
  const [bucket, setBucket] = useState<FilterBucket>('all')
  const [deptFilter, setDeptFilter] = useState<string>('ALL')
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false })
  const [page, setPage] = useState(0)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  const meta = AGENCY_META[kind]
  const AgencyIcon = meta.icon
  const hasLoans = kind !== 'philhealth'
  const isSss = kind === 'sss'

  const parsed: RemitRow[] = useMemo(
    () =>
      report.rows.map((r) => {
        const name = str(r.name)
        const displayName =
          str(r.displayName) || (name.includes(',') ? name.split(',').reverse().map((s) => s.trim()).join(' ') : name)
        return {
          employeeId: str(r.employeeId) || null,
          employeeNo: str(r.employeeNo),
          displayName,
          department: str(r.department),
          avatarVersion: str(r.avatarVersion) || null,
          idNo: str(r.idNo),
          name,
          msc: Number(r.msc ?? 0),
          ee: Number(r.ee ?? 0),
          er: Number(r.er ?? 0),
          ec: Number(r.ec ?? 0),
          total: Number(r.total ?? 0),
          loan: Number(r.loan ?? 0),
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
    const ee = parsed.reduce((s, r) => s + r.ee, 0)
    const er = parsed.reduce((s, r) => s + r.er, 0)
    const ec = parsed.reduce((s, r) => s + r.ec, 0)
    const total = parsed.reduce((s, r) => s + r.total, 0)
    const loan = parsed.reduce((s, r) => s + r.loan, 0)
    const borrowers = parsed.filter((r) => r.loan > 0).length
    const missingIds = parsed.filter((r) => !r.idNo).length
    const eeSharePct = total > 0 ? Math.round((ee / total) * 100) : 50
    return { ee, er, ec, total, loan, grandTotal: total + loan, borrowers, missingIds, eeSharePct }
  }, [parsed])

  const filtered = useMemo(() => {
    const list = parsed.filter((r) => {
      if (deptFilter !== 'ALL' && r.department !== deptFilter) return false
      if (bucket === 'with_loans' && !(r.loan > 0)) return false
      if (bucket === 'missing_id' && r.idNo) return false
      return true
    })
    return [...list].sort((a, b) => {
      let cmp = 0
      switch (sort.key) {
        case 'name':
          cmp = a.name.localeCompare(b.name)
          break
        case 'msc':
          cmp = a.msc - b.msc
          break
        case 'ee':
          cmp = a.ee - b.ee
          break
        case 'er':
          cmp = a.er - b.er
          break
        case 'ec':
          cmp = a.ec - b.ec
          break
        case 'total':
          cmp = a.total - b.total
          break
        case 'loan':
          cmp = a.loan - b.loan
          break
      }
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, deptFilter, bucket, sort])

  const filteredTotals = useMemo(
    () => ({
      ee: filtered.reduce((s, r) => s + r.ee, 0),
      er: filtered.reduce((s, r) => s + r.er, 0),
      ec: filtered.reduce((s, r) => s + r.ec, 0),
      total: filtered.reduce((s, r) => s + r.total, 0),
      loan: filtered.reduce((s, r) => s + r.loan, 0),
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

  const copyId = (key: string, value: string) => {
    navigator.clipboard?.writeText(value)
    setCopiedId(key)
    setTimeout(() => setCopiedId((c) => (c === key ? null : c)), 1500)
  }

  const hasFilters = bucket !== 'all' || deptFilter !== 'ALL'

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={AgencyIcon}
          title={`No ${meta.name} remittance data for ${month}`}
          description={`Only approved or released payroll cut-offs ending in ${month} are included. Pick another month above.`}
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 4-Stat Agency-Tailored Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        {/* Stat 1: Total Contributions */}
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <AgencyIcon className={cn('size-3.5', meta.accentText)} /> {meta.name} contributions
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            {formatPeso(summary.total.toFixed(2))}
          </p>
          <p className="text-[11px] font-medium text-muted tabular-nums">
            {parsed.length} covered employee{parsed.length === 1 ? '' : 's'}
            {isSss ? ` · EC ${formatPeso(summary.ec.toFixed(2))}` : ''}
          </p>
        </div>

        {/* Stat 2: EE vs ER Split */}
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Users className="size-3.5 text-primary" /> Employee vs employer
          </p>
          <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs tabular-nums">
            <span className="font-bold text-navy">EE {formatPeso(summary.ee.toFixed(2))}</span>
            <span className="font-semibold text-muted">ER {formatPeso(summary.er.toFixed(2))}</span>
          </div>
          <div className="mt-1.5 flex h-2 w-full overflow-hidden rounded-full bg-bg">
            <div className={cn('h-full', meta.eeBar)} style={{ width: `${summary.eeSharePct}%` }} />
            <div className={cn('h-full flex-1', meta.erBar)} />
          </div>
        </div>

        {/* Stat 3: Loan Payments (SSS & Pag-IBIG) OR Employer Share Breakdown (PhilHealth) */}
        {hasLoans ? (
          <div className="px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <Banknote className="size-3.5 text-primary" /> {meta.name} loan payments
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {formatPeso(summary.loan.toFixed(2))}
            </p>
            <p className="text-[11px] font-medium text-muted tabular-nums">
              {summary.borrowers > 0
                ? `${summary.borrowers} employee${summary.borrowers === 1 ? '' : 's'} paying loans`
                : 'No loan deductions this month'}
            </p>
          </div>
        ) : (
          <div className="px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <Landmark className="size-3.5 text-success" /> Employer counterpart
            </p>
            <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">
              {formatPeso(summary.er.toFixed(2))}
            </p>
            <p className="text-[11px] font-medium text-muted tabular-nums">50/50 split with employee share</p>
          </div>
        )}

        {/* Stat 4: Agency ID Filing Readiness */}
        <div className={cn('px-4 py-3', summary.missingIds > 0 ? 'bg-warning-50/45' : 'bg-success-50/45')}>
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              summary.missingIds > 0 ? 'text-warning' : 'text-success',
            )}
          >
            {summary.missingIds > 0 ? (
              <>
                <AlertTriangle className="size-3.5" /> {meta.idLabel} readiness
              </>
            ) : (
              <>
                <CheckCircle2 className="size-3.5" /> {meta.idLabel} readiness
              </>
            )}
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                'text-lg font-extrabold tracking-tight tabular-nums',
                summary.missingIds > 0 ? 'text-warning' : 'text-success',
              )}
            >
              {parsed.length - summary.missingIds}/{parsed.length}
            </span>
            {summary.missingIds > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setBucket((b) => (b === 'missing_id' ? 'all' : 'missing_id'))
                  setPage(0)
                }}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                {bucket === 'missing_id' ? 'Show all' : `${summary.missingIds} missing →`}
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-success">Ready to file</span>
            )}
          </div>
        </div>
      </div>

      {/* Single-Row Filter Bar + Zero-Clip Agency Table */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-4 py-2.5 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            {/* Quick Bucket Filter Pills */}
            <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-bg/60 p-0.5">
              <button
                type="button"
                onClick={() => {
                  setBucket('all')
                  setPage(0)
                }}
                className={cn(
                  'inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  bucket === 'all' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                )}
              >
                <span>All</span>
                <span className="rounded-full bg-bg px-1.5 py-0.25 text-[10px] font-bold text-muted tabular-nums">
                  {parsed.length}
                </span>
              </button>

              {hasLoans && summary.borrowers > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBucket('with_loans')
                    setPage(0)
                  }}
                  className={cn(
                    'inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    bucket === 'with_loans' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <span>With loans</span>
                  <span className="rounded-full bg-primary-50 px-1.5 py-0.25 text-[10px] font-bold text-primary tabular-nums">
                    {summary.borrowers}
                  </span>
                </button>
              )}

              {summary.missingIds > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setBucket('missing_id')
                    setPage(0)
                  }}
                  className={cn(
                    'inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                    bucket === 'missing_id' ? 'bg-surface text-warning shadow-2xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <span>Missing ID</span>
                  <span className="rounded-full bg-warning-50 px-1.5 py-0.25 text-[10px] font-bold text-warning tabular-nums">
                    {summary.missingIds}
                  </span>
                </button>
              )}
            </div>

            {/* Grand Total Remittance Pill when loans are present */}
            {hasLoans && summary.loan > 0 && (
              <span className="hidden items-center gap-1.5 rounded-xl bg-primary-50/75 px-3 py-1.5 text-xs font-semibold text-primary tabular-nums sm:inline-flex">
                <span>Total {meta.name} remittance (contrib + loans):</span>
                <b className="font-extrabold">{formatPeso(summary.grandTotal.toFixed(2))}</b>
              </span>
            )}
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
              icon={AgencyIcon}
              title="No matching employees"
              description="Try resetting your filters to view the full remittance list."
            />
          </div>
        ) : (
          <>
            {/* Zero-Clip Desktop Table */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
                <thead>
                  <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                    <th className={cn('py-3 pr-2 pl-4', isSss ? 'w-[24%]' : hasLoans ? 'w-[28%]' : 'w-[32%]')}>
                      <SortBtn label="Employee" active={sort.key === 'name'} desc={sort.desc} onClick={() => toggleSort('name', false)} />
                    </th>
                    <th className={cn('px-2 py-3', isSss ? 'w-[16%]' : 'w-[20%]')}>{meta.idLabel}</th>
                    {isSss && (
                      <th className="w-[10%] px-2 py-3 text-right">
                        <SortBtn label="MSC" align="right" active={sort.key === 'msc'} desc={sort.desc} onClick={() => toggleSort('msc')} />
                      </th>
                    )}
                    <th className={cn('px-2 py-3 text-right', isSss ? 'w-[10%]' : hasLoans ? 'w-[12%]' : 'w-[16%]')}>
                      <SortBtn label="EE share" align="right" active={sort.key === 'ee'} desc={sort.desc} onClick={() => toggleSort('ee')} />
                    </th>
                    <th className={cn('px-2 py-3 text-right', isSss ? 'w-[10%]' : hasLoans ? 'w-[12%]' : 'w-[16%]')}>
                      <SortBtn label="ER share" align="right" active={sort.key === 'er'} desc={sort.desc} onClick={() => toggleSort('er')} />
                    </th>
                    {isSss && (
                      <th className="w-[7%] px-2 py-3 text-right">
                        <SortBtn label="EC" align="right" active={sort.key === 'ec'} desc={sort.desc} onClick={() => toggleSort('ec')} />
                      </th>
                    )}
                    <th
                      className={cn(
                        'py-3 text-right',
                        hasLoans ? 'px-2' : 'pr-4 pl-2',
                        isSss ? 'w-[12%]' : hasLoans ? 'w-[14%]' : 'w-[16%]',
                      )}
                    >
                      <SortBtn label="Total contrib" align="right" active={sort.key === 'total'} desc={sort.desc} onClick={() => toggleSort('total')} />
                    </th>
                    {hasLoans && (
                      <th className={cn('py-3 pr-4 pl-2 text-right', isSss ? 'w-[11%]' : 'w-[14%]')}>
                        <SortBtn label="Loans" align="right" active={sort.key === 'loan'} desc={sort.desc} onClick={() => toggleSort('loan')} />
                      </th>
                    )}
                  </tr>
                </thead>

                <tbody className="divide-y divide-line">
                  {visible.map((row) => {
                    const rowKey = row.employeeId ?? row.name
                    return (
                      <tr key={rowKey} className="group transition hover:bg-primary-50/35">
                        <td className="py-2.5 pr-2 pl-4">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <RemitAvatar row={row} />
                            <div className="min-w-0">
                              {row.employeeId ? (
                                <Link
                                  to={`/app/employees/${row.employeeId}`}
                                  className="inline-flex max-w-full items-center gap-1 font-bold text-navy transition group-hover:text-primary"
                                >
                                  <span className="truncate">{row.name}</span>
                                  <ExternalLink className="size-3 shrink-0 opacity-0 transition group-hover:opacity-100" />
                                </Link>
                              ) : (
                                <p className="truncate font-bold text-navy">{row.name}</p>
                              )}
                              <p className="truncate text-[11px] text-muted">{row.department || row.employeeNo || '—'}</p>
                            </div>
                          </div>
                        </td>

                        <td className="px-2 py-2.5 whitespace-nowrap">
                          {row.idNo ? (
                            <span className="inline-flex items-center gap-1">
                              <span className="font-mono text-[11.5px] text-ink tabular-nums">{row.idNo}</span>
                              <button
                                type="button"
                                onClick={() => copyId(rowKey, row.idNo)}
                                title={`Copy ${meta.idLabel}`}
                                className="rounded p-0.5 text-muted/60 opacity-0 transition hover:bg-bg hover:text-primary group-hover:opacity-100 print:hidden"
                              >
                                {copiedId === rowKey ? <Check className="size-3 text-success" /> : <Copy className="size-3" />}
                              </button>
                            </span>
                          ) : row.employeeId ? (
                            <Link
                              to={`/app/employees/${row.employeeId}`}
                              className="inline-flex items-center gap-1 rounded-md bg-warning-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning hover:underline"
                            >
                              Missing · Add
                            </Link>
                          ) : (
                            <span className="inline-flex rounded-md bg-warning-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
                              Missing
                            </span>
                          )}
                        </td>

                        {isSss && (
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">
                            {formatPeso(row.msc.toFixed(2))}
                          </td>
                        )}
                        <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">
                          {formatPeso(row.ee.toFixed(2))}
                        </td>
                        <td className="px-2 py-2.5 text-right whitespace-nowrap text-ink tabular-nums">
                          {formatPeso(row.er.toFixed(2))}
                        </td>
                        {isSss && (
                          <td className="px-2 py-2.5 text-right whitespace-nowrap text-muted tabular-nums">
                            {formatPeso(row.ec.toFixed(2))}
                          </td>
                        )}
                        <td
                          className={cn(
                            'py-2.5 text-right font-extrabold whitespace-nowrap text-navy tabular-nums',
                            hasLoans ? 'px-2' : 'pr-4 pl-2',
                          )}
                        >
                          {formatPeso(row.total.toFixed(2))}
                        </td>
                        {hasLoans && (
                          <td className="py-2.5 pr-4 pl-2 text-right whitespace-nowrap tabular-nums">
                            {row.loan > 0 ? (
                              <span className="inline-block rounded-full bg-primary-50 px-2 py-0.5 text-[11px] font-bold text-primary">
                                {formatPeso(row.loan.toFixed(2))}
                              </span>
                            ) : (
                              <span className="text-muted/60">—</span>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </tbody>

                <tfoot className="border-t-2 border-line bg-bg/70 text-xs font-extrabold text-navy">
                  <tr>
                    <td className="py-3 pr-2 pl-4" colSpan={isSss ? 3 : 2}>
                      Total ({filtered.length} employee{filtered.length === 1 ? '' : 's'})
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.ee.toFixed(2))}
                    </td>
                    <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                      {formatPeso(filteredTotals.er.toFixed(2))}
                    </td>
                    {isSss && (
                      <td className="px-2 py-3 text-right whitespace-nowrap tabular-nums">
                        {formatPeso(filteredTotals.ec.toFixed(2))}
                      </td>
                    )}
                    <td
                      className={cn(
                        'py-3 text-right whitespace-nowrap tabular-nums',
                        hasLoans ? 'px-2' : 'pr-4 pl-2',
                        meta.accentText,
                      )}
                    >
                      {formatPeso(filteredTotals.total.toFixed(2))}
                    </td>
                    {hasLoans && (
                      <td className="py-3 pr-4 pl-2 text-right whitespace-nowrap tabular-nums">
                        {formatPeso(filteredTotals.loan.toFixed(2))}
                      </td>
                    )}
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Mobile / Tablet Compact Rows */}
            <ul className="divide-y divide-line lg:hidden">
              {visible.map((row) => (
                <li key={row.employeeId ?? row.name} className="space-y-2 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex min-w-0 items-center gap-2.5">
                      <RemitAvatar row={row} />
                      <div className="min-w-0">
                        {row.employeeId ? (
                          <Link
                            to={`/app/employees/${row.employeeId}`}
                            className="block truncate text-[13px] font-bold text-navy hover:text-primary"
                          >
                            {row.name}
                          </Link>
                        ) : (
                          <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
                        )}
                        <p className="truncate font-mono text-[11px] text-muted">
                          {row.idNo || `Missing ${meta.idLabel}`}
                        </p>
                      </div>
                    </div>
                    <div className="text-right tabular-nums">
                      <p className="text-xs font-extrabold text-navy">{formatPeso(row.total.toFixed(2))}</p>
                      {hasLoans && row.loan > 0 && (
                        <p className="text-[10.5px] font-semibold text-primary">Loan {formatPeso(row.loan.toFixed(2))}</p>
                      )}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-3 rounded-xl bg-bg/55 px-3 py-1.5 text-[11px] text-muted tabular-nums">
                    {isSss && <span>MSC {formatPeso(row.msc.toFixed(2))}</span>}
                    <span>EE {formatPeso(row.ee.toFixed(2))}</span>
                    <span>ER {formatPeso(row.er.toFixed(2))}</span>
                    {isSss && <span>EC {formatPeso(row.ec.toFixed(2))}</span>}
                  </div>
                </li>
              ))}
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
