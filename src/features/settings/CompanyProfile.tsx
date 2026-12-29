import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Archive, Building2, Pencil, Plus, RotateCcw, Save, Users } from 'lucide-react'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Misc'
import { CompanyDialog } from '@/features/settings/CompanyDialog'
import { companyBadgeCode, getCompanyMeta } from '@/lib/companies'
import {
  useAllCompanies,
  useCompanyProfile,
  useSaveCompanyProfile,
  useUpdateCompany,
  type CompanyOption,
  type CompanyProfile as Profile,
} from '@/services/companies'
import { useOpenCompany } from '@/services/useOpenCompany'
import { useAuth } from '@/store/auth'
import { useCompany } from '@/store/company'

type Values = Omit<Profile, 'code'>

/**
 * The active company's letterhead & employer registration numbers, plus HR's dynamic Companies registry
 * to add new companies, rename/recolor existing ones, or archive/reactivate them.
 */
export function CompanyProfile({ canManage }: { canManage: boolean }) {
  const { data } = useCompanyProfile()
  const save = useSaveCompanyProfile()
  const { register, handleSubmit, reset, formState } = useForm<Values>()

  const isHr = useAuth((s) => s.session?.user.role) === 'hr'
  const activeCompany = useCompany((s) => s.company)
  const { data: allCompanies } = useAllCompanies()
  const updateCompany = useUpdateCompany()
  const openCompany = useOpenCompany()
  const [dialogCompany, setDialogCompany] = useState<'new' | CompanyOption | null>(null)

  useEffect(() => {
    if (data) {
      const { code: _code, ...values } = data
      reset(values)
    }
  }, [data, reset])

  return (
    <div className="space-y-5">
      {/* Active Company Letterhead & Employer Numbers */}
      <div className="card overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
              <Building2 className="size-4.5" />
            </span>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-[15px] font-extrabold text-navy">Company profile</h2>
                {data && <span className="rounded-full bg-primary-50 px-2 py-0.5 text-[10px] font-bold text-primary">{data.code}</span>}
                {formState.isDirty && <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[10px] font-bold text-warning">Unsaved changes</span>}
              </div>
              <p className="text-xs text-muted">
                Letterhead and employer numbers of {data ? getCompanyMeta(data.code).name : 'this company'} — used on its payslips and government reports.
              </p>
            </div>
          </div>
        </div>

        {!data ? (
          <div className="p-5">
            <Skeleton className="h-64" />
          </div>
        ) : (
          <form onSubmit={handleSubmit((v) => save.mutate(v, { onSuccess: (p) => reset((({ code: _c, ...rest }) => rest)(p)) }))} className="grid gap-4 p-5 sm:grid-cols-6">
            <div className="sm:col-span-6">
              <Field label="Registered name">
                <Input disabled={!canManage} {...register('name', { required: true })} />
              </Field>
            </div>
            <div className="sm:col-span-4">
              <Field label="Address">
                <Input disabled={!canManage} {...register('address')} />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <Field label="Contact">
                <Input disabled={!canManage} {...register('contact')} />
              </Field>
            </div>
            <div className="sm:col-span-3 lg:col-span-3">
              <Field label="TIN">
                <Input disabled={!canManage} placeholder="000-000-000-000" {...register('tin')} />
              </Field>
            </div>
            <div className="sm:col-span-3 lg:col-span-3">
              <Field label="SSS employer no.">
                <Input disabled={!canManage} {...register('sss')} />
              </Field>
            </div>
            <div className="sm:col-span-3">
              <Field label="PhilHealth employer no.">
                <Input disabled={!canManage} {...register('philhealth')} />
              </Field>
            </div>
            <div className="sm:col-span-3">
              <Field label="Pag-IBIG employer no.">
                <Input disabled={!canManage} {...register('pagibig')} />
              </Field>
            </div>

            {save.isError && <p className="text-xs font-medium text-danger sm:col-span-6">{save.error.message}</p>}
            {canManage && (
              <div className="flex justify-end sm:col-span-6">
                <Button type="submit" size="sm" disabled={save.isPending || !formState.isDirty}>
                  <Save className="size-4" /> {save.isPending ? 'Saving…' : 'Save company profile'}
                </Button>
              </div>
            )}
          </form>
        )}
      </div>

      {/* Dynamic Companies Registry (HR can add new companies anytime) */}
      {canManage && (
        <div className="card overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
            <div className="flex items-center gap-2.5">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                <Building2 className="size-4.5" />
              </span>
              <div>
                <h2 className="text-[15px] font-extrabold text-navy">Companies ({allCompanies?.length ?? 0})</h2>
                <p className="text-xs text-muted">
                  Each company is a separate employer workspace with its own employees, payroll, and theme color.
                </p>
              </div>
            </div>

            {isHr && (
              <Button size="sm" onClick={() => setDialogCompany('new')}>
                <Plus className="size-4" /> Add company
              </Button>
            )}
          </div>

          {!allCompanies ? (
            <div className="space-y-2.5 p-5">
              {Array.from({ length: 3 }, (_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-xl" />
              ))}
            </div>
          ) : (
            <div className="divide-y divide-line">
              {allCompanies.map((c) => {
                const meta = getCompanyMeta(c.code)
                const isCurrent = c.code === activeCompany
                return (
                  <div key={c.code} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-bg/50">
                    <div className="flex min-w-0 items-center gap-3">
                      <span
                        className="flex size-10 shrink-0 items-center justify-center rounded-xl text-[11px] font-extrabold text-white"
                        style={{ background: meta.gradient }}
                      >
                        {companyBadgeCode(c.code)}
                      </span>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="truncate text-sm font-bold text-navy">{c.name}</span>
                          <Badge size="sm" tone="neutral">
                            {c.code}
                          </Badge>
                          {isCurrent && (
                            <Badge size="sm" tone="primary">
                              Active workspace
                            </Badge>
                          )}
                          {!c.active && (
                            <Badge size="sm" tone="warning">
                              Archived
                            </Badge>
                          )}
                        </div>
                        <p className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-muted">
                          <span className="inline-flex items-center gap-1">
                            <Users className="size-3" /> {c.employees} active {c.employees === 1 ? 'employee' : 'employees'}
                          </span>
                          <span>·</span>
                          <span className="inline-flex items-center gap-1">
                            <span className="size-2 rounded-full" style={{ background: meta.color }} />
                            {meta.colorName} theme
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {c.active && !isCurrent && (
                        <Button variant="soft" size="sm" className="h-8 px-2.5 text-xs" onClick={() => openCompany(c.code, 'switch')}>
                          Open
                        </Button>
                      )}
                      {isHr && (
                        <>
                          <Button variant="outline" size="sm" className="h-8 px-2.5 text-xs" onClick={() => setDialogCompany(c)}>
                            <Pencil className="size-3.5" /> Edit
                          </Button>
                          {!isCurrent && (
                            <Button
                              variant="ghost"
                              size="sm"
                              className="h-8 px-2.5 text-xs"
                              disabled={updateCompany.isPending}
                              onClick={() => updateCompany.mutate({ code: c.code, active: !c.active })}
                            >
                              {c.active ? (
                                <>
                                  <Archive className="size-3.5" /> Archive
                                </>
                              ) : (
                                <>
                                  <RotateCcw className="size-3.5" /> Restore
                                </>
                              )}
                            </Button>
                          )}
                        </>
                      )}
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {updateCompany.isError && <p className="border-t border-line px-5 py-3 text-xs font-medium text-danger">{updateCompany.error.message}</p>}
        </div>
      )}

      {dialogCompany && (
        <CompanyDialog
          company={dialogCompany === 'new' ? undefined : dialogCompany}
          onClose={() => setDialogCompany(null)}
        />
      )}
    </div>
  )
}
