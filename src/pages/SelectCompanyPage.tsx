import { useEffect, useState } from 'react'
import { Navigate } from 'react-router-dom'
import { motion, useReducedMotion } from 'motion/react'
import { ArrowRight, Building2, Check, LogOut, Plus, ShieldAlert, Users } from 'lucide-react'
import { LogoMark } from '@/components/brand/Logo'
import { MonolithBackdrop } from '@/components/shared/MonolithBackdrop'
import { useWorkspaceReveal } from '@/components/shared/WorkspaceReveal'
import { Skeleton } from '@/components/ui/Misc'
import { CompanyDialog } from '@/features/settings/CompanyDialog'
import { getCompanyMeta, type Company } from '@/lib/companies'
import { cn } from '@/lib/cn'
import { useCompanyOptions, type CompanyOption } from '@/services/companies'
import { useOpenCompany } from '@/services/useOpenCompany'
import { useAuth } from '@/store/auth'
import { applyCompanyTheme, lastCompanyOf, useCompany } from '@/store/company'
import { applyTheme, useTheme } from '@/store/theme'

/**
 * First screen after every sign-in: pick the company (owner) to work on. Everything in APAY — employees, attendance,
 * payroll, reports — then covers only that company, in its color, until HR switches company or signs out.
 */
export function SelectCompanyPage() {
  const user = useAuth((s) => s.session?.user)
  const logout = useAuth((s) => s.logout)
  const active = useCompany((s) => s.company)
  const theme = useTheme((s) => s.theme)
  const revealing = useWorkspaceReveal((s) => s.phase !== 'idle')
  const { data, isLoading, isError, error, refetch } = useCompanyOptions()
  const open = useOpenCompany()
  const last = lastCompanyOf(user?.id)
  const [picked, setPicked] = useState<Company | null>(null)
  const [adding, setAdding] = useState(false)
  const isHr = user?.role === 'hr'

  // Neutral APAY blue on the picker (no company chosen yet); light/dark follows the saved preference
  useEffect(() => {
    applyTheme(theme, true)
    if (!revealing) applyCompanyTheme(null)
  }, [theme, revealing])

  // Arriving here with a company still set (e.g. typed the URL): keep working in it
  if (active && !revealing && !picked) return <Navigate to="/app" replace />
  if (!user) return <Navigate to="/login" replace />

  const choose = (c: Company) => {
    if (picked) return
    setPicked(c)
    open(c, 'open')
  }

  const firstName = user.name.split(' ')[0]

  return (
    <div className="relative flex min-h-dvh flex-col overflow-hidden bg-bg">
      <MonolithBackdrop />

      <header className="safe-top relative z-10 flex items-center justify-between px-5 pt-5 sm:px-8 sm:pt-7">
        <div className="flex items-center gap-2.5">
          <LogoMark animate className="size-8" />
          <span className="text-lg font-extrabold tracking-tight text-brand">APay</span>
        </div>
        <button
          type="button"
          onClick={() => logout()}
          className="inline-flex items-center gap-2 rounded-full px-3.5 py-2 text-xs font-semibold text-muted transition hover:bg-surface hover:text-danger focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
        >
          <LogOut className="size-3.5" /> Sign out
        </button>
      </header>

      <main className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col justify-center px-5 py-10 sm:px-8">
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="text-center">
          <p className="text-xs font-bold tracking-[0.18em] text-primary uppercase">Welcome back, {firstName}</p>
          <h1 className="mt-2 text-[clamp(1.6rem,3.4vw,2.25rem)] font-bold tracking-tight text-navy">Which company are you handling?</h1>
          <p className="mx-auto mt-2 max-w-xl text-sm text-muted">
            APAY will show only that company’s employees, attendance and payroll. You can switch company any time from the sidebar.
          </p>
        </motion.div>

        <div className="mt-9 grid gap-4 sm:mt-11 sm:grid-cols-2 lg:grid-cols-3">
          {isLoading &&
            Array.from({ length: 3 }, (_, i) => <Skeleton key={i} className="h-[248px] w-full rounded-3xl" />)}

          {data?.map((c, i) => (
            <CompanyCard key={c.code} option={c} index={i} last={last === c.code} busy={picked === c.code} disabled={!!picked} onChoose={() => choose(c.code)} />
          ))}

          {!isLoading && isHr && (
            <button
              type="button"
              disabled={!!picked}
              onClick={() => setAdding(true)}
              className="group flex min-h-[248px] flex-col items-center justify-center gap-3 rounded-3xl border-2 border-dashed border-line bg-surface/65 p-6 text-center transition hover:border-primary/50 hover:bg-primary-50/40 focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100 disabled:opacity-50"
            >
              <span className="flex size-12 items-center justify-center rounded-2xl bg-primary-50 text-primary transition group-hover:scale-105 group-hover:bg-primary group-hover:text-white">
                <Plus className="size-6" />
              </span>
              <div>
                <p className="text-[15px] font-bold text-navy">Add a company</p>
                <p className="mt-1 max-w-[210px] text-xs text-muted">
                  Create a new employer workspace with its own people, payroll, and theme.
                </p>
              </div>
            </button>
          )}
        </div>

        {adding && <CompanyDialog onClose={() => setAdding(false)} />}

        {isError && (
          <div className="mx-auto mt-6 flex max-w-md flex-col items-center gap-3 rounded-2xl border border-danger/20 bg-danger-50 px-5 py-4 text-center">
            <p className="text-sm font-medium text-danger">{error.message || 'Couldn’t load your companies.'}</p>
            <button type="button" onClick={() => refetch()} className="text-xs font-semibold text-danger underline">
              Try again
            </button>
          </div>
        )}

        {data && data.length === 0 && (
          <div className="mx-auto mt-2 flex max-w-md flex-col items-center gap-3 rounded-3xl border border-line bg-surface px-6 py-8 text-center shadow-card">
            <span className="flex size-11 items-center justify-center rounded-2xl bg-warning-50 text-warning">
              <ShieldAlert className="size-5" />
            </span>
            <p className="text-base font-semibold text-navy">No company access yet</p>
            <p className="text-sm text-muted">Your role hasn’t been given access to any company. Ask HR to grant it in Settings → Access rights.</p>
          </div>
        )}
      </main>
    </div>
  )
}

function CompanyCard({
  option,
  index,
  last,
  busy,
  disabled,
  onChoose,
}: {
  option: CompanyOption
  index: number
  last: boolean
  busy: boolean
  disabled: boolean
  onChoose: () => void
}) {
  const meta = getCompanyMeta(option.code)
  const reduce = useReducedMotion()

  return (
    <motion.button
      type="button"
      onClick={onChoose}
      disabled={disabled}
      initial={{ opacity: 0, y: reduce ? 0 : 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.45, delay: 0.08 + index * 0.08, ease: [0.16, 1, 0.3, 1] }}
      whileHover={disabled || reduce ? undefined : { y: -4 }}
      className={cn(
        'group relative flex flex-col overflow-hidden rounded-3xl border bg-surface text-left shadow-card transition-shadow duration-300 focus:outline-none focus-visible:ring-4',
        'hover:shadow-[0_24px_50px_-20px_var(--company-color)] focus-visible:ring-[color-mix(in_srgb,var(--company-color)_30%,transparent)]',
        last ? 'border-[color-mix(in_srgb,var(--company-color)_45%,transparent)]' : 'border-line',
        disabled && !busy && 'opacity-50',
      )}
      style={{ ['--company-color' as string]: meta.color }}
      aria-label={`Open ${meta.name}`}
    >
      {/* Color band: the company's theme, so it's recognisable at a glance */}
      <div className="relative h-24 overflow-hidden" style={{ background: meta.gradient }}>
        <div className="absolute -top-10 -right-8 size-32 rounded-full bg-white/10" />
        <div className="absolute -bottom-14 left-6 size-28 rounded-full bg-white/10" />
        <div className="relative flex h-full items-start justify-between p-4">
          <span className="text-[1.65rem] leading-none font-extrabold tracking-tight text-white drop-shadow-sm">{option.code}</span>
          {last && (
            <span className="rounded-full bg-white/20 px-2.5 py-1 text-[10px] font-bold tracking-wider text-white uppercase backdrop-blur">Last opened</span>
          )}
        </div>
        <span className="absolute right-4 bottom-3 flex size-9 items-center justify-center rounded-2xl bg-white/15 text-white backdrop-blur">
          <Building2 className="size-4.5" />
        </span>
      </div>

      <div className="flex flex-1 flex-col p-4 pt-3.5">
        <p className="text-[15px] leading-snug font-semibold text-navy">{meta.name}</p>
        <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
          <Users className="size-3.5" /> {option.employees} {option.employees === 1 ? 'employee' : 'employees'}
        </p>

        <div className="mt-5 flex items-center justify-between">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-muted">
            <span className="size-2.5 rounded-full" style={{ background: meta.color }} /> {meta.colorName} theme
          </span>
          <span
            className="inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold text-white transition-transform group-hover:translate-x-0.5"
            style={{ background: meta.color }}
          >
            {busy ? (
              <>
                <Check className="size-3.5" /> Opening
              </>
            ) : (
              <>
                Open <ArrowRight className="size-3.5" />
              </>
            )}
          </span>
        </div>
      </div>
    </motion.button>
  )
}
