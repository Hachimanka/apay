import { useState } from 'react'
import * as DM from '@radix-ui/react-dropdown-menu'
import { ArrowLeftRight, Building2, Check, ChevronsUpDown, Plus } from 'lucide-react'
import { companyBadgeCode, getCompanyMeta, type Company } from '@/lib/companies'
import { cn } from '@/lib/cn'
import { CompanyDialog } from '@/features/settings/CompanyDialog'
import { useCompanyOptions } from '@/services/companies'
import { useOpenCompany } from '@/services/useOpenCompany'
import { useAuth } from '@/store/auth'
import { useCompany } from '@/store/company'

/** Square company code in the company's color (the collapsed sidebar and the phone top bar). */
function CompanyCode({ company, className }: { company: Company; className?: string }) {
  const meta = getCompanyMeta(company)
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-xl text-[10px] font-extrabold tracking-tight text-white', className)}
      style={{ background: meta.gradient }}
    >
      {companyBadgeCode(company)}
    </span>
  )
}

/**
 * The company APAY is working in, always visible at the top of the sidebar, with a menu to switch to another
 * company (or add a new company for HR). Switching plays the company loading screen and opens that company's dashboard.
 */
export function CompanySwitcher({ variant }: { variant: 'sidebar' | 'collapsed' | 'compact' }) {
  const company = useCompany((s) => s.company)
  const role = useAuth((s) => s.session?.user.role)
  const granted = useAuth((s) => s.session?.user.companies)
  const { data: options } = useCompanyOptions()
  const open = useOpenCompany()
  const [adding, setAdding] = useState(false)

  if (!company) return null
  const isHr = role === 'hr'
  const allowedCodes: Company[] = options?.length
    ? options.map((c) => c.code)
    : granted?.length
      ? granted
      : [company]

  const meta = getCompanyMeta(company)
  const others = allowedCodes.filter((c) => c !== company)

  const trigger =
    variant === 'sidebar' ? (
      <DM.Trigger
        className="group flex w-full items-center gap-2.5 rounded-xl border border-primary-100 bg-primary-50/70 p-2 text-left transition hover:border-primary-200 hover:bg-primary-50 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
        aria-label={`Company: ${meta.name}. Switch company`}
      >
        <CompanyCode company={company} className="size-9 text-[11px]" />
        <span className="min-w-0 flex-1">
          <span className="block text-[10px] leading-tight font-bold tracking-wider text-primary uppercase">{company}</span>
          <span className="block truncate text-[12.5px] leading-tight font-semibold text-navy">{meta.short}</span>
        </span>
        <ChevronsUpDown className="size-4 shrink-0 text-primary/70 transition group-hover:text-primary" />
      </DM.Trigger>
    ) : variant === 'collapsed' ? (
      <DM.Trigger
        title={`${meta.name} — switch company`}
        aria-label={`Company: ${meta.name}. Switch company`}
        className="rounded-xl transition hover:scale-105 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
      >
        <CompanyCode company={company} className="size-9" />
      </DM.Trigger>
    ) : (
      <DM.Trigger
        aria-label={`Company: ${meta.name}. Switch company`}
        className="flex items-center gap-1.5 rounded-full border border-primary-100 bg-primary-50 py-1 pr-2 pl-1 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
      >
        <CompanyCode company={company} className="size-6 rounded-full text-[8px]" />
        <span className="text-[11px] font-bold text-primary">{company}</span>
        <ChevronsUpDown className="size-3 text-primary/70" />
      </DM.Trigger>
    )

  return (
    <>
      <DM.Root>
        {trigger}
        <DM.Portal>
          <DM.Content
            align="start"
            side={variant === 'collapsed' ? 'right' : 'bottom'}
            sideOffset={8}
            className="z-[60] w-72 rounded-2xl border border-line bg-surface p-1.5 shadow-float"
          >
            <DM.Label className="px-3 pt-2 pb-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">Working in</DM.Label>
            <div className="flex items-center gap-2.5 rounded-xl bg-primary-50 px-2.5 py-2">
              <CompanyCode company={company} className="size-8" />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-semibold text-navy">{meta.name}</span>
                <span className="block text-[11px] text-muted">{meta.colorName} theme</span>
              </span>
              <Check className="size-4 text-primary" />
            </div>

            {others.length > 0 ? (
              <>
                <DM.Separator className="my-1.5 h-px bg-line" />
                <DM.Label className="flex items-center gap-1.5 px-3 pt-1 pb-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">
                  <ArrowLeftRight className="size-3" /> Switch to
                </DM.Label>
                <div className="max-h-60 overflow-y-auto">
                  {others.map((c) => {
                    const m = getCompanyMeta(c)
                    return (
                      <DM.Item
                        key={c}
                        onSelect={() => open(c, 'switch')}
                        className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 outline-none data-highlighted:bg-bg"
                      >
                        <CompanyCode company={c} className="size-8" />
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-medium text-navy">{m.name}</span>
                          <span className="flex items-center gap-1.5 text-[11px] text-muted">
                            <span className="size-2 rounded-full" style={{ background: m.color }} /> {m.colorName} theme
                          </span>
                        </span>
                      </DM.Item>
                    )
                  })}
                </div>
              </>
            ) : (
              <p className="flex items-center gap-2 px-3 pt-2.5 pb-1.5 text-xs text-muted">
                <Building2 className="size-3.5" /> You have access to this company only.
              </p>
            )}

            {isHr && (
              <>
                <DM.Separator className="my-1.5 h-px bg-line" />
                <DM.Item
                  onSelect={() => setAdding(true)}
                  className="flex cursor-pointer items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold text-primary outline-none data-highlighted:bg-primary-50"
                >
                  <Plus className="size-4" /> Add new company
                </DM.Item>
              </>
            )}
          </DM.Content>
        </DM.Portal>
      </DM.Root>

      {adding && (
        <CompanyDialog
          onClose={() => setAdding(false)}
          onSaved={(created) => open(created.code, 'switch')}
        />
      )}
    </>
  )
}
