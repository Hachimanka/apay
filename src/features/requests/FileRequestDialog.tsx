import { useMemo, useState } from 'react'
import * as RD from '@radix-ui/react-dialog'
import {
  Briefcase,
  CalendarClock,
  Check,
  ClipboardPen,
  ClockAlert,
  Info,
  LogOut,
  Send,
  Timer,
  UserPlus,
  UserRound,
  X,
  type LucideIcon,
} from 'lucide-react'
import { EmployeePicker } from '@/components/shared/EmployeePicker'
import { Button } from '@/components/ui/Button'
import { Field, Input, Textarea } from '@/components/ui/Field'
import { useEmployees, useFileRequest } from '@/services/queries'
import type { FilingKind } from '@/services/types'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'
import { buildFilingData, filingEffect, filingLabels, type FilingForm } from './filings'

const FILING_META: { kind: FilingKind; icon: LucideIcon }[] = [
  { kind: 'no_dtr', icon: ClockAlert },
  { kind: 'dtr_discrepancy', icon: ClipboardPen },
  { kind: 'undertime', icon: LogOut },
  { kind: 'official_business', icon: Briefcase },
  { kind: 'overtime', icon: Timer },
]

/**
 * HR files a time filing on an employee's behalf (e.g. a biometric outage, or someone without AZONE access).
 * "Approve now" files and approves in one step, since HR is the approver.
 */
export function FileRequestDialog({ onClose }: { onClose: () => void }) {
  const employees = useEmployees()
  const file = useFileRequest()
  const today = manilaToday()
  const [employeeId, setEmployeeId] = useState('')
  const [reason, setReason] = useState('')
  const [approve, setApprove] = useState(true)
  const [f, setF] = useState<FilingForm>({
    kind: 'no_dtr',
    date: today,
    endDate: '',
    timeIn: '08:00',
    breakOut: '12:00',
    breakIn: '13:00',
    timeOut: '17:00',
    timeFrom: '',
    timeTo: '',
    location: '',
    hours: '',
  })
  const set = (k: keyof FilingForm) => (e: { target: { value: string } }) => setF((x) => ({ ...x, [k]: e.target.value }))

  const activeEmployees = useMemo(
    () => (employees.data ?? []).filter((e) => e.status !== 'resigned').sort((a, b) => a.fullName.localeCompare(b.fullName)),
    [employees.data],
  )

  const built = buildFilingData(f, today)
  const error = !employeeId
    ? 'Pick an employee'
    : 'error' in built
      ? built.error
      : reason.trim().length < 5
        ? 'Give a reason (at least 5 characters)'
        : null
  const [tried, setTried] = useState(false)
  const timeKinds = f.kind === 'dtr_discrepancy' || f.kind === 'no_dtr'

  return (
    <RD.Root open onOpenChange={(o) => !o && !file.isPending && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content
          onPointerDownOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest('[data-employee-picker-menu]')) e.preventDefault()
          }}
          onFocusOutside={(e) => {
            if ((e.target as HTMLElement | null)?.closest('[data-employee-picker-menu]')) e.preventDefault()
          }}
          className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[90dvh] sm:w-[94vw] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl lg:max-w-3xl"
        >
          {/* Pinned Header */}
          <div className="shrink-0 border-b border-line bg-surface px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary">
                  <UserPlus className="size-5" />
                </span>
                <div className="min-w-0">
                  <RD.Title className="text-base font-bold text-navy sm:text-lg">File for an employee</RD.Title>
                  <RD.Description className="mt-0.5 text-xs text-muted">
                    Time filings HR enters on an employee’s behalf (biometric outage, field work, or no AZONE access).
                  </RD.Description>
                </div>
              </div>

              <RD.Close
                className="rounded-xl p-1.5 text-muted transition hover:bg-primary-50 hover:text-primary focus:outline-none focus-visible:ring-3 focus-visible:ring-primary-100"
                aria-label="Close"
              >
                <X className="size-5" />
              </RD.Close>
            </div>
          </div>

          {/* Scrollable Form Body */}
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={(e) => {
              e.preventDefault()
              setTried(true)
              if (error || 'error' in built) return
              file.mutate({ employeeId, kind: f.kind, details: reason.trim(), data: built.data, approve }, { onSuccess: onClose })
            }}
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] sm:px-6 sm:py-5">
              {/* Panel 1: Employee & Filing Type */}
              <section className="rounded-2xl border border-line bg-bg/55 p-4">
                <div className="mb-3.5 flex items-center gap-2 border-b border-line pb-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <UserRound className="size-3.5" />
                  </span>
                  <h3 className="text-xs font-bold tracking-wide text-navy uppercase">Employee & filing type</h3>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <span className="mb-1.5 block text-sm font-semibold text-navy">Employee</span>
                    <EmployeePicker employees={activeEmployees} value={employeeId} onChange={setEmployeeId} />
                  </div>

                  {/* Visual Filing Type Pills */}
                  <div>
                    <span className="mb-1.5 block text-sm font-semibold text-navy">Filing type</span>
                    <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5" role="radiogroup" aria-label="Filing type">
                      {FILING_META.map(({ kind, icon: Icon }) => {
                        const active = f.kind === kind
                        return (
                          <button
                            key={kind}
                            type="button"
                            role="radio"
                            aria-checked={active}
                            onClick={() => setF((x) => ({ ...x, kind }))}
                            className={cn(
                              'flex flex-col items-center justify-center gap-1 rounded-xl border px-2 py-2.5 text-center text-[11.5px] font-semibold transition',
                              active
                                ? 'border-primary bg-primary text-white shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-primary)_60%,transparent)]'
                                : 'border-line bg-surface text-ink hover:border-primary-200 hover:bg-primary-50/70 hover:text-primary',
                            )}
                          >
                            <Icon className="size-4 shrink-0" />
                            <span className="leading-tight">{filingLabels[kind]}</span>
                          </button>
                        )
                      })}
                    </div>

                    <p className="mt-2.5 flex items-center gap-1.5 rounded-xl bg-primary-50/70 px-3 py-2 text-xs font-medium text-primary">
                      <Info className="size-3.5 shrink-0" />
                      <span>{filingEffect[f.kind]}</span>
                    </p>
                  </div>
                </div>
              </section>

              {/* Panel 2: Date, Time & Reason */}
              <section className="rounded-2xl border border-line bg-bg/55 p-4">
                <div className="mb-3.5 flex items-center gap-2 border-b border-line pb-2.5">
                  <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <CalendarClock className="size-3.5" />
                  </span>
                  <h3 className="text-xs font-bold tracking-wide text-navy uppercase">Schedule & details</h3>
                </div>

                <div className="space-y-3.5">
                  {timeKinds && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <Field label="Date">
                        <Input type="date" max={today} value={f.date} onChange={set('date')} />
                      </Field>
                      <Field label="Time in">
                        <Input type="time" value={f.timeIn} onChange={set('timeIn')} />
                      </Field>
                      <Field label="Time out">
                        <Input type="time" value={f.timeOut} onChange={set('timeOut')} />
                      </Field>
                      <Field label="Break out (optional)">
                        <Input type="time" value={f.breakOut} onChange={set('breakOut')} />
                      </Field>
                      <Field label="Break in (optional)">
                        <Input type="time" value={f.breakIn} onChange={set('breakIn')} />
                      </Field>
                    </div>
                  )}

                  {f.kind === 'undertime' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Date">
                        <Input type="date" max={today} value={f.date} onChange={set('date')} />
                      </Field>
                      <Field label="Left at">
                        <Input type="time" value={f.timeOut} onChange={set('timeOut')} />
                      </Field>
                    </div>
                  )}

                  {f.kind === 'overtime' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <Field label="Date">
                        <Input type="date" max={today} value={f.date} onChange={set('date')} />
                      </Field>
                      <Field label="Overtime hours">
                        <Input
                          type="number"
                          min={0.5}
                          max={16}
                          step={0.5}
                          inputMode="decimal"
                          placeholder="e.g. 2"
                          value={f.hours}
                          onChange={set('hours')}
                        />
                      </Field>
                    </div>
                  )}

                  {f.kind === 'official_business' && (
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                      <Field label="From">
                        <Input type="date" value={f.date} onChange={set('date')} />
                      </Field>
                      <Field label="To">
                        <Input type="date" min={f.date} value={f.endDate || f.date} onChange={set('endDate')} />
                      </Field>
                      <Field label="Time from (optional)">
                        <Input type="time" value={f.timeFrom} onChange={set('timeFrom')} />
                      </Field>
                      <Field label="Time to (optional)">
                        <Input type="time" value={f.timeTo} onChange={set('timeTo')} />
                      </Field>
                      <div className="sm:col-span-2 lg:col-span-4">
                        <Field label="Place / destination">
                          <Input placeholder="e.g. Pier 4, Cebu City" value={f.location} onChange={set('location')} />
                        </Field>
                      </div>
                    </div>
                  )}

                  <Field label="Reason">
                    <Textarea
                      className="min-h-[72px]"
                      placeholder="e.g. Biometric device was down during morning shift"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  </Field>
                </div>
              </section>
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 border-t border-line bg-surface px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
              {((tried && error) || file.error) && (
                <p className="mb-2.5 rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">
                  {file.error?.message ?? error}
                </p>
              )}

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <label className="flex cursor-pointer items-center gap-2.5 text-xs font-medium text-ink">
                  <input
                    type="checkbox"
                    className="size-4 accent-primary"
                    checked={approve}
                    onChange={(e) => setApprove(e.target.checked)}
                  />
                  <span>
                    <strong className="font-semibold text-navy">Approve now</strong>
                    <span className="text-muted"> — otherwise waits in Pending</span>
                  </span>
                </label>

                <div className="flex shrink-0 items-center justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" className="h-9 px-4" onClick={onClose} disabled={file.isPending}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" className="h-9 px-5" disabled={file.isPending}>
                    {approve ? <Check className="size-4" /> : <Send className="size-4" />}
                    {file.isPending ? 'Saving…' : approve ? 'File & approve' : 'Submit filing'}
                  </Button>
                </div>
              </div>
            </div>
          </form>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
