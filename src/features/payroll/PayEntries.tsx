import { useState } from 'react'
import * as RD from '@radix-ui/react-dialog'
import { Gift, Info, Plus, Repeat, Trash2, X } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Field'
import { Badge } from '@/components/ui/Badge'
import { useEmployees, usePayEntries, usePayEntryMutations } from '@/services/queries'
import type { PayEntryKind } from '@/services/types'
import { formatPeso } from '@/lib/format'
import { sum } from '@/lib/payroll'
import { cn } from '@/lib/cn'

export const payEntryLabels: Record<PayEntryKind, string> = {
  bonus: 'Bonus (counts toward ₱90,000 exemption)',
  leave_conversion: 'Vacation leave conversion',
  other_taxable: 'Other earning — taxable',
  other_non_taxable: 'Other earning — non-taxable',
  deduction: 'One-time deduction',
  thirteenth_month: '13th month (manual)',
}

/**
 * One-time entries on a payroll (checklist #40, #42, #43): bonuses, VL conversion, other earnings and deductions.
 * Editable while the payroll is draft or computed; changing them sends a computed payroll back to draft.
 */
export function PayEntries({ periodId, editable, isDecember }: { periodId: string; editable: boolean; isDecember: boolean }) {
  const { data } = usePayEntries(periodId)
  const m = usePayEntryMutations(periodId)
  const [adding, setAdding] = useState(false)
  const entries = data ?? []
  const error = m.remove.error ?? m.convertVl.error

  if (!editable && !entries.length) return null

  const earningsTotal = sum(entries.filter((e) => e.kind !== 'deduction').map((e) => e.amount))
  const deductionsTotal = sum(entries.filter((e) => e.kind === 'deduction').map((e) => e.amount))

  return (
    <div className="card overflow-hidden">
      {/* Clean single-row header with both actions grouped cleanly on the right */}
      <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
            <Gift className="size-4" />
          </span>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-bold text-navy">One-time entries</h2>
              {entries.length > 0 && (
                <span className="rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-bold text-muted ring-1 ring-line tabular-nums">
                  {entries.length}
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs text-muted">
              Bonuses, leave conversion and one-off earnings or deductions for this cut-off only.
              {isDecember && ' 13th month is added automatically when computed.'}
            </p>
          </div>
        </div>

        {editable && (
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" className="h-8.5 px-3 text-xs" disabled={m.convertVl.isPending} onClick={() => m.convertVl.mutate(undefined)}>
              <Repeat className="size-3.5" /> {m.convertVl.isPending ? 'Converting…' : 'Convert unused VL'}
            </Button>
            <Button size="sm" className="h-8.5 px-3 text-xs" onClick={() => setAdding(true)}>
              <Plus className="size-3.5" /> Add entry
            </Button>
          </div>
        )}
      </div>

      {m.convertVl.data && (
        <p className="mx-4 mb-3 rounded-xl bg-primary-50 px-3 py-2 text-xs font-medium text-primary">
          Added leave conversion for {m.convertVl.data.added} employee(s).
        </p>
      )}
      {error && <p className="mx-4 mb-3 rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{error.message}</p>}

      {entries.length > 0 && (
        <div className="border-t border-line">
          <ul className="divide-y divide-line">
            {entries.map((e) => (
              <li key={e.id} className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs sm:text-[13px]">
                <div className="flex min-w-0 flex-1 items-center gap-2.5">
                  <Avatar name={e.employeeName} className="size-8 shrink-0 text-[11px]" />
                  <div className="min-w-0">
                    <p className="truncate font-semibold text-navy">{e.employeeName}</p>
                    <p className="truncate text-[11px] text-muted">{e.department}</p>
                  </div>
                </div>

                <div className="min-w-0 flex-1">
                  <p className="truncate font-medium text-ink">{e.label}</p>
                  <Badge size="sm" tone={e.kind === 'deduction' ? 'danger' : 'success'} className="mt-0.5">
                    {e.kindLabel}
                    {e.days ? ` · ${e.days} day${e.days === 1 ? '' : 's'}` : ''}
                  </Badge>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className={cn('font-bold tabular-nums', e.kind === 'deduction' ? 'text-danger' : 'text-navy')}>
                    {e.kind === 'deduction' ? '−' : '+'}
                    {formatPeso(e.amount)}
                  </span>
                  {editable && (
                    <button
                      type="button"
                      onClick={() => m.remove.mutate(e.id)}
                      disabled={m.remove.isPending}
                      aria-label={`Remove ${e.label} for ${e.employeeName}`}
                      className="rounded-lg p-1.5 text-muted transition hover:bg-danger-50 hover:text-danger"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-line bg-bg/60 px-4 py-2 text-[11.5px] text-muted tabular-nums">
            <span>
              Earnings: <strong className="text-success">{formatPeso(earningsTotal)}</strong>
            </span>
            <span>·</span>
            <span>
              Deductions: <strong className="text-danger">{formatPeso(deductionsTotal)}</strong>
            </span>
          </div>
        </div>
      )}

      {adding && <AddEntryDialog periodId={periodId} onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddEntryDialog({ periodId, onClose }: { periodId: string; onClose: () => void }) {
  const employees = useEmployees()
  const { add } = usePayEntryMutations(periodId)
  const [employeeId, setEmployeeId] = useState('')
  const [kind, setKind] = useState<PayEntryKind>('bonus')
  const [label, setLabel] = useState('')
  const [amount, setAmount] = useState('')
  const [days, setDays] = useState('')
  const [tried, setTried] = useState(false)
  const vl = kind === 'leave_conversion'
  const invalid = !employeeId
    ? 'Pick an employee'
    : vl
      ? !(Number(days) >= 0.5)
        ? 'Enter the days to convert (at least 0.5)'
        : null
      : !/^\d+(\.\d{1,2})?$/.test(amount) || Number(amount) <= 0
        ? 'Enter a valid amount like 5000 or 5000.50'
        : null

  return (
    <RD.Root open onOpenChange={(o) => !o && !add.isPending && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[94vw] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          <div className="flex items-start justify-between gap-4 border-b border-line px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5">
            <div className="flex items-center gap-3">
              <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary">
                <Gift className="size-5" />
              </span>
              <div>
                <RD.Title className="text-base font-bold text-navy sm:text-lg">Add one-time entry</RD.Title>
                <RD.Description className="mt-0.5 text-xs text-muted">Paid or deducted on this payroll cut-off only.</RD.Description>
              </div>
            </div>
            <RD.Close className="rounded-xl p-1.5 text-muted hover:bg-primary-50 hover:text-primary" aria-label="Close">
              <X className="size-5" />
            </RD.Close>
          </div>

          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault()
              setTried(true)
              if (invalid) return
              add.mutate(
                { employeeId, kind, label: label.trim() || undefined, amount: vl ? undefined : amount, days: vl ? Number(days) : undefined },
                { onSuccess: onClose },
              )
            }}
          >
            <div className="space-y-3.5 overflow-y-auto px-5 py-4 sm:px-6 sm:py-5">
              <Field label="Employee">
                <Select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} autoFocus>
                  <option value="">Select an employee…</option>
                  {(employees.data ?? [])
                    .filter((e) => e.status !== 'resigned')
                    .map((e) => (
                      <option key={e.id} value={e.id}>
                        {e.fullName} · {e.department}
                      </option>
                    ))}
                </Select>
              </Field>
              <Field label="Entry type">
                <Select value={kind} onChange={(e) => setKind(e.target.value as PayEntryKind)}>
                  {(Object.keys(payEntryLabels) as PayEntryKind[]).map((k) => (
                    <option key={k} value={k}>
                      {payEntryLabels[k]}
                    </option>
                  ))}
                </Select>
              </Field>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field label="Label (optional)">
                  <Input placeholder={vl ? 'Vacation Leave Conversion' : 'e.g. Performance Bonus'} value={label} onChange={(e) => setLabel(e.target.value)} />
                </Field>
                {vl ? (
                  <Field label="Days to convert">
                    <Input type="number" min={0.5} step={0.5} inputMode="decimal" placeholder="e.g. 5" value={days} onChange={(e) => setDays(e.target.value)} />
                  </Field>
                ) : (
                  <Field label="Amount (₱)">
                    <Input inputMode="decimal" placeholder="5000" value={amount} onChange={(e) => setAmount(e.target.value)} />
                  </Field>
                )}
              </div>

              <p className="flex items-start gap-2 rounded-xl bg-primary-50/70 px-3 py-2.5 text-xs text-primary">
                <Info className="mt-0.5 size-3.5 shrink-0" />
                <span>
                  {vl
                    ? 'Paid at the daily rate (monthly × 12 ÷ 261). Up to 10 converted days a year are non-taxable; days come off the VL balance.'
                    : kind === 'bonus' || kind === 'thirteenth_month'
                      ? 'The 13th month and bonuses are tax-exempt up to ₱90,000 a year combined; anything above is taxed.'
                      : kind === 'deduction'
                        ? 'Deducted after tax, like a loan payment.'
                        : 'Added to gross pay on this payroll.'}
                </span>
              </p>
            </div>

            <div className="border-t border-line bg-surface px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
              {(add.error || (tried && invalid)) && (
                <p className="mb-2.5 rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{add.error?.message ?? invalid}</p>
              )}
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" className="h-9 px-4" onClick={onClose} disabled={add.isPending}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" className="h-9 px-5" disabled={add.isPending}>
                  {add.isPending ? 'Adding…' : 'Add entry'}
                </Button>
              </div>
            </div>
          </form>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
