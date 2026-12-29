import { useState, type ReactNode } from 'react'
import * as RD from '@radix-ui/react-dialog'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import Decimal from 'decimal.js'
import { Banknote, BriefcaseBusiness, Info, UserRound, X, type LucideIcon } from 'lucide-react'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { EmploymentBadge } from '@/components/shared/StatusBadges'
import { useSaveEmployee, useShifts } from '@/services/queries'
import { shiftSummary } from '@/features/settings/ShiftCodes'
import type { EmployeeProfile } from '@/services/types'
import { dailyRate, hourlyRate } from '@/lib/payroll'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import { useCompany } from '@/store/company'
import { DepartmentOptions } from './DepartmentOptions'
import {
  employeeEditSchema,
  employmentTypes,
  parseSkills,
  taxStatusLabels,
  taxStatusOptions,
  type EmployeeEditValues,
} from './employeeForm'
import { civilStatusLabels, genderLabels, payBasisLabels } from './records'

type SectionTab = 'all' | 'personal' | 'employment' | 'compensation'

const PERSONAL_FIELDS: (keyof EmployeeEditValues)[] = [
  'firstName',
  'lastName',
  'middleName',
  'birthday',
  'gender',
  'civilStatus',
  'spouseName',
  'address',
  'permanentAddress',
  'skills',
]
const EMPLOYMENT_FIELDS: (keyof EmployeeEditValues)[] = [
  'employeeNo',
  'email',
  'position',
  'department',
  'level',
  'employmentType',
  'status',
  'hireDate',
  'shiftId',
]
const COMP_FIELDS: (keyof EmployeeEditValues)[] = ['monthlyBasic', 'payBasis', 'taxStatus']

/** Edit an existing employee's master data and HRIS profile. (New employees are added on their own page, which also creates the AZONE account.) */
export function EmployeeDialog({ employee, onClose }: { employee: EmployeeProfile; onClose: () => void }) {
  const company = useCompany((s) => s.company)
  const save = useSaveEmployee()
  const [section, setSection] = useState<SectionTab>('all')
  const {
    register,
    handleSubmit,
    watch,
    formState: { errors, isDirty },
  } = useForm<EmployeeEditValues>({
    resolver: zodResolver(employeeEditSchema),
    defaultValues: {
      ...employee,
      middleName: employee.middleName ?? '',
      level: employee.level ?? '',
      payBasis: employee.payBasis ?? 'monthly',
      gender: employee.gender ?? '',
      civilStatus: employee.civilStatus ?? '',
      birthday: employee.birthday ?? '',
      address: employee.address ?? '',
      permanentAddress: employee.permanentAddress ?? '',
      spouseName: employee.spouseName ?? '',
      skills: (employee.skills ?? []).join(', '),
      shiftId: employee.shiftId ?? '',
    },
  })
  const shifts = useShifts()
  // Active shifts, plus the current one even if it was since made inactive
  const shiftOptions = (shifts.data ?? []).filter((s) => s.active || s.id === employee.shiftId)

  const watchedBasic = watch('monthlyBasic')
  const validBasic = /^\d+(\.\d{1,2})?$/.test((watchedBasic ?? '').trim()) ? watchedBasic.trim() : null

  const personalErrors = PERSONAL_FIELDS.filter((k) => errors[k]).length
  const employmentErrors = EMPLOYMENT_FIELDS.filter((k) => errors[k]).length
  const compErrors = COMP_FIELDS.filter((k) => errors[k]).length

  const onSubmit = handleSubmit(
    async (v) => {
      await save.mutateAsync({
        ...v,
        id: employee.id,
        monthlyBasic: Number(v.monthlyBasic).toFixed(2),
        skills: parseSkills(v.skills),
        shiftId: v.shiftId || null,
        bank: employee.bank,
        govIds: employee.govIds,
      })
      onClose()
    },
    (errs) => {
      // If a hidden section has validation errors, jump to it automatically so the user sees them immediately
      if (section !== 'all') {
        const keys = Object.keys(errs) as (keyof EmployeeEditValues)[]
        if (keys.some((k) => PERSONAL_FIELDS.includes(k))) setSection('personal')
        else if (keys.some((k) => EMPLOYMENT_FIELDS.includes(k))) setSection('employment')
        else if (keys.some((k) => COMP_FIELDS.includes(k))) setSection('compensation')
      }
    },
  )

  const showPersonal = section === 'all' || section === 'personal'
  const showEmployment = section === 'all' || section === 'employment'
  const showComp = section === 'all' || section === 'compensation'

  return (
    <RD.Root open onOpenChange={(o) => !o && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[88dvh] sm:w-[94vw] sm:max-w-3xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl lg:max-w-4xl">
          {/* Pinned Header */}
          <div className="shrink-0 border-b border-line bg-surface px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex min-w-0 items-center gap-3.5">
                <Avatar name={employee.fullName} src={employee.avatarUrl} className="size-11 shrink-0 text-sm ring-2 sm:size-12" />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <RD.Title className="truncate text-base font-bold text-navy sm:text-lg">Edit {employee.fullName}</RD.Title>
                    <EmploymentBadge status={employee.status} />
                  </div>
                  <RD.Description className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted">
                    <span className="font-semibold text-ink">{employee.employeeNo}</span>
                    <span>·</span>
                    <span>{employee.position}</span>
                    <span>·</span>
                    <span>Hired {formatDate(employee.hireDate)}</span>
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

            {/* Section filter pills */}
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Edit sections">
              <SectionTabButton label="All fields" active={section === 'all'} onClick={() => setSection('all')} />
              <SectionTabButton
                label="Personal"
                icon={UserRound}
                active={section === 'personal'}
                errorCount={personalErrors}
                onClick={() => setSection('personal')}
              />
              <SectionTabButton
                label="Employment"
                icon={BriefcaseBusiness}
                active={section === 'employment'}
                errorCount={employmentErrors}
                onClick={() => setSection('employment')}
              />
              <SectionTabButton
                label="Compensation"
                icon={Banknote}
                active={section === 'compensation'}
                errorCount={compErrors}
                onClick={() => setSection('compensation')}
              />
              {isDirty && (
                <Badge size="sm" tone="warning" className="ml-auto">
                  Unsaved changes
                </Badge>
              )}
            </div>
          </div>

          {/* Scrollable Form Body */}
          <form id="edit-employee-form" onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] sm:px-6 sm:py-5">
              {/* Section 1: Personal information */}
              {showPersonal && (
                <FormSection
                  icon={UserRound}
                  title="Personal information"
                  description="Core identity, addresses, family details and skills."
                >
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="First name" error={errors.firstName?.message}>
                      <Input {...register('firstName')} />
                    </Field>
                    <Field label="Middle name" error={errors.middleName?.message}>
                      <Input placeholder="Optional" {...register('middleName')} />
                    </Field>
                    <Field label="Last name" error={errors.lastName?.message}>
                      <Input {...register('lastName')} />
                    </Field>
                    <Field label="Date of birth">
                      <Input type="date" {...register('birthday')} />
                    </Field>
                    <Field label="Gender">
                      <Select {...register('gender')}>
                        <option value="">Not specified</option>
                        {Object.entries(genderLabels).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Civil status">
                      <Select {...register('civilStatus')}>
                        <option value="">Not specified</option>
                        {Object.entries(civilStatusLabels).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <Field label="Spouse's name" error={errors.spouseName?.message}>
                        <Input placeholder="Leave blank if not applicable" {...register('spouseName')} />
                      </Field>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <div className="grid grid-cols-1 gap-3.5 md:grid-cols-2">
                        <Field label="Present address" error={errors.address?.message}>
                          <Textarea className="min-h-[72px]" placeholder="Current residential address" {...register('address')} />
                        </Field>
                        <Field label="Permanent address" error={errors.permanentAddress?.message}>
                          <Textarea className="min-h-[72px]" placeholder="Permanent home address" {...register('permanentAddress')} />
                        </Field>
                      </div>
                    </div>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <Field label="Skills (comma-separated)" error={errors.skills?.message}>
                        <Input placeholder="e.g. Excel, Forklift operation, Welding" {...register('skills')} />
                      </Field>
                    </div>
                  </div>
                </FormSection>
              )}

              {/* Section 2: Employment */}
              {showEmployment && (
                <FormSection
                  icon={BriefcaseBusiness}
                  title="Employment & schedule"
                  description="Role assignment, reporting department, work shift and status."
                >
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 lg:grid-cols-3">
                    <Field label="Employee No." error={errors.employeeNo?.message}>
                      <Input {...register('employeeNo')} />
                    </Field>
                    <div className="sm:col-span-1 lg:col-span-2">
                      <Field label="Work email (AZONE sign-in)" error={errors.email?.message}>
                        <Input type="email" {...register('email')} />
                      </Field>
                    </div>
                    <Field label="Position title" error={errors.position?.message}>
                      <Input {...register('position')} />
                    </Field>
                    <Field label="Department">
                      <Select {...register('department')}>
                        <DepartmentOptions company={company} current={employee.department} />
                      </Select>
                    </Field>
                    <Field label="Job level / rank" error={errors.level?.message}>
                      <Input placeholder="e.g. Rank & File, Supervisor" {...register('level')} />
                    </Field>
                    <Field label="Employment type">
                      <Select {...register('employmentType')}>
                        {employmentTypes.map((t) => (
                          <option key={t}>{t}</option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Status">
                      <Select {...register('status')}>
                        <option value="active">Active</option>
                        <option value="on_leave">On leave</option>
                        <option value="resigned">Resigned</option>
                      </Select>
                    </Field>
                    <Field label="Hire date" error={errors.hireDate?.message}>
                      <Input type="date" {...register('hireDate')} />
                    </Field>
                    <div className="sm:col-span-2 lg:col-span-3">
                      <Field label="Assigned shift">
                        <Select {...register('shiftId')} disabled={!shifts.data}>
                          <option value="">Company default (Mon–Fri)</option>
                          {shiftOptions.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.code} · {s.name} — {shiftSummary(s)}
                            </option>
                          ))}
                        </Select>
                      </Field>
                    </div>
                  </div>
                </FormSection>
              )}

              {/* Section 3: Compensation */}
              {showComp && (
                <FormSection
                  icon={Banknote}
                  title="Compensation & tax"
                  description="Base rate used in payroll computation. Equivalent rates update live below."
                >
                  <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-3">
                    <Field label="Monthly basic (₱)" error={errors.monthlyBasic?.message}>
                      <Input inputMode="decimal" placeholder="25000.00" {...register('monthlyBasic')} />
                    </Field>
                    <Field label="Pay basis">
                      <Select {...register('payBasis')}>
                        {Object.entries(payBasisLabels).map(([v, l]) => (
                          <option key={v} value={v}>
                            {l}
                          </option>
                        ))}
                      </Select>
                    </Field>
                    <Field label="Tax status">
                      <Select {...register('taxStatus')}>
                        {taxStatusOptions(employee.taxStatus).map((t) => (
                          <option key={t} value={t}>
                            {taxStatusLabels[t]}
                          </option>
                        ))}
                      </Select>
                    </Field>
                  </div>

                  {/* Live calculated rate preview */}
                  <div className="mt-3.5 grid grid-cols-3 divide-x divide-line rounded-xl border border-line bg-surface px-3 py-2.5">
                    <RatePreview
                      label="Semi-monthly"
                      value={validBasic ? formatPeso(new Decimal(validBasic).div(2).toFixed(2)) : '—'}
                    />
                    <RatePreview
                      label="Daily rate"
                      value={validBasic ? formatPeso(dailyRate(validBasic).toFixed(2)) : '—'}
                    />
                    <RatePreview
                      label="Hourly rate"
                      value={validBasic ? formatPeso(hourlyRate(validBasic).toFixed(2)) : '—'}
                    />
                  </div>
                </FormSection>
              )}
            </div>

            {/* Pinned Action Footer */}
            <div className="shrink-0 border-t border-line bg-surface px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
              {save.isError && (
                <p className="mb-2.5 rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{save.error.message}</p>
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="flex items-center gap-1.5 text-[11.5px] text-muted">
                  <Info className="size-3.5 shrink-0 text-primary" />
                  <span>Changes to position, department, level, type, status or rate are recorded in movement history.</span>
                </p>
                <div className="flex shrink-0 items-center justify-end gap-2">
                  <Button type="button" variant="ghost" size="sm" className="h-9 px-4" onClick={onClose} disabled={save.isPending}>
                    Cancel
                  </Button>
                  <Button type="submit" size="sm" className="h-9 px-5" disabled={save.isPending}>
                    {save.isPending ? 'Saving…' : 'Save changes'}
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

function SectionTabButton({
  label,
  icon: Icon,
  active,
  errorCount = 0,
  onClick,
}: {
  label: string
  icon?: LucideIcon
  active: boolean
  errorCount?: number
  onClick: () => void
}) {
  return (
    <button
      type="button"
      role="tab"
      aria-selected={active}
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold transition',
        active
          ? 'bg-primary text-white shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-primary)_60%,transparent)]'
          : 'bg-bg text-ink hover:bg-primary-50 hover:text-primary',
      )}
    >
      {Icon && <Icon className="size-3.5" />}
      <span>{label}</span>
      {errorCount > 0 && (
        <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold', active ? 'bg-white/25 text-white' : 'bg-danger text-white')}>
          {errorCount}
        </span>
      )}
    </button>
  )
}

function FormSection({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: LucideIcon
  title: string
  description: string
  children: ReactNode
}) {
  return (
    <section className="rounded-2xl border border-line bg-bg/55 p-4 sm:p-5">
      <div className="mb-4 flex items-center gap-2.5 border-b border-line pb-3">
        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
          <Icon className="size-4" />
        </span>
        <div className="min-w-0">
          <h3 className="text-sm font-bold text-navy">{title}</h3>
          <p className="text-[11.5px] text-muted">{description}</p>
        </div>
      </div>
      {children}
    </section>
  )
}

function RatePreview({ label, value }: { label: string; value: string }) {
  return (
    <div className="px-3 first:pl-1 last:pr-1">
      <p className="text-[10px] font-semibold tracking-wider text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-xs font-bold text-navy tabular-nums sm:text-[13px]">{value}</p>
    </div>
  )
}
