import { useState } from 'react'
import { Building2, Check } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input } from '@/components/ui/Field'
import { companyThemes, themePresets, type CompanyTheme } from '@/lib/companies'
import { cn } from '@/lib/cn'
import { useCreateCompany, useUpdateCompany, type CompanyOption } from '@/services/companies'

/** Add a new company dynamically or edit an existing company's name, short label, and theme color. */
export function CompanyDialog({
  company,
  onClose,
  onSaved,
}: {
  company?: CompanyOption
  onClose: () => void
  onSaved?: (saved: CompanyOption) => void
}) {
  const isEdit = !!company
  const [code, setCode] = useState(company?.code ?? '')
  const [name, setName] = useState(company?.name ?? '')
  const [short, setShort] = useState(company?.short ?? '')
  const [theme, setTheme] = useState<CompanyTheme>(company?.theme ?? 'violet')

  const create = useCreateCompany()
  const update = useUpdateCompany()
  const busy = create.isPending || update.isPending
  const err = create.error ?? update.error

  const cleanCode = code.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '')
  const codeValid = isEdit || /^[A-Z0-9][A-Z0-9_-]{1,15}$/.test(cleanCode)
  const nameValid = name.trim().length >= 2
  const preset = themePresets[theme]

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!codeValid || !nameValid) return
    if (isEdit && company) {
      const saved = await update.mutateAsync({
        code: company.code,
        name: name.trim(),
        short: short.trim() || name.trim(),
        theme,
      })
      onSaved?.(saved)
      onClose()
    } else {
      const saved = await create.mutateAsync({
        code: cleanCode,
        name: name.trim(),
        short: short.trim() || name.trim(),
        theme,
      })
      onSaved?.(saved)
      onClose()
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={isEdit ? `Edit ${company.code}` : 'Add a new company'}
      description={
        isEdit
          ? 'Update this company’s display name or color theme across APAY.'
          : 'Creates a separate employer workspace with its own employees, attendance, payroll cut-offs, and color theme.'
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {/* Live card banner preview */}
        <div className="relative overflow-hidden rounded-2xl p-4 text-white" style={{ background: preset.gradient }}>
          <div className="absolute -top-8 -right-8 size-24 rounded-full bg-white/10" />
          <div className="relative flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-extrabold tracking-wider uppercase opacity-90">{cleanCode || 'CODE'}</p>
              <p className="mt-0.5 truncate text-base font-bold">{name.trim() || 'New Company Name'}</p>
              <p className="text-[11px] opacity-80">{preset.colorName} theme</p>
            </div>
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15 backdrop-blur">
              <Building2 className="size-5" />
            </span>
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Company code">
            <Input
              value={isEdit ? company.code : code}
              disabled={isEdit}
              maxLength={16}
              placeholder="e.g. NCL"
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="font-bold uppercase"
            />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Short name (sidebar)">
              <Input
                value={short}
                maxLength={40}
                placeholder="e.g. New Cebu Logistics"
                onChange={(e) => setShort(e.target.value)}
              />
            </Field>
          </div>
        </div>

        <Field label="Registered legal name">
          <Input
            value={name}
            maxLength={120}
            required
            placeholder="e.g. New Cebu Logistics, Inc."
            onChange={(e) => setName(e.target.value)}
          />
        </Field>

        <div>
          <p className="mb-2 text-xs font-semibold text-navy">Workspace color theme</p>
          <div className="grid grid-cols-4 gap-2">
            {companyThemes.map((t) => {
              const p = themePresets[t]
              const selected = theme === t
              return (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTheme(t)}
                  className={cn(
                    'flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition',
                    selected ? 'border-navy bg-bg ring-2 ring-navy/20' : 'border-line bg-surface hover:bg-bg',
                  )}
                >
                  <span
                    className="flex size-4 shrink-0 items-center justify-center rounded-full text-white"
                    style={{ background: p.color }}
                  >
                    {selected && <Check className="size-2.5" />}
                  </span>
                  <span className="truncate text-navy">{p.colorName}</span>
                </button>
              )
            })}
          </div>
        </div>

        {!isEdit && code.length > 0 && !codeValid && (
          <p className="text-xs text-danger">Use 2–16 letters, numbers, dashes, or underscores (no spaces).</p>
        )}
        {err && <p className="text-xs font-medium text-danger">{err.message}</p>}

        <div className="flex items-center justify-end gap-2 pt-1">
          <Button type="button" variant="ghost" size="sm" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={busy || !codeValid || !nameValid}>
            {busy ? 'Saving…' : isEdit ? 'Save changes' : 'Add company'}
          </Button>
        </div>
      </form>
    </Dialog>
  )
}
