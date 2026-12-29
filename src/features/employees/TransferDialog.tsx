import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ArrowRight, Building2 } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { getCompanyMeta, type Company } from '@/lib/companies'
import { cn } from '@/lib/cn'
import { useCompanyOptions, useTransferEmployee } from '@/services/companies'
import type { Employee } from '@/services/types'
import { useCompany } from '@/store/company'

/**
 * Move an employee to another company (employer of record). Their 201 file, attendance and released payslips go with
 * them; the move is written to their movement history. They disappear from this company's lists right away.
 */
export function TransferDialog({ employee, onClose }: { employee: Employee; onClose: () => void }) {
  const current = useCompany((s) => s.company)
  const { data: options } = useCompanyOptions()
  const targets = (options ?? []).map((c) => c.code).filter((c) => c !== current)
  const [selected, setTo] = useState<Company | null>(null)
  const to = selected && targets.includes(selected) ? selected : (targets[0] ?? null)
  const [effectiveDate, setEffectiveDate] = useState('')
  const [remarks, setRemarks] = useState('')
  const transfer = useTransferEmployee()
  const navigate = useNavigate()

  const submit = () => {
    if (!to) return
    transfer.mutate(
      { id: employee.id, company: to, effectiveDate: effectiveDate || undefined, remarks },
      {
        onSuccess: () => {
          onClose()
          navigate('/app/employees', { replace: true })
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Transfer to another company" description={`${employee.fullName} will move to the company you choose, with their full 201 file.`}>
      {current && (
        <div className="flex items-center gap-2 rounded-2xl border border-line bg-bg/60 px-3.5 py-3 text-xs">
          <span className="font-semibold text-navy">{getCompanyMeta(current).short}</span>
          <ArrowRight className="size-3.5 text-muted" />
          <span className="font-semibold text-navy">{to ? getCompanyMeta(to).short : '—'}</span>
        </div>
      )}

      {targets.length === 0 ? (
        <p className="mt-4 text-sm text-muted">You don’t have access to another company to transfer them to.</p>
      ) : (
        <div className="mt-4 space-y-4">
          <div className="grid gap-2 sm:grid-cols-2">
            {targets.map((c) => {
              const meta = getCompanyMeta(c)
              return (
              <button
                key={c}
                type="button"
                onClick={() => setTo(c)}
                aria-pressed={to === c}
                className={cn(
                  'flex items-center gap-2.5 rounded-2xl border p-3 text-left transition',
                  to === c ? 'border-transparent ring-2' : 'border-line hover:bg-bg',
                )}
                style={to === c ? { ['--tw-ring-color' as string]: meta.color } : undefined}
              >
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl text-white" style={{ background: meta.gradient }}>
                  <Building2 className="size-4" />
                </span>
                <span className="min-w-0">
                  <span className="block text-[11px] font-bold text-muted">{c}</span>
                  <span className="block truncate text-sm font-semibold text-navy">{meta.short}</span>
                </span>
              </button>
              )
            })}
          </div>
          <Field label="Effective date (optional)">
            <Input type="date" value={effectiveDate} onChange={(e) => setEffectiveDate(e.target.value)} />
          </Field>
          <Field label="Remarks (optional)">
            <Textarea rows={2} value={remarks} onChange={(e) => setRemarks(e.target.value)} placeholder="e.g. Reassigned to the EBASCO fleet office" />
          </Field>
          <p className="text-xs text-muted">
            An open (computed) payroll of this company goes back to draft so it’s recomputed without them. If they’re aboard a vessel, disembark them first.
          </p>
          {transfer.isError && <p className="text-xs font-medium text-danger">{transfer.error.message}</p>}
        </div>
      )}

      <div className="mt-6 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
        <Button type="button" variant="outline" className="rounded-full" onClick={onClose}>
          Cancel
        </Button>
        {targets.length > 0 && (
          <Button type="button" className="rounded-full" disabled={!to || transfer.isPending} onClick={submit}>
            <ArrowRight className="size-4" /> {transfer.isPending ? 'Transferring…' : 'Transfer employee'}
          </Button>
        )}
      </div>
    </Dialog>
  )
}
