import { useEffect, useMemo, useState } from 'react'
import { useForm } from 'react-hook-form'
import { formatDistanceToNowStrict } from 'date-fns'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  Building2,
  CalendarDays,
  Check,
  ChevronDown,
  Clock,
  History,
  KeyRound,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  User,
  X,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Field, Input } from '@/components/ui/Field'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { AccessRights } from '@/features/settings/AccessRights'
import { CompanyProfile } from '@/features/settings/CompanyProfile'
import { HolidayCalendar } from '@/features/settings/HolidayCalendar'
import { BackupCard, DevicesCard, GeofenceCard, PrivacyCard } from '@/features/settings/PlatformSettings'
import { ShiftCodes } from '@/features/settings/ShiftCodes'
import { can } from '@/lib/permissions'
import { cn } from '@/lib/cn'
import { useAudit, useSaveSettings, useSettings } from '@/services/queries'
import type { PayrollSettings } from '@/services/types'
import { useAuth } from '@/store/auth'

type SettingsTab = 'company' | 'payroll' | 'holidays' | 'access' | 'security' | 'audit'

const TABS: { key: SettingsTab; label: string; icon: typeof SlidersHorizontal }[] = [
  { key: 'company', label: 'Companies', icon: Building2 },
  { key: 'payroll', label: 'Payroll & Shifts', icon: SlidersHorizontal },
  { key: 'holidays', label: 'Holidays', icon: CalendarDays },
  { key: 'access', label: 'Access & Roles', icon: KeyRound },
  { key: 'security', label: 'Security & Devices', icon: ShieldCheck },
  { key: 'audit', label: 'Audit trail', icon: History },
]

const AUDIT_PAGE_SIZE = 20

export function SettingsPage() {
  const [tab, setTab] = useState<SettingsTab>('payroll')
  const { data } = useSettings()
  const audit = useAudit()
  const save = useSaveSettings()
  const canManage = can(useAuth((s) => s.session?.user.role), 'settings.manage')
  const { register, handleSubmit, reset, watch, setValue, formState } = useForm<PayrollSettings>()

  useEffect(() => {
    if (data) reset(data)
  }, [data, reset])

  const values = watch()

  return (
    <div className="space-y-4">
      {/* Header */}
      <div>
        <p className="text-[11px] font-bold tracking-[0.14em] text-muted uppercase">Administration</p>
        <h1 className="mt-0.5 text-2xl font-extrabold tracking-tight text-navy sm:text-[26px]">Settings</h1>
        <p className="mt-0.5 text-xs text-muted sm:text-[13px]">
          Payroll rules, work schedules, holidays, role permissions, security, devices, and the audit trail.
        </p>
      </div>

      {/* Single-Row Full-Width Navigation Bar (Never Wraps into 2 Rows) */}
      <div className="flex border-b border-line">
        <nav
          aria-label="Settings sections"
          className="-mb-px flex flex-nowrap items-center gap-1 overflow-x-auto"
        >
          {TABS.map(({ key, label, icon: Icon }) => {
            const active = tab === key
            return (
              <button
                key={key}
                type="button"
                onClick={() => setTab(key)}
                className={cn(
                  'inline-flex shrink-0 items-center gap-2 border-b-2 px-3.5 py-2.5 text-xs font-semibold whitespace-nowrap transition sm:text-[13px]',
                  active
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted hover:border-line hover:text-navy',
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span>{label}</span>
                {key === 'audit' && audit.data && audit.data.length > 0 && (
                  <span
                    className={cn(
                      'rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums',
                      active ? 'bg-primary-50 text-primary' : 'bg-surface text-muted ring-1 ring-line',
                    )}
                  >
                    {audit.data.length}
                  </span>
                )}
              </button>
            )
          })}
        </nav>
      </div>

      {/* Tab 1: Payroll Rules & Shift Codes */}
      {tab === 'payroll' && (
        <div className="grid gap-5 xl:grid-cols-12">
          <div className="card overflow-hidden xl:col-span-7">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-4">
              <div className="flex items-center gap-2.5">
                <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
                  <SlidersHorizontal className="size-4.5" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-[15px] font-extrabold text-navy">Payroll rules</h2>
                    {formState.isDirty && (
                      <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[10px] font-bold text-warning">
                        Unsaved changes
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-muted">Shared by all companies: tardiness rounding and payslip release automations.</p>
                </div>
              </div>
            </div>

            {!data ? (
              <div className="p-5">
                <Skeleton className="h-72" />
              </div>
            ) : (
              <form
                onSubmit={handleSubmit((v) =>
                  save.mutate({ ...v, graceMinutes: Number(v.graceMinutes), roundLateTo: Number(v.roundLateTo) }),
                )}
              >
                <div className="space-y-5 p-5">
                  {/* Read-only Pay Schedule Summary Strip (Zero Clipped Inputs!) */}
                  <div>
                    <p className="mb-2 text-[10.5px] font-bold tracking-wider text-muted uppercase">Pay schedule</p>
                    <div className="grid grid-cols-1 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-bg/45 sm:grid-cols-3 sm:divide-x sm:divide-y-0">
                      <div className="px-3.5 py-2.5">
                        <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Frequency</p>
                        <p className="mt-0.5 text-xs font-extrabold text-navy">Semi-monthly</p>
                        <p className="text-[11px] text-muted">2 cut-offs per month</p>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <p className="text-[10px] font-bold tracking-wider text-muted uppercase">1st cut-off</p>
                        <p className="mt-0.5 text-xs font-extrabold text-navy tabular-nums">
                          Days {data.firstCutoff.start}–{data.firstCutoff.end}
                        </p>
                        <p className="text-[11px] text-muted">Paid on the {data.firstCutoff.payDay}th</p>
                      </div>
                      <div className="px-3.5 py-2.5">
                        <p className="text-[10px] font-bold tracking-wider text-muted uppercase">2nd cut-off</p>
                        <p className="mt-0.5 text-xs font-extrabold text-navy tabular-nums">
                          {data.secondCutoff.payDay === 'last'
                            ? `Day ${data.secondCutoff.start}–end`
                            : `Days ${data.secondCutoff.start}–${data.secondCutoff.end}`}
                        </p>
                        <p className="text-[11px] text-muted">
                          {data.secondCutoff.payDay === 'last' ? 'Paid on the last day' : `Paid on the ${data.secondCutoff.payDay}th`}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Editable Company & Tardiness Rules */}
                  <div className="grid gap-3.5 sm:grid-cols-12">
                    <div className="sm:col-span-6">
                      <Field label="Group name (all companies)">
                        <div className="relative">
                          <Building2 className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted" />
                          <Input className="pl-9" disabled={!canManage} {...register('companyName')} />
                        </div>
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Grace period (min)">
                        <div className="relative">
                          <Clock className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted" />
                          <Input
                            type="number"
                            min={0}
                            className="pl-8.5 tabular-nums"
                            disabled={!canManage}
                            {...register('graceMinutes')}
                          />
                        </div>
                      </Field>
                    </div>
                    <div className="sm:col-span-3">
                      <Field label="Round late to (min)">
                        <Input
                          type="number"
                          min={1}
                          className="tabular-nums"
                          disabled={!canManage}
                          {...register('roundLateTo')}
                        />
                      </Field>
                    </div>
                  </div>

                  {/* Modern Switch Toggles */}
                  <div className="space-y-2.5">
                    <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Payroll automations</p>
                    <SwitchRow
                      title="Auto-publish released payslips to AZONE"
                      description="Employees can view and download their payslip immediately once a cut-off is released."
                      checked={Boolean(values.autoPublishToAzone)}
                      disabled={!canManage}
                      onChange={(checked) => setValue('autoPublishToAzone', checked, { shouldDirty: true })}
                    />
                    <SwitchRow
                      title="Email employees a link to their payslip on release"
                      description="Sends a secure notification link to AZONE without exposing salary amounts in email."
                      checked={Boolean(values.emailPayslips)}
                      disabled={!canManage}
                      onChange={(checked) => setValue('emailPayslips', checked, { shouldDirty: true })}
                    />
                    <SwitchRow
                      title="Auto-include 13th month pay in Dec 11–25 cut-off"
                      description="Automatically calculates and attaches pro-rated 13th month pay to the final December payroll."
                      checked={Boolean(values.thirteenthMonthAuto)}
                      disabled={!canManage}
                      onChange={(checked) => setValue('thirteenthMonthAuto', checked, { shouldDirty: true })}
                    />
                  </div>
                </div>

                {/* Crisp Save Footer */}
                {canManage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg/40 px-5 py-3.5">
                    <p className="text-xs text-muted">
                      {save.isSuccess && !formState.isDirty
                        ? 'All payroll settings are up to date.'
                        : formState.isDirty
                          ? 'You have unsaved changes.'
                          : 'Changes apply to future payroll computations.'}
                    </p>
                    <div className="flex items-center gap-2">
                      {formState.isDirty && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => reset(data)}>
                          <RotateCcw className="size-3.5" /> Reset
                        </Button>
                      )}
                      <Button type="submit" size="sm" disabled={save.isPending || !formState.isDirty}>
                        {save.isSuccess && !formState.isDirty ? <Check className="size-3.5" /> : <Save className="size-3.5" />}
                        {save.isPending ? 'Saving…' : save.isSuccess && !formState.isDirty ? 'Saved' : 'Save settings'}
                      </Button>
                    </div>
                  </div>
                )}
              </form>
            )}
          </div>

          <div className="xl:col-span-5">
            <ShiftCodes canManage={canManage} defaultStart={data?.shiftStartMinutes ?? 480} />
          </div>
        </div>
      )}

      {/* Tab 2: Holiday Calendar */}
      {tab === 'company' && <CompanyProfile canManage={canManage} />}

      {tab === 'holidays' && <HolidayCalendar canManage={canManage} />}

      {/* Tab 3: Access Rights & Staff Accounts */}
      {tab === 'access' && <AccessRights />}

      {/* Tab 4: Security, Privacy, Geofencing, Devices & Backups (Balanced 2-Column Layout — Zero Orphans!) */}
      {tab === 'security' && (
        <div className="grid gap-5 xl:grid-cols-2">
          <div className="grid content-start gap-5">
            <PrivacyCard canManage={canManage} />
            <BackupCard />
          </div>
          <div className="grid content-start gap-5">
            <GeofenceCard canManage={canManage} />
            <DevicesCard canManage={canManage} />
          </div>
        </div>
      )}

      {/* Tab 5: Searchable, Paginated Audit Trail */}
      {tab === 'audit' && <AuditTrailPanel entries={audit.data ?? []} isLoading={audit.isLoading} />}
    </div>
  )
}

function SwitchRow({
  title,
  description,
  checked,
  disabled,
  onChange,
}: {
  title: string
  description: string
  checked: boolean
  disabled?: boolean
  onChange: (next: boolean) => void
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'flex w-full items-center justify-between gap-4 rounded-xl border px-3.5 py-3 text-left transition',
        checked
          ? 'border-primary/35 bg-primary-50/35 hover:border-primary/50'
          : 'border-line bg-surface hover:border-primary/35',
        disabled && 'cursor-not-allowed opacity-60',
      )}
    >
      <div className="min-w-0">
        <p className="text-[13px] font-bold text-navy">{title}</p>
        <p className="mt-0.5 text-[11.5px] leading-snug text-muted">{description}</p>
      </div>
      <span
        aria-hidden
        className={cn(
          'relative inline-flex h-5.5 w-10 shrink-0 items-center rounded-full p-0.5 transition-colors',
          checked ? 'bg-primary' : 'bg-line',
        )}
      >
        <span
          className={cn(
            'size-4.5 rounded-full bg-white shadow-xs transition-transform',
            checked ? 'translate-x-4.5' : 'translate-x-0',
          )}
        />
      </span>
    </button>
  )
}

function AuditTrailPanel({
  entries,
  isLoading,
}: {
  entries: { id: string; actor: string; action: string; target: string; at: string }[]
  isLoading: boolean
}) {
  const [search, setSearch] = useState('')
  const [actorFilter, setActorFilter] = useState<string>('ALL')
  const [page, setPage] = useState(0)

  const actors = useMemo(() => {
    const counts = new Map<string, number>()
    for (const a of entries) counts.set(a.actor, (counts.get(a.actor) ?? 0) + 1)
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [entries])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return entries.filter((a) => {
      if (actorFilter !== 'ALL' && a.actor !== actorFilter) return false
      if (!q) return true
      return `${a.actor} ${a.action} ${a.target}`.toLowerCase().includes(q)
    })
  }, [entries, actorFilter, search])

  const totalPages = Math.max(1, Math.ceil(filtered.length / AUDIT_PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(
    () => filtered.slice(safePage * AUDIT_PAGE_SIZE, (safePage + 1) * AUDIT_PAGE_SIZE),
    [filtered, safePage],
  )

  const hasFilters = actorFilter !== 'ALL' || Boolean(search.trim())

  return (
    <div className="space-y-3">
      <div className="card overflow-hidden">
        {/* Header + Search + Actor Dropdown */}
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
              <History className="size-4.5" />
            </span>
            <div>
              <h2 className="text-[15px] font-extrabold text-navy">Audit trail</h2>
              <p className="text-xs text-muted tabular-nums">
                Showing {filtered.length}
                {hasFilters ? ` of ${entries.length}` : ''} recorded administrative action{entries.length === 1 ? '' : 's'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {actors.length > 1 && (
              <DM.Root>
                <DM.Trigger asChild>
                  <button
                    type="button"
                    className={cn(
                      'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                      actorFilter === 'ALL'
                        ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                        : 'border-primary/40 bg-primary-50/75 text-primary',
                    )}
                  >
                    <User className="size-3.5 text-primary" />
                    <span className="max-w-36 truncate">{actorFilter === 'ALL' ? 'All users' : actorFilter}</span>
                    <ChevronDown className="size-3.5 text-muted" />
                  </button>
                </DM.Trigger>
                <DM.Portal>
                  <DM.Content
                    align="end"
                    sideOffset={6}
                    className="z-50 max-h-64 w-56 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
                  >
                    <DM.Item
                      onSelect={() => {
                        setActorFilter('ALL')
                        setPage(0)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                        actorFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span>All users</span>
                      {actorFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                    </DM.Item>
                    <DM.Separator className="my-1 h-px bg-line" />
                    {actors.map(([actor, count]) => (
                      <DM.Item
                        key={actor}
                        onSelect={() => {
                          setActorFilter(actor)
                          setPage(0)
                        }}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                          actorFilter === actor ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                        )}
                      >
                        <span className="truncate">{actor}</span>
                        <span className="flex shrink-0 items-center gap-1.5">
                          <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                            {count}
                          </span>
                          {actorFilter === actor && <Check className="size-3.5 text-primary" />}
                        </span>
                      </DM.Item>
                    ))}
                  </DM.Content>
                </DM.Portal>
              </DM.Root>
            )}

            <div className="relative w-full sm:w-64">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted" />
              <input
                type="search"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value)
                  setPage(0)
                }}
                placeholder="Search action, user, target…"
                className="h-9 w-full rounded-xl border border-line bg-surface pr-7 pl-8.5 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => {
                    setSearch('')
                    setPage(0)
                  }}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-navy"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Entries List */}
        {isLoading ? (
          <div className="space-y-2.5 p-5">
            {Array.from({ length: 6 }, (_, i) => (
              <Skeleton key={i} className="h-10 w-full" />
            ))}
          </div>
        ) : !visible.length ? (
          <div className="p-6 text-center">
            <EmptyState
              icon={History}
              title={hasFilters ? 'No matching audit events' : 'No audit events yet'}
              description={
                hasFilters
                  ? 'Try clearing your search or user filter.'
                  : 'Changes to payroll, employees, announcements, and settings are logged here automatically.'
              }
            />
          </div>
        ) : (
          <ul className="divide-y divide-line">
            {visible.map((a) => {
              const dt = new Date(a.at)
              const exact = Number.isNaN(dt.getTime()) ? '' : dt.toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })
              const isDanger = /delet|remov|deactivat|void|reject/i.test(a.action)
              const isSuccess = /publish|approv|releas|add|creat/i.test(a.action)
              return (
                <li
                  key={a.id}
                  className="flex flex-col gap-1.5 px-5 py-3 transition hover:bg-primary-50/25 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Avatar name={a.actor} className="size-8 shrink-0 text-[10.5px] ring-2" />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5 text-[13px]">
                        <span className="font-bold text-navy">{a.actor}</span>
                        <span
                          className={cn(
                            'rounded-md px-1.5 py-0.25 text-[11px] font-semibold',
                            isDanger
                              ? 'bg-danger-50 text-danger'
                              : isSuccess
                                ? 'bg-success-50 text-success'
                                : 'bg-bg text-ink',
                          )}
                        >
                          {a.action}
                        </span>
                        {a.target && <span className="truncate text-muted">{a.target}</span>}
                      </div>
                    </div>
                  </div>
                  <span title={exact} className="shrink-0 pl-11 text-[11.5px] font-medium text-muted tabular-nums sm:pl-0">
                    {formatDistanceToNowStrict(dt, { addSuffix: true })}
                  </span>
                </li>
              )
            })}
          </ul>
        )}
      </div>

      <Pagination page={safePage} pageSize={AUDIT_PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} />
    </div>
  )
}
