import type { PayrollLine, PayrollPeriod } from '@/services/types'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'

/** A single employee payslip, used in previews and the Payslips module. */
export function PayslipView({ line, period }: { line: PayrollLine; period: PayrollPeriod }) {
  const earnings: [string, string][] = [
    ['Basic Pay', line.basicPay],
    // Shown only when earned (older payslips don't have them)
    ...(Number(line.holidayPay ?? 0) > 0 ? ([['Holiday / Rest-day Pay', line.holidayPay]] as [string, string][]) : []),
    ...(Number(line.nightDiffPay ?? 0) > 0 ? ([['Night Differential', line.nightDiffPay]] as [string, string][]) : []),
    ['Overtime', line.overtimePay],
    ['Allowances', line.allowances],
    // 13th month, bonuses, leave conversion and other one-time earnings
    ...(line.extraItems ?? []).map((x): [string, string] => [x.label, x.amount]),
    ['Absences / Unpaid leave', `-${line.absencesDeduction}`],
    ['Late / Undertime', `-${line.lateDeduction}`],
  ]
  const deductions: [string, string][] = [
    ['SSS', line.sss],
    ['PhilHealth', line.philhealth],
    ['Pag-IBIG', line.pagibig],
    ['Withholding Tax', line.withholdingTax],
    ['Loans & Others', line.otherDeductions],
  ]

  return (
    <div className="overflow-hidden rounded-2xl border border-line bg-surface">
      {/* Branded payslip header */}
      <div className="flex flex-col gap-3 bg-gradient-to-br from-primary to-primary-700 px-5 py-4 text-white sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[10px] font-bold tracking-[0.16em] uppercase opacity-75">Official Payslip</p>
          <p className="mt-0.5 text-lg font-extrabold tracking-tight">AZNAR</p>
          <p className="mt-0.5 text-xs opacity-85">
            {period.label} · Pay date {formatDate(period.payDate, 'MMM d, yyyy')}
          </p>
        </div>
        <div className="text-xs sm:text-right">
          <p className="text-sm font-bold">{line.name}</p>
          <p className="mt-0.5 opacity-85">
            {line.employeeNo} · {line.department}
          </p>
        </div>
      </div>

      {/* Earnings & Deductions columns */}
      <div className="grid divide-y divide-line sm:grid-cols-2 sm:divide-x sm:divide-y-0">
        <Section title="Earnings" rows={earnings} total={['Gross Pay', line.grossPay]} />
        <Section title="Deductions" rows={deductions} total={['Total Deductions', line.totalDeductions]} isDeductionSection />
      </div>

      {/* Net pay banner */}
      <div className="border-t border-line bg-primary-50/70 px-5 py-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Take-home pay</p>
            <p className="text-sm font-semibold text-navy">Net Pay</p>
          </div>
          <span className="text-2xl font-extrabold tracking-tight text-primary tabular-nums">{formatPeso(line.netPay)}</span>
        </div>
      </div>
    </div>
  )
}

function Section({
  title,
  rows,
  total,
  isDeductionSection,
}: {
  title: string
  rows: [string, string][]
  total: [string, string]
  isDeductionSection?: boolean
}) {
  return (
    <div className="flex flex-col justify-between p-5">
      <div>
        <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">{title}</p>
        <ul className="mt-3 space-y-2 text-[13px]">
          {rows.map(([label, amount]) => {
            const num = Number(amount)
            const isZero = Math.abs(num) < 0.005
            const isNeg = num < -0.005
            return (
              <li key={label} className="flex items-baseline justify-between gap-3">
                <span className={cn(isZero ? 'text-muted' : 'text-ink')}>{label}</span>
                <span
                  className={cn(
                    'shrink-0 font-medium tabular-nums',
                    isZero ? 'text-muted' : isNeg ? 'text-danger' : 'text-navy',
                  )}
                >
                  {isZero ? '₱0' : formatPeso(num)}
                </span>
              </li>
            )
          })}
        </ul>
      </div>
      <div className="mt-4 flex items-baseline justify-between gap-3 border-t border-line pt-3 text-[13.5px] font-bold">
        <span className="text-navy">{total[0]}</span>
        <span className={cn('tabular-nums', isDeductionSection && Number(total[1]) > 0 ? 'text-danger' : 'text-navy')}>
          {formatPeso(total[1])}
        </span>
      </div>
    </div>
  )
}
