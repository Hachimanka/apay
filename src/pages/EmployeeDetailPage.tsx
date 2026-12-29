import { useState, type ReactNode } from 'react'
import { useParams, useSearchParams } from 'react-router-dom'
import * as DM from '@radix-ui/react-dropdown-menu'
import { differenceInMonths } from 'date-fns'
import {
  Award,
  Banknote,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  ChevronDown,
  FileCheck2,
  Gavel,
  GraduationCap,
  HeartPulse,
  History,
  Landmark,
  Laptop,
  Lock,
  Mail,
  ArrowLeftRight,
  Pencil,
  Presentation,
  ShieldCheck,
  Sparkles,
  Star,
  UserRound,
  Users,
  Wallet,
  Ship,
  type LucideIcon,
} from 'lucide-react'
import { Card, CardHeader } from '@/components/ui/Card'
import { Button } from '@/components/ui/Button'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Skeleton } from '@/components/ui/Misc'
import { EmploymentBadge } from '@/components/shared/StatusBadges'
import { useEmployee, useEmployeeRecords, useShifts } from '@/services/queries'
import { shiftSummary } from '@/features/settings/ShiftCodes'
import type { EmployeeProfile, EmployeeRecord, EmployeeRecordKind } from '@/services/types'
import { useAuth } from '@/store/auth'
import { useDetailCrumb } from '@/store/breadcrumb'
import { can } from '@/lib/permissions'
import { PrivacySection } from '@/features/employees/PrivacySection'
import { dailyRate, hourlyRate } from '@/lib/payroll'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import { taxStatusLabels } from '@/features/employees/employeeForm'
import { LoanLedger } from '@/features/loans/LoanLedger'
import { SeaServiceSection } from '@/features/crew/SeaServiceSection'
import { FinalPaySection } from '@/features/employees/FinalPaySection'
import { EmployeeDialog } from '@/features/employees/EmployeeDialog'
import { TransferDialog } from '@/features/employees/TransferDialog'
import { RecordSection } from '@/features/employees/RecordSection'
import { EmployeeMonthlyDtr } from '@/features/attendance/EmployeeMonthlyDtr'
import { manilaToday } from '@/lib/timeRecords'
import { civilStatusLabels, daysToExpiry, genderLabels, payBasisLabels } from '@/features/employees/records'

function tenure(hireDate: string) {
  const months = differenceInMonths(new Date(), new Date(hireDate))
  if (months < 1) return '< 1 mo'
  const y = Math.floor(months / 12)
  const m = months % 12
  return [y && `${y} yr${y > 1 ? 's' : ''}`, m && `${m} mo${m > 1 ? 's' : ''}`].filter(Boolean).join(' ')
}

/** The employee's 201 file, one tab per area. The tab lives in the URL (?tab=) so it survives reloads and can be linked. */
const tabs: { id: string; label: string; icon: LucideIcon; kinds: EmployeeRecordKind[] }[] = [
  { id: 'overview', label: 'Overview', icon: UserRound, kinds: [] },
  { id: 'attendance', label: 'Attendance', icon: CalendarDays, kinds: [] },
  { id: 'family', label: 'Family', icon: Users, kinds: ['child'] },
  { id: 'background', label: 'Education & work', icon: GraduationCap, kinds: ['education', 'employment_history'] },
  { id: 'development', label: 'Development', icon: Award, kinds: ['certification', 'training', 'appraisal'] },
  { id: 'health', label: 'Health & conduct', icon: HeartPulse, kinds: ['medical', 'disciplinary'] },
  { id: 'assets', label: 'Assets', icon: Laptop, kinds: ['asset'] },
  { id: 'movement', label: 'Movement', icon: History, kinds: ['movement'] },
  { id: 'sea', label: 'Sea service', icon: Ship, kinds: [] },
  { id: 'loans', label: 'Loans', icon: Wallet, kinds: [] },
  { id: 'final-pay', label: 'Final pay', icon: FileCheck2, kinds: [] },
  { id: 'privacy', label: 'Privacy', icon: Lock, kinds: [] },
]

export function EmployeeDetailPage() {
  const { id = '' } = useParams()
  const role = useAuth((s) => s.session?.user.role)
  const { data: e, isError } = useEmployee(id)
  const { data: records } = useEmployeeRecords(id)
  const [editing, setEditing] = useState(false)
  const [transferring, setTransferring] = useState(false)
  const [attMonth, setAttMonth] = useState(() => manilaToday().slice(0, 7))
  const [params, setParams] = useSearchParams()
  const activeTab = tabs.find((t) => t.id === params.get('tab')) ?? tabs[0]
  const tab = activeTab.id
  const canManage = can(role, 'employees.manage')
  useDetailCrumb(isError ? 'Not found' : e?.fullName)

  if (isError) return <p className="text-muted">Employee not found.</p>
  if (!e)
    return (
      <div className="space-y-4" aria-label="Loading employee profile">
        <div className="card flex flex-col gap-4 p-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-center gap-4">
            <Skeleton className="size-16 shrink-0 rounded-full" />
            <div className="space-y-2">
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-3.5 w-56" />
              <div className="flex gap-2">
                <Skeleton className="h-5 w-24 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
            </div>
          </div>
          <div className="flex gap-6">
            <Skeleton className="h-10 w-24" />
            <Skeleton className="h-10 w-20" />
            <Skeleton className="h-10 w-20" />
          </div>
          <Skeleton className="h-9 w-32 rounded-xl" />
        </div>
        <Skeleton className="h-11 w-full rounded-2xl" />
        <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card space-y-3 p-5">
              <Skeleton className="h-5 w-40" />
              {Array.from({ length: 4 }, (_, j) => (
                <div key={j} className="flex justify-between gap-4 border-t border-line pt-2.5">
                  <Skeleton className="h-3.5 w-24" />
                  <Skeleton className="h-3.5 w-32" />
                </div>
              ))}
            </div>
          ))}
        </div>
      </div>
    )

  const selectTab = (tabId: string) => {
    setParams(tabId === 'overview' ? {} : { tab: tabId }, { replace: true })
  }

  const section = (kind: EmployeeRecordKind, icon: LucideIcon, className?: string) => (
    <RecordSection employeeId={e.id} kind={kind} icon={icon} records={records} canManage={canManage} className={className} />
  )

  const ActiveTabIcon = activeTab.icon

  return (
    <div className="space-y-4">
      {/* Compact, information-rich profile hero card */}
      <Card className="p-4 sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between lg:gap-6">
          {/* Left: Identity */}
          <div className="flex min-w-0 items-center gap-3.5 sm:gap-4">
            <Avatar name={e.fullName} src={e.avatarUrl} className="size-14 shrink-0 text-base ring-3 sm:size-16 sm:text-lg" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="truncate text-lg font-bold tracking-tight text-navy sm:text-xl lg:text-[22px]">{e.fullName}</h1>
                <EmploymentBadge status={e.status} />
                <LicenseAlert records={records} />
              </div>
              <p className="mt-0.5 truncate text-xs text-muted sm:text-[13px]">
                <span className="font-medium text-ink">{e.position}</span>
                <span className="mx-1.5">·</span>
                <span>{e.department}</span>
              </p>
              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <Badge size="sm" tone="neutral">
                  {e.employeeNo}
                </Badge>
                <Badge size="sm">{e.employmentType}</Badge>
                {e.level && (
                  <Badge size="sm" tone="violet">
                    {e.level}
                  </Badge>
                )}
              </div>
            </div>
          </div>

          {/* Center: Clean typographic stats separated from Edit button */}
          <div className="grid grid-cols-3 divide-x divide-line border-t border-line pt-3 lg:flex lg:shrink-0 lg:items-center lg:border-t-0 lg:pt-0">
            <HeroStat label="Monthly basic" value={formatPeso(e.monthlyBasic)} first />
            <HeroStat label="Daily rate" value={formatPeso(dailyRate(e.monthlyBasic).toFixed(2))} />
            <HeroStat label="Tenure" value={tenure(e.hireDate)} />
          </div>

          {/* Right: Primary action */}
          {canManage && (
            <div className="flex shrink-0 gap-2">
              <Button size="sm" className="h-9 flex-1 px-4 text-xs sm:flex-none sm:text-[13px]" onClick={() => setEditing(true)}>
                <Pencil className="size-3.5" /> Edit employee
              </Button>
              {e.status !== 'resigned' && (
                <Button
                  size="sm"
                  variant="outline"
                  className="h-9 px-3 text-xs sm:text-[13px]"
                  onClick={() => setTransferring(true)}
                  title="Transfer to another company"
                >
                  <ArrowLeftRight className="size-3.5" /> Transfer
                </Button>
              )}
            </div>
          )}
        </div>
      </Card>

      {/* Responsive 201 Navigation — ALWAYS one line, ZERO horizontal scrollbar */}
      {/* Mobile & small tablet (<768px): clean Radix dropdown section picker */}
      <div className="md:hidden">
        <DM.Root>
          <DM.Trigger className="card flex h-10 w-full items-center justify-between gap-2 px-3.5 text-xs font-semibold text-navy focus:outline-none focus-visible:ring-3 focus-visible:ring-primary-100">
            <span className="flex items-center gap-2">
              <ActiveTabIcon className="size-4 text-primary" />
              <span>{activeTab.label}</span>
            </span>
            <ChevronDown className="size-4 text-muted" />
          </DM.Trigger>
          <DM.Portal>
            <DM.Content
              align="start"
              sideOffset={6}
              className="z-50 max-h-80 w-[calc(100vw-2rem)] overflow-y-auto rounded-2xl border border-line bg-surface p-1.5 shadow-float"
            >
              <DM.Label className="px-2.5 py-1 text-[10px] font-bold tracking-wider text-muted uppercase">Employee 201 File</DM.Label>
              <DM.Separator className="my-1 h-px bg-line" />
              {tabs.map((t) => {
                const Icon = t.icon
                const count = records?.filter((r) => t.kinds.includes(r.kind)).length ?? 0
                const on = tab === t.id
                return (
                  <DM.Item
                    key={t.id}
                    onSelect={() => selectTab(t.id)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium outline-none',
                      on ? 'bg-primary-50 font-semibold text-primary' : 'text-ink data-highlighted:bg-primary-50/70 data-highlighted:text-primary',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <Icon className="size-3.5" />
                      <span>{t.label}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      {count > 0 && (
                        <span className={cn('rounded-full px-1.5 py-0.5 text-[10px] font-bold', on ? 'bg-primary text-white' : 'bg-bg text-muted')}>
                          {count}
                        </span>
                      )}
                      <Check className={cn('size-3.5 text-primary', on ? 'opacity-100' : 'opacity-0')} />
                    </span>
                  </DM.Item>
                )
              })}
            </DM.Content>
          </DM.Portal>
        </DM.Root>
      </div>

      {/* Tablet, Laptop & Desktop (768px+): all 11 tabs cleanly on ONE single line with zero wrap and zero scrollbar */}
      <div
        role="tablist"
        aria-label="Employee file"
        className="card hidden flex-nowrap items-center justify-between gap-0.5 p-1 md:flex xl:gap-1 xl:p-1.5"
      >
        {tabs.map((t) => {
          const count = records?.filter((r) => t.kinds.includes(r.kind)).length ?? 0
          const on = tab === t.id
          return (
            <button
              key={t.id}
              role="tab"
              type="button"
              aria-selected={on}
              onClick={() => selectTab(t.id)}
              className={cn(
                'inline-flex flex-auto items-center justify-center gap-1 rounded-xl px-1.5 py-1.5 text-[10.5px] font-semibold whitespace-nowrap transition lg:text-[11px] xl:px-2.5 xl:text-xs 2xl:px-3 2xl:text-[13px]',
                on
                  ? 'bg-primary text-white shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-primary)_60%,transparent)]'
                  : 'text-muted hover:bg-primary-50 hover:text-primary',
              )}
            >
              <span>{t.label}</span>
              {count > 0 && (
                <span
                  className={cn(
                    'rounded-full px-1 py-0.5 text-[9.5px] leading-none font-bold tabular-nums xl:px-1.5 xl:text-[10px]',
                    on ? 'bg-white/20 text-white' : 'bg-bg text-muted',
                  )}
                >
                  {count}
                </span>
              )}
            </button>
          )
        })}
      </div>

      <div role="tabpanel">
        {tab === 'overview' && <Overview e={e} />}
        {tab === 'attendance' && <EmployeeMonthlyDtr employeeId={e.id} month={attMonth} onMonthChange={setAttMonth} embedded />}
        {tab === 'family' && (
          <div className="grid gap-4 lg:grid-cols-2">
            <Section icon={Users} title="Spouse & civil status">
              <Row label="Civil status" value={e.civilStatus ? civilStatusLabels[e.civilStatus] : <NotSet />} />
              <Row label="Spouse’s name" value={e.spouseName || <NotSet />} />
            </Section>
            {section('child', Users)}
          </div>
        )}
        {tab === 'background' && (
          <div className="grid gap-4 lg:grid-cols-2">
            {section('education', GraduationCap)}
            {section('employment_history', BriefcaseBusiness)}
          </div>
        )}
        {tab === 'development' && (
          <div className="grid gap-4 lg:grid-cols-2">
            {section('certification', Award)}
            {section('training', Presentation)}
            {section('appraisal', Star, 'lg:col-span-2')}
          </div>
        )}
        {tab === 'health' && (
          <div className="grid gap-4 lg:grid-cols-2">
            {section('medical', HeartPulse)}
            {section('disciplinary', Gavel)}
          </div>
        )}
        {tab === 'assets' && section('asset', Laptop)}
        {tab === 'movement' && section('movement', History)}
        {tab === 'sea' && <SeaServiceSection employeeId={e.id} />}
        {tab === 'loans' && <LoanLedger employeeId={e.id} />}
        {tab === 'final-pay' && <FinalPaySection employee={e} />}
        {tab === 'privacy' && <PrivacySection employee={e} canManage={canManage} />}
      </div>

      {editing && <EmployeeDialog employee={e} onClose={() => setEditing(false)} />}
      {transferring && <TransferDialog employee={e} onClose={() => setTransferring(false)} />}
    </div>
  )
}

function HeroStat({ label, value, first }: { label: string; value: string; first?: boolean }) {
  return (
    <div className={cn('px-3 first:pl-0 last:pr-0 sm:px-4', first && 'pl-0 sm:pl-0')}>
      <p className="text-[10px] font-semibold tracking-wider text-muted uppercase">{label}</p>
      <p className="mt-0.5 text-sm font-bold text-navy tabular-nums">{value}</p>
    </div>
  )
}

/** Badge when a certification or license has expired or expires within 90 days. */
function LicenseAlert({ records }: { records: EmployeeRecord[] | undefined }) {
  const days = (records ?? [])
    .filter((r) => r.kind === 'certification')
    .map((r) => daysToExpiry(r.data.expiryDate))
    .filter((d): d is number => d !== null)
  if (days.some((d) => d < 0))
    return (
      <Badge size="sm" tone="danger">
        License expired
      </Badge>
    )
  if (days.some((d) => d <= 90))
    return (
      <Badge size="sm" tone="warning">
        License expiring
      </Badge>
    )
  return null
}

function Overview({ e }: { e: EmployeeProfile }) {
  return (
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      <Section icon={UserRound} title="Personal information" note="Mobile, present address and emergency contact sync with AZONE">
        <Row label="Full name" value={[e.firstName, e.middleName, e.lastName].filter(Boolean).join(' ')} wrap />
        <Row label="Date of birth" value={e.birthday ? formatDate(e.birthday, 'MMMM d, yyyy') : <NotSet />} />
        <Row label="Gender" value={e.gender ? genderLabels[e.gender] : <NotSet />} />
        <Row label="Civil status" value={e.civilStatus ? civilStatusLabels[e.civilStatus] : <NotSet />} />
        <Row
          label="Mobile"
          value={
            e.phone ? (
              <a href={`tel:${e.phone.replace(/\s/g, '')}`} className="text-primary hover:underline">
                {e.phone}
              </a>
            ) : (
              <NotSet />
            )
          }
        />
        <Row label="Present address" value={e.address || <NotSet />} wrap />
        <Row label="Permanent address" value={e.permanentAddress || <NotSet />} wrap />
        <Row
          label="Emergency contact"
          value={
            e.emergencyContact.name ? (
              <span className="block">
                {e.emergencyContact.name}
                {e.emergencyContact.relation && <span className="text-muted"> · {e.emergencyContact.relation}</span>}
                {e.emergencyContact.phone && <span className="block text-xs text-muted">{e.emergencyContact.phone}</span>}
              </span>
            ) : (
              <NotSet />
            )
          }
          wrap
        />
      </Section>

      <Section icon={BriefcaseBusiness} title="Employment status">
        <Row label="Position title" value={e.position} />
        <Row label="Department" value={e.department} />
        <Row label="Level" value={e.level || <NotSet />} />
        <Row label="Employment type" value={e.employmentType} />
        <Row label="Manager" value={e.manager || <NotSet />} />
        <Row label="Shift" value={<ShiftName id={e.shiftId} />} wrap />
        <Row label="Hire date" value={formatDate(e.hireDate)} />
        <Row label="Tenure" value={tenure(e.hireDate)} />
      </Section>

      <Section icon={Banknote} title="Compensation">
        <Row label="Monthly rate (basic)" value={formatPeso(e.monthlyBasic)} strong />
        <Row label="Pay basis" value={payBasisLabels[e.payBasis ?? 'monthly']} />
        <Row label="Daily rate" value={formatPeso(dailyRate(e.monthlyBasic).toFixed(2))} />
        <Row label="Hourly rate" value={formatPeso(hourlyRate(e.monthlyBasic).toFixed(2))} />
        <Row label="Tax status" value={taxStatusLabels[e.taxStatus]} />
      </Section>

      <Section icon={ShieldCheck} title="Government IDs">
        <Row label="SSS" value={e.govIds.sss} mono />
        <Row label="PhilHealth" value={e.govIds.philhealth} mono />
        <Row label="Pag-IBIG" value={e.govIds.pagibig} mono />
        <Row label="TIN" value={e.govIds.tin} mono />
      </Section>

      <Section icon={Landmark} title="Payout & sign-in">
        <Row label="Bank" value={e.bank.name} />
        <Row label="Account no." value={e.bank.account} mono />
        <Row
          label="AZONE sign-in"
          value={
            <a href={`mailto:${e.email}`} className="inline-flex items-center gap-1.5 text-primary hover:underline">
              <Mail className="size-3.5 shrink-0" />
              <span className="truncate">{e.email}</span>
            </a>
          }
        />
      </Section>

      <Section icon={Sparkles} title="Skills">
        {e.skills?.length ? (
          <div className="flex flex-wrap gap-1.5 py-2">
            {e.skills.map((s) => (
              <Badge key={s} size="sm" className="normal-case">
                {s}
              </Badge>
            ))}
          </div>
        ) : (
          <p className="py-2 text-[13px]">
            <NotSet />
          </p>
        )}
      </Section>
    </div>
  )
}

function Section({ icon, title, note, children }: { icon: LucideIcon; title: string; note?: string; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <CardHeader icon={icon} title={title} className={note ? 'mb-1' : 'mb-2.5'} />
      {note && <p className="mb-2.5 text-[11.5px] text-muted">{note}</p>}
      <dl className="divide-y divide-line">{children}</dl>
    </Card>
  )
}

function Row({ label, value, strong, mono, wrap }: { label: string; value: ReactNode; strong?: boolean; mono?: boolean; wrap?: boolean }) {
  return (
    <div className={cn('flex justify-between gap-4 py-2 text-[13px]', wrap ? 'items-start' : 'items-center')}>
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd
        className={cn(
          'min-w-0 text-right',
          wrap ? 'break-words' : 'truncate',
          strong ? 'font-bold text-navy' : 'font-medium text-ink',
          mono && 'tabular-nums',
        )}
      >
        {value}
      </dd>
    </div>
  )
}

function ShiftName({ id }: { id?: string | null }) {
  const { data } = useShifts()
  if (!id) return <span>Company default · Mon–Fri</span>
  const s = data?.find((x) => x.id === id)
  if (!s) return <span className="text-muted">…</span>
  return (
    <span className="block">
      {s.code} · {s.name}
      <span className="block text-[11.5px] text-muted">{shiftSummary(s)}</span>
    </span>
  )
}

const NotSet = () => <span className="font-normal text-muted/70 italic">Not set yet</span>
