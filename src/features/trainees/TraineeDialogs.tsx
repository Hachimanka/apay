import { useState, type FormEvent, type ReactNode } from 'react'
import * as RD from '@radix-ui/react-dialog'
import { Briefcase, GraduationCap, UserRound, Wrench, X } from 'lucide-react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select } from '@/components/ui/Field'
import { DepartmentOptions } from '@/features/employees/DepartmentOptions'
import { useTraineeMutations } from '@/services/queries'
import type { Trainee, TraineeDay, TraineeDayInput, TraineeDayStatus, TraineeInput, TraineeKind, TraineeStatus } from '@/services/types'
import { formatMinutes, manilaToday, punchError, punchKeys, punchLabels, renderedMinutes } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'
import { useCompany } from '@/store/company'
import { blankTrainee, dayStatusMeta, dayToInput, errorText, kindLabels, traineeStatusMeta } from './shared'

function Footer({ error, busy, onCancel, submit, extra }: { error?: unknown; busy: boolean; onCancel: () => void; submit: ReactNode; extra?: ReactNode }) {
  return (
    <>
      {error ? <p className="rounded-xl bg-danger-50 px-3 py-2 text-sm font-medium text-danger">{errorText(error)}</p> : null}
      <div className="flex items-center justify-end gap-2 pt-1">
        {extra}
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy}>
          {busy ? 'Saving…' : submit}
        </Button>
      </div>
    </>
  )
}

function CompactField({ label, required, className, children }: { label: string; required?: boolean; className?: string; children: ReactNode }) {
  return (
    <label className={cn('block', className)}>
      <span className="mb-1 block text-xs font-semibold text-navy">
        {label}
        {required && <span className="ml-0.5 text-danger">*</span>}
      </span>
      {children}
    </label>
  )
}

const inputCls = 'h-9 py-0 text-[13px]'

/* --------------------------------- Trainee --------------------------------- */

export function TraineeDialog({ trainee, kind, onClose, onSaved }: { trainee: Trainee | 'new'; kind: TraineeKind; onClose: () => void; onSaved?: (t: Trainee) => void }) {
  const company = useCompany((s) => s.company)
  const { save } = useTraineeMutations()
  const [t, setT] = useState<TraineeInput>(() => {
    if (trainee === 'new') return blankTrainee(kind)
    const { fullName: _f, daysPresent: _d, absences: _a, excused: _e, hours: _h, lastAttendance: _l, progress: _p, ...rest } = trainee
    return rest
  })
  const set = <K extends keyof TraineeInput>(k: K, val: TraineeInput[K]) => setT((x) => ({ ...x, [k]: val }))
  const ojt = t.kind === 'ojt'
  const HeaderIcon = ojt ? GraduationCap : Wrench

  function submit(e: FormEvent) {
    e.preventDefault()
    save.mutate(t, {
      onSuccess: (saved) => {
        onSaved?.(saved)
        onClose()
      },
    })
  }

  return (
    <RD.Root open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[94dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[95vw] sm:max-w-4xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          {/* Header with icon, segmented Type toggle & close */}
          <div className="shrink-0 border-b border-line bg-surface px-5 py-3.5 sm:px-6">
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                  <HeaderIcon className="size-4.5" />
                </span>
                <div className="min-w-0">
                  <RD.Title className="truncate text-base font-bold text-navy sm:text-lg">
                    {trainee === 'new' ? `Add ${ojt ? 'intern / OJT' : 'apprentice'}` : `${t.firstName} ${t.lastName}`}
                  </RD.Title>
                  <RD.Description className="truncate text-xs text-muted">
                    {trainee === 'new'
                      ? 'Attendance only — no payroll or AZONE account.'
                      : kindLabels[t.kind]}
                  </RD.Description>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {/* Type segmented pill */}
                <div role="radiogroup" aria-label="Trainee type" className="hidden rounded-xl border border-line bg-bg p-0.5 sm:inline-flex">
                  {(['apprentice', 'ojt'] as const).map((k) => {
                    const active = t.kind === k
                    return (
                      <button
                        key={k}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        onClick={() => set('kind', k)}
                        className={cn(
                          'rounded-lg px-2.5 py-1 text-xs font-semibold transition',
                          active ? 'bg-primary text-white shadow-xs' : 'text-muted hover:text-navy',
                        )}
                      >
                        {kindLabels[k]}
                      </button>
                    )
                  })}
                </div>
                <RD.Close
                  className="rounded-xl p-1.5 text-muted transition hover:bg-primary-50 hover:text-primary"
                  aria-label="Close"
                >
                  <X className="size-4.5" />
                </RD.Close>
              </div>
            </div>
          </div>

          <form onSubmit={submit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-5 py-3.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:px-6 sm:py-4">
              {/* Mobile type toggle */}
              <div className="grid grid-cols-2 gap-1.5 rounded-xl border border-line bg-bg p-1 sm:hidden">
                {(['apprentice', 'ojt'] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => set('kind', k)}
                    className={cn(
                      'rounded-lg py-1.5 text-xs font-semibold transition',
                      t.kind === k ? 'bg-primary text-white shadow-xs' : 'text-muted',
                    )}
                  >
                    {kindLabels[k]}
                  </button>
                ))}
              </div>

              {/* Section 1: Personal & Placement */}
              <section className="rounded-2xl border border-line bg-bg/45 p-3.5">
                <div className="mb-2.5 flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <UserRound className="size-3.5" />
                  </span>
                  <h3 className="text-[11px] font-bold tracking-wider text-navy uppercase">Personal & placement</h3>
                </div>
                <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-12">
                  <CompactField label="First name" required className="sm:col-span-4">
                    <Input autoFocus className={inputCls} placeholder="e.g. Juan" value={t.firstName} onChange={(e) => set('firstName', e.target.value)} required />
                  </CompactField>
                  <CompactField label="Middle name" className="sm:col-span-4">
                    <Input className={inputCls} placeholder="Optional" value={t.middleName} onChange={(e) => set('middleName', e.target.value)} />
                  </CompactField>
                  <CompactField label="Last name" required className="sm:col-span-4">
                    <Input className={inputCls} placeholder="e.g. Dela Cruz" value={t.lastName} onChange={(e) => set('lastName', e.target.value)} required />
                  </CompactField>

                  <CompactField label="Email" className="sm:col-span-4">
                    <Input className={inputCls} type="email" placeholder="name@email.com" value={t.email} onChange={(e) => set('email', e.target.value)} />
                  </CompactField>
                  <CompactField label="Phone" className="sm:col-span-4">
                    <Input className={inputCls} placeholder="+63 917…" value={t.phone} onChange={(e) => set('phone', e.target.value)} />
                  </CompactField>
                  <CompactField label="Department" className="sm:col-span-4">
                    <Select className={inputCls} value={t.department} onChange={(e) => set('department', e.target.value)}>
                      <option value="">Select department…</option>
                      <DepartmentOptions company={company} current={t.department} />
                    </Select>
                  </CompactField>

                  <CompactField label="Supervisor" className="sm:col-span-3">
                    <Input className={inputCls} placeholder="Name or title" value={t.supervisor} onChange={(e) => set('supervisor', e.target.value)} />
                  </CompactField>
                  <CompactField label="Status" className="sm:col-span-2">
                    <Select className={inputCls} value={t.status} onChange={(e) => set('status', e.target.value as TraineeStatus)}>
                      {Object.entries(traineeStatusMeta).map(([k, m]) => (
                        <option key={k} value={k}>
                          {m.label}
                        </option>
                      ))}
                    </Select>
                  </CompactField>
                  <CompactField label="Start date" required className="sm:col-span-3">
                    <Input className={inputCls} type="date" value={t.startDate} onChange={(e) => set('startDate', e.target.value)} required />
                  </CompactField>
                  <CompactField label="End date" className="sm:col-span-2">
                    <Input className={inputCls} type="date" value={t.endDate ?? ''} min={t.startDate || undefined} onChange={(e) => set('endDate', e.target.value || null)} />
                  </CompactField>
                  <CompactField label="Req. hours" className="sm:col-span-2">
                    <Input
                      className={inputCls}
                      type="number"
                      min={1}
                      placeholder="None"
                      value={t.requiredHours ?? ''}
                      onChange={(e) => set('requiredHours', e.target.value ? Math.max(1, Math.round(Number(e.target.value))) : null)}
                    />
                  </CompactField>
                </div>
              </section>

              {/* Section 2: Apprenticeship / School + Remarks */}
              <section className="rounded-2xl border border-line bg-bg/45 p-3.5">
                <div className="mb-2.5 flex items-center gap-2">
                  <span className="flex size-6 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <Briefcase className="size-3.5" />
                  </span>
                  <h3 className="text-[11px] font-bold tracking-wider text-navy uppercase">{ojt ? 'School & notes' : 'Apprenticeship & notes'}</h3>
                </div>
                {ojt ? (
                  <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-12">
                    <CompactField label="School" className="sm:col-span-4">
                      <Input className={inputCls} placeholder="University / college" value={t.school} onChange={(e) => set('school', e.target.value)} />
                    </CompactField>
                    <CompactField label="Course & year" className="sm:col-span-4">
                      <Input className={inputCls} value={t.course} onChange={(e) => set('course', e.target.value)} placeholder="e.g. BSIT – 4th year" />
                    </CompactField>
                    <CompactField label="Coordinator" className="sm:col-span-4">
                      <Input className={inputCls} placeholder="School coordinator" value={t.coordinator} onChange={(e) => set('coordinator', e.target.value)} />
                    </CompactField>
                    <CompactField label="Coordinator contact" className="sm:col-span-4">
                      <Input className={inputCls} value={t.coordinatorContact} onChange={(e) => set('coordinatorContact', e.target.value)} placeholder="Email or phone" />
                    </CompactField>
                    <CompactField label="Remarks" className="sm:col-span-8">
                      <Input className={inputCls} value={t.remarks} onChange={(e) => set('remarks', e.target.value)} placeholder="Optional notes or schedule details" />
                    </CompactField>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-x-3 gap-y-2.5 sm:grid-cols-12">
                    <CompactField label="Trade / qualification" className="sm:col-span-5">
                      <Input className={inputCls} value={t.trade} onChange={(e) => set('trade', e.target.value)} placeholder="e.g. Shielded Metal Arc Welding NC II" />
                    </CompactField>
                    <CompactField label="TESDA agreement no." className="sm:col-span-3">
                      <Input className={inputCls} placeholder="Optional" value={t.agreementNo} onChange={(e) => set('agreementNo', e.target.value)} />
                    </CompactField>
                    <CompactField label="Remarks" className="sm:col-span-4">
                      <Input className={inputCls} value={t.remarks} onChange={(e) => set('remarks', e.target.value)} placeholder="Optional notes" />
                    </CompactField>
                  </div>
                )}
              </section>
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 border-t border-line bg-surface px-5 py-3 sm:px-6">
              {save.error ? (
                <p className="mb-2.5 rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{errorText(save.error)}</p>
              ) : null}
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={save.isPending}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" disabled={save.isPending}>
                  {save.isPending ? 'Saving…' : trainee === 'new' ? `Add ${ojt ? 'intern / OJT' : 'apprentice'}` : 'Save changes'}
                </Button>
              </div>
            </div>
          </form>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}

/* ------------------------------ Attendance day ------------------------------ */

export function DayDialog({ trainee, day, onClose }: { trainee: Trainee; day: TraineeDay | 'new'; onClose: () => void }) {
  const { saveDays, removeDay } = useTraineeMutations()
  const today = manilaToday()
  const [d, setD] = useState<TraineeDayInput>(() =>
    day === 'new'
      ? { date: today < trainee.startDate ? trainee.startDate : today, status: 'present', timeIn: '08:00', breakOut: '12:00', breakIn: '13:00', timeOut: '17:00', remarks: '' }
      : dayToInput(day),
  )
  const present = d.status === 'present'
  const punches = { timeIn: d.timeIn, breakOut: d.breakOut, breakIn: d.breakIn, timeOut: d.timeOut }
  const problem = present ? punchError(punches) : null

  function submit(e: FormEvent) {
    e.preventDefault()
    if (problem) return
    const row = present ? d : { ...d, timeIn: null, breakOut: null, breakIn: null, timeOut: null }
    // Changing the date of an existing day moves it: save the new date, then drop the old one
    saveDays.mutate(
      { id: trainee.id, rows: [row] },
      {
        onSuccess: () => {
          if (day !== 'new' && day.date !== d.date) removeDay.mutate({ id: trainee.id, date: day.date })
          onClose()
        },
      },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={day === 'new' ? 'Add attendance' : 'Edit attendance'} description={trainee.fullName}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <Input type="date" value={d.date} min={trainee.startDate} max={today} onChange={(e) => setD({ ...d, date: e.target.value })} required />
          </Field>
          <Field label="Status">
            <Select value={d.status} onChange={(e) => setD({ ...d, status: e.target.value as TraineeDayStatus })}>
              {Object.entries(dayStatusMeta).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          {present &&
            punchKeys.map((k) => (
              <Field key={k} label={punchLabels[k]}>
                <Input type="time" value={d[k] ?? ''} onChange={(e) => setD({ ...d, [k]: e.target.value || null })} />
              </Field>
            ))}
        </div>
        {present && (
          <p className={problem ? 'text-sm font-medium text-danger' : 'text-sm text-muted'}>
            {problem ?? (
              <>
                Hours rendered: <span className="font-semibold text-navy">{formatMinutes(renderedMinutes(punches))}</span>
              </>
            )}
          </p>
        )}
        <Field label="Remarks">
          <Input value={d.remarks} onChange={(e) => setD({ ...d, remarks: e.target.value })} placeholder={present ? 'Optional' : 'e.g. Sick, school activity'} />
        </Field>
        <Footer
          error={saveDays.error ?? removeDay.error}
          busy={saveDays.isPending}
          onCancel={onClose}
          submit={day === 'new' ? 'Add day' : 'Save'}
          extra={
            day !== 'new' && (
              <Button
                type="button"
                variant="ghost"
                className="mr-auto text-danger hover:bg-danger-50 hover:text-danger"
                disabled={removeDay.isPending}
                onClick={() => confirm(`Remove ${day.date}?`) && removeDay.mutate({ id: trainee.id, date: day.date }, { onSuccess: onClose })}
              >
                Remove
              </Button>
            )
          }
        />
      </form>
    </Dialog>
  )
}
