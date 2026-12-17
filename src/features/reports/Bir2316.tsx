import { useState } from 'react'
import { Link } from 'react-router-dom'
import { AlertTriangle, Check, CheckCircle2, Copy, ExternalLink, FileText, Printer } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import type { ReportCell } from '@/services/types'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'

const peso = (v: ReportCell) => formatPeso(String(v ?? 0))
const day = (v: ReportCell) => (v && /^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? formatDate(String(v)) : '—')

/**
 * One employee's BIR Form 2316 figures (checklist #61), laid out in the form's Part IV-A order so HR can copy them
 * onto the official BIR form (or eBIRForms) or print a clean year-end certificate summary.
 */
export function Bir2316({ row, year }: { row: Record<string, ReportCell>; year: string }) {
  const [copiedTin, setCopiedTin] = useState(false)

  const employeeId = row.employeeId ? String(row.employeeId) : null
  const tin = row.tin ? String(row.tin).trim() : ''
  const diff = Number(row.difference ?? 0)
  const isRefund = diff < -0.005
  const isDue = diff > 0.005
  const nonTaxableTotal =
    Number(row.thirteenthAndBenefits ?? 0) + Number(row.otherNonTaxable ?? 0) + Number(row.contributions ?? 0)

  const lines: { part: string; item: string; label: string; value: string; emphasis?: 'subtle' | 'strong' }[] = [
    { part: 'Part IV-A', item: '19', label: 'Gross compensation income from present employer', value: peso(row.gross), emphasis: 'strong' },
    { part: 'Part IV-A', item: '20A', label: '13th month pay and other benefits (exempt, up to ₱90,000)', value: peso(row.thirteenthAndBenefits) },
    { part: 'Part IV-A', item: '20B', label: 'De minimis benefits & other non-taxable compensation', value: peso(row.otherNonTaxable) },
    { part: 'Part IV-A', item: '20C', label: 'SSS, PhilHealth, Pag-IBIG & union dues (employee share)', value: peso(row.contributions) },
    { part: 'Part IV-A', item: '20', label: 'Total non-taxable / exempt compensation income', value: formatPeso(nonTaxableTotal.toFixed(2)), emphasis: 'subtle' },
    { part: 'Part IV-A', item: '21', label: 'Taxable compensation income from present employer', value: peso(row.taxable), emphasis: 'strong' },
    { part: 'Part IV-A', item: '24', label: 'Total income tax due', value: peso(row.taxDue) },
    { part: 'Part IV-A', item: '25A', label: 'Total taxes withheld by present employer', value: peso(row.taxWithheld), emphasis: 'strong' },
  ]

  const periodStart = row.hireDate && String(row.hireDate) > `${year}-01-01` ? day(row.hireDate) : `Jan 1, ${year}`
  const periodEnd =
    row.separationDate && String(row.separationDate) < `${year}-12-31` ? day(row.separationDate) : `Dec 31, ${year}`

  const copyTin = () => {
    if (!tin) return
    navigator.clipboard?.writeText(tin)
    setCopiedTin(true)
    setTimeout(() => setCopiedTin(false), 1500)
  }

  return (
    <div className="space-y-4 text-sm">
      {/* Official Form Header Banner */}
      <div className="rounded-2xl border border-line bg-bg/50 p-4">
        <div className="flex flex-wrap items-start justify-between gap-2 border-b border-line pb-3">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/50 dark:text-violet-300">
              <FileText className="size-4.5" />
            </span>
            <div>
              <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">BIR Form No. 2316</p>
              <p className="text-[13.5px] font-extrabold text-navy">
                Certificate of Compensation Payment / Tax Withheld
              </p>
            </div>
          </div>
          <span className="rounded-full bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary tabular-nums">
            Tax Year {year}
          </span>
        </div>

        {/* Employee Particulars Grid */}
        <dl className="mt-3 grid grid-cols-1 gap-x-6 gap-y-2.5 text-xs sm:grid-cols-2">
          <div>
            <dt className="text-[10px] font-bold tracking-wider text-muted uppercase">Employee name</dt>
            <dd className="mt-0.5 font-bold text-navy">{String(row.name)}</dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold tracking-wider text-muted uppercase">TIN</dt>
            <dd className="mt-0.5 flex items-center gap-1.5">
              {tin ? (
                <>
                  <span className="font-mono font-bold text-navy tabular-nums">{tin}</span>
                  <button
                    type="button"
                    onClick={copyTin}
                    title="Copy TIN"
                    className="rounded-md p-0.5 text-muted transition hover:bg-surface hover:text-primary print:hidden"
                  >
                    {copiedTin ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  </button>
                </>
              ) : (
                <span className="inline-flex items-center gap-1 rounded-full bg-danger-50 px-2 py-0.5 text-[10.5px] font-bold text-danger">
                  <AlertTriangle className="size-3" /> Missing TIN
                </span>
              )}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold tracking-wider text-muted uppercase">Period covered</dt>
            <dd className="mt-0.5 font-semibold text-ink tabular-nums">
              {periodStart} – {periodEnd}
              {row.cutoffs ? <span className="ml-1.5 text-muted">({String(row.cutoffs)} cut-offs)</span> : null}
            </dd>
          </div>
          <div>
            <dt className="text-[10px] font-bold tracking-wider text-muted uppercase">Birthday</dt>
            <dd className="mt-0.5 font-semibold text-ink tabular-nums">{day(row.birthday)}</dd>
          </div>
          <div className="sm:col-span-2">
            <dt className="text-[10px] font-bold tracking-wider text-muted uppercase">Present address</dt>
            <dd className="mt-0.5 font-medium text-ink">{String(row.address || '—')}</dd>
          </div>
        </dl>
      </div>

      {/* Part IV-A Breakdown Table */}
      <div className="overflow-hidden rounded-2xl border border-line">
        <div className="border-b border-line bg-bg/60 px-4 py-2 text-[10.5px] font-bold tracking-wider text-muted uppercase">
          Part IV-A · Summary of Compensation &amp; Taxes Withheld
        </div>
        <table className="w-full text-xs">
          <tbody className="divide-y divide-line">
            {lines.map((line) => (
              <tr
                key={line.item}
                className={cn(
                  line.emphasis === 'subtle' && 'bg-bg/45',
                  line.emphasis === 'strong' && 'bg-primary-50/20',
                )}
              >
                <td className="w-12 py-2.5 pl-4 font-mono text-[11px] font-bold text-muted">{line.item}</td>
                <td className={cn('py-2.5 pr-3', line.emphasis === 'strong' ? 'font-semibold text-navy' : 'text-ink')}>
                  {line.label}
                </td>
                <td
                  className={cn(
                    'py-2.5 pr-4 text-right whitespace-nowrap tabular-nums',
                    line.emphasis === 'strong' ? 'font-extrabold text-navy' : 'font-semibold text-ink',
                  )}
                >
                  {line.value}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Year-End Tax Settlement Callout */}
      <div
        className={cn(
          'flex items-center justify-between gap-3 rounded-2xl border px-4 py-3',
          isRefund
            ? 'border-success/30 bg-success-50/60'
            : isDue
              ? 'border-warning/35 bg-warning-50/60'
              : 'border-line bg-bg/50',
        )}
      >
        <div className="flex items-center gap-2.5">
          {isRefund ? (
            <CheckCircle2 className="size-4.5 shrink-0 text-success" />
          ) : isDue ? (
            <AlertTriangle className="size-4.5 shrink-0 text-warning" />
          ) : (
            <CheckCircle2 className="size-4.5 shrink-0 text-primary" />
          )}
          <div>
            <p
              className={cn(
                'text-xs font-bold',
                isRefund ? 'text-success' : isDue ? 'text-warning' : 'text-navy',
              )}
            >
              {isRefund
                ? 'Over-withheld · Tax refund due to employee'
                : isDue
                  ? 'Still due · Additional tax to deduct / remit'
                  : 'Settled · Tax withheld matches annual tax due'}
            </p>
            <p className="text-[11px] text-muted">
              Computed from released payslips only. Add prior-employer figures if applicable.
            </p>
          </div>
        </div>
        <span
          className={cn(
            'shrink-0 text-base font-extrabold whitespace-nowrap tabular-nums',
            isRefund ? 'text-success' : isDue ? 'text-warning' : 'text-navy',
          )}
        >
          {formatPeso(Math.abs(diff).toFixed(2))}
        </span>
      </div>

      {/* Action Footer */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1 print:hidden">
        {employeeId ? (
          <Link
            to={`/app/employees/${employeeId}`}
            className="inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-2 text-xs font-semibold text-ink transition hover:border-primary/45 hover:text-primary"
          >
            <span>Open employee profile</span>
            <ExternalLink className="size-3.5" />
          </Link>
        ) : (
          <span />
        )}
        <Button variant="primary" size="sm" onClick={() => window.print()}>
          <Printer className="size-3.5" /> Print Form 2316
        </Button>
      </div>
    </div>
  )
}
