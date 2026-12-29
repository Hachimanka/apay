import { useMemo, useState } from 'react'
import { useParams } from 'react-router-dom'
import {
  Calculator,
  Calendar,
  CheckCircle2,
  ChevronRight,
  Download,
  FileSpreadsheet,
  RotateCcw,
  Search,
  Send,
  ShieldCheck,
  Undo2,
  Users,
  Wallet,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { PayrollStepper } from '@/components/shared/PayrollStepper'
import { PeriodStatusBadge } from '@/components/shared/StatusBadges'
import { PayslipView } from '@/components/shared/PayslipView'
import { PresentDays } from '@/components/shared/PresentDays'
import { PayslipEmails, ResendPayslipButton } from '@/features/payroll/PayslipEmails'
import { PayEntries } from '@/features/payroll/PayEntries'
import { useAttendance, useComputePayroll, usePayrollLines, usePeriod, useSetPeriodStatus } from '@/services/queries'
import type { PayrollLine, PeriodStatus } from '@/services/types'
import { useAuth } from '@/store/auth'
import { useDetailCrumb } from '@/store/breadcrumb'
import { can } from '@/lib/permissions'
import { downloadCsv } from '@/lib/csv'
import { formatDate, formatPeso } from '@/lib/format'
import { sum } from '@/lib/payroll'
import { cn } from '@/lib/cn'

type Confirm =
  | { kind: 'compute'; title: string; description: string; cta: string }
  | { kind: 'status'; status: PeriodStatus; title: string; description: string; cta: string }
  | null
const PAGE_SIZE = 20

export function PeriodDetailPage() {
  const { id = '' } = useParams()
  const role = useAuth((s) => s.session?.user.role)
  const period = usePeriod(id)
  const lines = usePayrollLines(id)
  const attendance = useAttendance(id)
  const compute = useComputePayroll()
  const setStatus = useSetPeriodStatus()
  const [tab, setTab] = useState<'register' | 'attendance'>('register')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(0)
  const [confirm, setConfirm] = useState<Confirm>(null)
  const [preview, setPreview] = useState<PayrollLine | null>(null)

  const p = period.data
  useDetailCrumb(period.isError ? 'Not found' : p?.label)
  const hasLines = !!lines.data?.length
  const activeTab = hasLines ? tab : 'attendance'
  const error = compute.error ?? setStatus.error

  const totals = useMemo(() => {
    const l = lines.data ?? []
    const total = (k: keyof PayrollLine) => sum(l.map((x) => x[k] as string))
    return { basicPay: total('basicPay'), grossPay: total('grossPay'), totalDeductions: total('totalDeductions'), netPay: total('netPay') }
  }, [lines.data])

  const filteredLines = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = lines.data ?? []
    return q ? list.filter((l) => `${l.name} ${l.employeeNo} ${l.department}`.toLowerCase().includes(q)) : list
  }, [lines.data, search])

  const filteredAttendance = useMemo(() => {
    const q = search.trim().toLowerCase()
    const list = attendance.data ?? []
    return q ? list.filter((a) => `${a.name} ${a.employeeNo} ${a.department}`.toLowerCase().includes(q)) : list
  }, [attendance.data, search])

  const activeCount = activeTab === 'register' ? filteredLines.length : filteredAttendance.length
  const totalPages = Math.max(1, Math.ceil(activeCount / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visibleLines = useMemo(() => filteredLines.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filteredLines, safePage])
  const visibleAttendance = useMemo(
    () => filteredAttendance.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [filteredAttendance, safePage],
  )

  if (period.isError) return <p className="text-muted">Payroll period not found.</p>

  if (!p) {
    return (
      <div className="space-y-3.5" aria-label="Loading payroll period">
        <div className="card space-y-4 p-5">
          <div className="flex items-center justify-between gap-4">
            <div className="space-y-2">
              <Skeleton className="h-3 w-24" />
              <Skeleton className="h-7 w-48" />
              <Skeleton className="h-3.5 w-36" />
            </div>
            <Skeleton className="h-9 w-36 rounded-xl" />
          </div>
          <Skeleton className="h-16 w-full rounded-xl" />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }, (_, i) => (
              <Skeleton key={i} className="h-12 w-full rounded-xl" />
            ))}
          </div>
        </div>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <div className="card space-y-2.5 p-4">
          {Array.from({ length: 6 }, (_, i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      </div>
    )
  }

  const actions = (
    <div className="flex flex-wrap items-center gap-2">
      {p.status === 'computed' && can(role, 'payroll.process') && (
        <Button
          size="sm"
          className="h-9 px-3.5 text-xs sm:text-[13px]"
          variant="outline"
          disabled={setStatus.isPending || compute.isPending}
          onClick={() =>
            setConfirm({
              kind: 'status',
              status: 'draft',
              title: 'Return payroll to draft?',
              description: `This clears the computed payroll lines for ${p.label} and sets the cut-off back to draft (not computed). Attendance and adjustments stay untouched.`,
              cta: 'Back to draft',
            })
          }
        >
          <Undo2 className="size-3.5" /> Back to draft
        </Button>
      )}
      {(p.status === 'draft' || p.status === 'computed') && can(role, 'payroll.process') && (
        <Button
          size="sm"
          className="h-9 px-3.5 text-xs sm:text-[13px]"
          variant={p.status === 'draft' ? 'primary' : 'outline'}
          disabled={compute.isPending || setStatus.isPending}
          onClick={() =>
            setConfirm({
              kind: 'compute',
              title: p.status === 'draft' ? 'Compute payroll?' : 'Recompute payroll?',
              description:
                p.status === 'draft'
                  ? `Compute salaries, overtime, allowances, deductions, and government contributions for ${p.label} using the current attendance and adjustments.`
                  : `Recalculate all payroll lines for ${p.label} using the latest attendance, leaves, overtime, and adjustments. Existing computed lines will be replaced.`,
              cta: p.status === 'draft' ? 'Compute payroll' : 'Recompute payroll',
            })
          }
        >
          {p.status === 'draft' ? <Calculator className="size-3.5" /> : <RotateCcw className="size-3.5" />}
          {compute.isPending ? 'Computing…' : p.status === 'draft' ? 'Compute payroll' : 'Recompute'}
        </Button>
      )}
      {p.status === 'computed' && can(role, 'payroll.process') && (
        <Button
          size="sm"
          className="h-9 px-3.5 text-xs sm:text-[13px]"
          onClick={() =>
            setConfirm({
              kind: 'status',
              status: 'review',
              title: 'Submit for review?',
              description: 'Check the register once more, then approve it. Approved payroll is locked and can no longer be recomputed.',
              cta: 'Submit for review',
            })
          }
        >
          <Send className="size-3.5" /> Submit for review
        </Button>
      )}
      {p.status === 'review' && (can(role, 'payroll.approve') || can(role, 'payroll.process')) && (
        <Button
          size="sm"
          className="h-9 px-3.5 text-xs sm:text-[13px]"
          variant="outline"
          onClick={() => setStatus.mutate({ periodId: p.id, status: 'computed' })}
        >
          <Undo2 className="size-3.5" /> Return for changes
        </Button>
      )}
      {p.status === 'review' && can(role, 'payroll.approve') && (
        <Button
          size="sm"
          className="h-9 px-3.5 text-xs sm:text-[13px]"
          onClick={() =>
            setConfirm({
              kind: 'status',
              status: 'approved',
              title: 'Approve this payroll?',
              description: `Net pay of ${formatPeso(p.net)} for ${p.headcount} employees will be locked. It can no longer be recomputed.`,
              cta: 'Approve payroll',
            })
          }
        >
          <ShieldCheck className="size-3.5" /> Approve
        </Button>
      )}
      {p.status === 'approved' && can(role, 'payroll.release') && (
        <Button
          size="sm"
          className="h-9 px-3.5 text-xs sm:text-[13px]"
          onClick={() =>
            setConfirm({
              kind: 'status',
              status: 'released',
              title: 'Release payroll?',
              description:
                'Payslips will be published to every employee’s AZONE app and the bank file becomes final. If payslip emails are on (Settings), each employee is emailed a link to their payslip — never the amounts.',
              cta: 'Release to AZONE',
            })
          }
        >
          <CheckCircle2 className="size-3.5" /> Release to AZONE
        </Button>
      )}
      {hasLines && (
        <Button
          size="sm"
          variant="soft"
          className="h-9 px-3 text-xs"
          onClick={() =>
            downloadCsv(
              `payroll-register-${p.end}.csv`,
              lines.data!.map((l) => ({
                'Employee No': l.employeeNo,
                Name: l.name,
                Department: l.department,
                Basic: l.basicPay,
                'Holiday Pay': l.holidayPay ?? '0.00',
                'Night Differential': l.nightDiffPay ?? '0.00',
                Overtime: l.overtimePay,
                Allowances: l.allowances,
                '13th Month / Bonus / Other': l.extraEarnings ?? '0.00',
                Absences: l.absencesDeduction,
                Late: l.lateDeduction,
                Gross: l.grossPay,
                SSS: l.sss,
                PhilHealth: l.philhealth,
                'Pag-IBIG': l.pagibig,
                Tax: l.withholdingTax,
                Other: l.otherDeductions,
                Net: l.netPay,
              })),
            )
          }
        >
          <Download className="size-3.5" /> Export CSV
        </Button>
      )}
    </div>
  )

  return (
    <div className="space-y-3.5">
      {/* Unified Payroll Command Card: Header + Actions + Stepper + 4-Stat Hairline Strip */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-3 p-4 sm:p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="min-w-0">
            <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Payroll period</p>
            <div className="mt-0.5 flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">{p.label}</h1>
              <PeriodStatusBadge status={p.status} />
            </div>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
              <span className="inline-flex items-center gap-1">
                <Calendar className="size-3" /> Pay date {formatDate(p.payDate, 'MMMM d, yyyy')}
              </span>
              {p.approvedBy && <span>· Approved by {p.approvedBy}</span>}
            </p>
          </div>
          {actions}
        </div>

        {/* Stepper band */}
        <div className="border-y border-line bg-bg/55 px-4 py-3 sm:px-5">
          <PayrollStepper status={p.status} />
        </div>

        {/* 4-Stat Hairline Strip */}
        <div className="grid grid-cols-2 divide-y divide-line sm:grid-cols-4 sm:divide-x sm:divide-y-0">
          <div className="px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <Users className="size-3.5 text-ink" /> Employees
            </p>
            <p className="mt-0.5 text-lg font-bold text-navy tabular-nums sm:text-xl">{p.headcount || attendance.data?.length || '—'}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Gross pay</p>
            <p className="mt-0.5 text-lg font-bold text-navy tabular-nums sm:text-xl">{hasLines ? formatPeso(totals.grossPay) : '—'}</p>
          </div>
          <div className="px-4 py-3">
            <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Deductions</p>
            <p className="mt-0.5 text-lg font-bold text-danger tabular-nums sm:text-xl">{hasLines ? formatPeso(totals.totalDeductions) : '—'}</p>
          </div>
          <div className="bg-primary-50/45 px-4 py-3">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-primary uppercase">
              <Wallet className="size-3.5" /> Net pay
            </p>
            <p className="mt-0.5 text-lg font-bold text-primary tabular-nums sm:text-xl">{hasLines ? formatPeso(totals.netPay) : '—'}</p>
          </div>
        </div>
      </div>

      {error && <p className="rounded-xl bg-danger-50 px-4 py-2.5 text-xs font-medium text-danger">{error.message}</p>}

      {p.status === 'released' && <PayslipEmails periodId={p.id} canSend={can(role, 'payroll.release')} />}

      <PayEntries
        periodId={p.id}
        editable={(p.status === 'draft' || p.status === 'computed') && can(role, 'payroll.process')}
        isDecember={p.end.endsWith('-12-31')}
      />

      {/* Unified Register & Attendance Card — ZERO sideways scroll */}
      <div className="card overflow-hidden">
        <div className="flex flex-col gap-2.5 border-b border-line p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <div className="inline-flex rounded-xl border border-line bg-bg p-0.5">
            {(['register', 'attendance'] as const).map((t) => {
              const disabled = t === 'register' && !hasLines
              const count = t === 'register' ? (lines.data?.length ?? 0) : (attendance.data?.length ?? 0)
              return (
                <button
                  key={t}
                  type="button"
                  disabled={disabled}
                  onClick={() => {
                    setTab(t)
                    setPage(0)
                  }}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap transition disabled:opacity-40',
                    activeTab === t ? 'bg-surface text-primary shadow-xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <span>{t === 'register' ? 'Payroll register' : 'Attendance input'}</span>
                  <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] leading-none font-bold text-muted tabular-nums">{count}</span>
                </button>
              )
            })}
          </div>

          <label className="relative block sm:w-64">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setPage(0)
              }}
              placeholder="Search employee, ID or dept…"
              className="h-9 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:ring-3 focus:ring-primary-100 focus:outline-none"
            />
            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch('')
                  setPage(0)
                }}
                aria-label="Clear search"
                className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
              >
                <X className="size-3.5" />
              </button>
            )}
          </label>
        </div>

        {/* TAB 1: PAYROLL REGISTER */}
        {activeTab === 'register' ? (
          <>
            {/* Desktop (lg+) 7-column zero-overflow register table */}
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-xs xl:text-[13px]">
                <thead className="bg-bg/70 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <tr>
                    <th className="w-[24%] py-2.5 pr-2 pl-4 text-left">Employee</th>
                    <th className="w-[12%] px-2 py-2.5 text-right">Basic</th>
                    <th className="w-[13%] px-2 py-2.5 text-right" title="Overtime, holiday, night diff, allowances & bonuses">
                      Add-ons
                    </th>
                    <th className="w-[12%] px-2 py-2.5 text-right" title="Absences + late deductions">
                      Less time
                    </th>
                    <th className="w-[13%] px-2 py-2.5 text-right">Gross</th>
                    <th className="w-[12%] px-2 py-2.5 text-right" title="SSS, PhilHealth, Pag-IBIG, Tax & Loans">
                      Deductions
                    </th>
                    <th className="w-[14%] py-2.5 pr-4 pl-2 text-right">Net pay</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {lines.isLoading &&
                    Array.from({ length: 6 }, (_, i) => (
                      <tr key={i}>
                        <td colSpan={7} className="px-4 py-2.5">
                          <Skeleton className="h-8 w-full" />
                        </td>
                      </tr>
                    ))}
                  {!lines.isLoading &&
                    visibleLines.map((l) => {
                      const addons = sum([l.holidayPay ?? '0', l.nightDiffPay ?? '0', l.overtimePay, l.allowances, l.extraEarnings ?? '0'])
                      const lessTime = sum([l.absencesDeduction, l.lateDeduction])
                      const govAndOther = sum([l.sss, l.philhealth, l.pagibig, l.withholdingTax, l.otherDeductions])
                      return (
                        <tr key={l.employeeId} onClick={() => setPreview(l)} className="group cursor-pointer transition-colors hover:bg-primary-50/45">
                          <td className="py-2.5 pr-2 pl-4">
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Avatar name={l.name} className="size-8 shrink-0 text-[11px]" />
                              <div className="min-w-0">
                                <p className="truncate font-semibold text-navy group-hover:text-primary">{l.name}</p>
                                <p className="truncate text-[11px] text-muted">
                                  {l.employeeNo} · {l.department}
                                </p>
                              </div>
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right text-ink tabular-nums">{formatPeso(l.basicPay)}</td>
                          <td className="px-2 py-2.5 text-right tabular-nums">
                            {Number(addons) > 0 ? <span className="font-medium text-success">+{formatPeso(addons)}</span> : <span className="text-muted">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right tabular-nums">
                            {Number(lessTime) > 0 ? <span className="font-medium text-danger">−{formatPeso(lessTime)}</span> : <span className="text-muted">—</span>}
                          </td>
                          <td className="px-2 py-2.5 text-right font-semibold text-navy tabular-nums">{formatPeso(l.grossPay)}</td>
                          <td className="px-2 py-2.5 text-right text-danger/90 tabular-nums">
                            {Number(govAndOther) > 0 ? `−${formatPeso(govAndOther)}` : <span className="text-muted">—</span>}
                          </td>
                          <td className="py-2.5 pr-4 pl-2 text-right tabular-nums">
                            <span className="inline-flex items-center gap-1 font-bold text-primary">
                              {formatPeso(l.netPay)}
                              <ChevronRight className="size-3.5 text-muted/40 transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  {!lines.isLoading && visibleLines.length === 0 && (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState icon={FileSpreadsheet} title="No matching payroll lines" description="Try clearing your search filter." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {/* Mobile & Tablet (<1024px) register cards */}
            <div className="p-3 lg:hidden">
              {lines.isLoading ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-28 w-full rounded-2xl" />
                  ))}
                </div>
              ) : visibleLines.length === 0 ? (
                <EmptyState icon={FileSpreadsheet} title="No matching payroll lines" description="Try clearing your search filter." />
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visibleLines.map((l) => (
                    <button
                      key={l.employeeId}
                      type="button"
                      onClick={() => setPreview(l)}
                      className="rounded-2xl border border-line bg-bg/55 p-3 text-left transition hover:border-primary-200 hover:bg-surface"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={l.name} className="size-8 shrink-0 text-[11px]" />
                          <div className="min-w-0">
                            <p className="truncate text-[13px] font-bold text-navy">{l.name}</p>
                            <p className="truncate text-[11px] text-muted">{l.employeeNo}</p>
                          </div>
                        </div>
                        <ChevronRight className="size-4 text-muted/50" />
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-surface p-2 text-[11px] tabular-nums">
                        <div>
                          <p className="text-[9.5px] font-semibold text-muted uppercase">Gross</p>
                          <p className="truncate font-semibold text-ink">{formatPeso(l.grossPay)}</p>
                        </div>
                        <div>
                          <p className="text-[9.5px] font-semibold text-muted uppercase">Deduct</p>
                          <p className="truncate font-semibold text-danger">{formatPeso(l.totalDeductions)}</p>
                        </div>
                        <div className="text-right">
                          <p className="text-[9.5px] font-semibold text-muted uppercase">Net</p>
                          <p className="truncate font-bold text-primary">{formatPeso(l.netPay)}</p>
                        </div>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>
          </>
        ) : (
          /* TAB 2: ATTENDANCE INPUT (zero sideways scroll) */
          <>
            <div className="hidden lg:block">
              <table className="w-full table-fixed text-xs xl:text-[13px]">
                <thead className="bg-bg/70 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <tr>
                    <th className="w-[30%] py-2.5 pr-2 pl-4 text-left">Employee</th>
                    <th className="w-[20%] px-2 py-2.5 text-right">Present</th>
                    <th className="w-[10%] px-2 py-2.5 text-right">Absent</th>
                    <th className="w-[10%] px-2 py-2.5 text-right">Late</th>
                    <th className="w-[10%] px-2 py-2.5 text-right">OT</th>
                    <th className="w-[10%] px-2 py-2.5 text-right">Paid lv</th>
                    <th className="w-[10%] py-2.5 pr-4 pl-2 text-right">Unpaid lv</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {attendance.isLoading &&
                    Array.from({ length: 6 }, (_, i) => (
                      <tr key={i}>
                        <td colSpan={7} className="px-4 py-2.5">
                          <Skeleton className="h-8 w-full" />
                        </td>
                      </tr>
                    ))}
                  {!attendance.isLoading &&
                    visibleAttendance.map((r) => (
                      <tr key={r.employeeId} className="hover:bg-primary-50/35">
                        <td className="py-2.5 pr-2 pl-4">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <Avatar name={r.name} className="size-8 shrink-0 text-[11px]" />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-navy">{r.name}</p>
                              <p className="truncate text-[11px] text-muted">
                                {r.employeeNo} · {r.department}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">
                          <PresentDays row={r} />
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">
                          {r.absentDays ? <Badge size="sm" tone="danger">{r.absentDays}</Badge> : <span className="text-muted">0</span>}
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">
                          {r.lateMinutes ? <Badge size="sm" tone="warning">{r.lateMinutes}m</Badge> : <span className="text-muted">0</span>}
                        </td>
                        <td className="px-2 py-2.5 text-right tabular-nums">
                          {r.overtimeHours ? <span className="font-semibold text-primary">{r.overtimeHours}h</span> : <span className="text-muted">0</span>}
                        </td>
                        <td className="px-2 py-2.5 text-right text-ink tabular-nums">{r.paidLeaveDays || <span className="text-muted">0</span>}</td>
                        <td className="py-2.5 pr-4 pl-2 text-right text-ink tabular-nums">
                          {r.unpaidLeaveDays || <span className="text-muted">0</span>}
                        </td>
                      </tr>
                    ))}
                  {!attendance.isLoading && visibleAttendance.length === 0 && (
                    <tr>
                      <td colSpan={7}>
                        <EmptyState icon={Users} title="No attendance records" description="Try clearing your search filter." />
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            <div className="p-3 lg:hidden">
              {attendance.isLoading ? (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {Array.from({ length: 4 }, (_, i) => (
                    <Skeleton key={i} className="h-28 w-full rounded-2xl" />
                  ))}
                </div>
              ) : visibleAttendance.length === 0 ? (
                <EmptyState icon={Users} title="No attendance records" description="Try clearing your search filter." />
              ) : (
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {visibleAttendance.map((r) => (
                    <div key={r.employeeId} className="rounded-2xl border border-line bg-bg/55 p-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar name={r.name} className="size-8 shrink-0 text-[11px]" />
                        <div className="min-w-0">
                          <p className="truncate text-[13px] font-bold text-navy">{r.name}</p>
                          <p className="truncate text-[11px] text-muted">
                            {r.employeeNo} · {r.department}
                          </p>
                        </div>
                      </div>
                      <div className="mt-2.5 grid grid-cols-3 gap-1.5 rounded-xl bg-surface p-2 text-center text-[11px] tabular-nums">
                        <div>
                          <p className="text-[9.5px] font-semibold text-muted uppercase">Present</p>
                          <p className="font-bold text-navy">
                            {r.daysPresent}/{r.workingDays}
                          </p>
                        </div>
                        <div>
                          <p className="text-[9.5px] font-semibold text-muted uppercase">Absent</p>
                          <p className={cn('font-bold', r.absentDays ? 'text-danger' : 'text-muted')}>{r.absentDays}</p>
                        </div>
                        <div>
                          <p className="text-[9.5px] font-semibold text-muted uppercase">Late / OT</p>
                          <p className="font-semibold text-ink">
                            {r.lateMinutes}m / {r.overtimeHours}h
                          </p>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </>
        )}
      </div>

      {/* Centered pagination (20 per page) */}
      <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={activeCount} onPageChange={setPage} />

      <Dialog
        open={!!confirm}
        onOpenChange={(o) => !o && !compute.isPending && !setStatus.isPending && setConfirm(null)}
        title={confirm?.title ?? ''}
        description={confirm?.description}
      >
        {confirm?.kind === 'compute' && (
          <div className="mb-4 grid grid-cols-3 gap-2 rounded-2xl border border-line bg-bg/60 p-3 text-xs">
            <div>
              <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Cut-off</p>
              <p className="mt-0.5 font-semibold text-navy">{p.label}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Pay date</p>
              <p className="mt-0.5 font-semibold text-navy">{formatDate(p.payDate)}</p>
            </div>
            <div>
              <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Employees</p>
              <p className="mt-0.5 font-semibold text-navy tabular-nums">{attendance.data?.length ?? p.headcount}</p>
            </div>
          </div>
        )}
        <div className="flex gap-3">
          <Button
            variant="outline"
            className="flex-1"
            disabled={compute.isPending || setStatus.isPending}
            onClick={() => setConfirm(null)}
          >
            Cancel
          </Button>
          <Button
            className="flex-1"
            disabled={compute.isPending || setStatus.isPending}
            onClick={() => {
              if (!confirm) return
              if (confirm.kind === 'compute') {
                compute.mutate(p.id, { onSettled: () => setConfirm(null) })
              } else {
                setStatus.mutate({ periodId: p.id, status: confirm.status }, { onSettled: () => setConfirm(null) })
              }
            }}
          >
            {confirm?.kind === 'compute'
              ? compute.isPending
                ? 'Computing…'
                : confirm.cta
              : setStatus.isPending
                ? 'Saving…'
                : confirm?.cta}
          </Button>
        </div>
      </Dialog>

      <Dialog open={!!preview} onOpenChange={(o) => !o && setPreview(null)} title="Payslip preview">
        {preview && <PayslipView line={preview} period={p} />}
        {preview && p.status === 'released' && can(role, 'payroll.release') && <ResendPayslipButton periodId={p.id} employeeId={preview.employeeId} />}
      </Dialog>
    </div>
  )
}
