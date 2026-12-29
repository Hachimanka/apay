import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import * as RD from '@radix-ui/react-dialog'
import * as DM from '@radix-ui/react-dropdown-menu'
import {
  ArrowRight,
  Briefcase,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  Circle,
  Columns4,
  FileCheck2,
  FileText,
  LayoutGrid,
  Mail,
  Pencil,
  Phone,
  Plus,
  Search,
  Star,
  Trash2,
  UserCheck,
  UserPlus,
  UserRound,
  UserSearch,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState, Skeleton } from '@/components/ui/Misc'
import { Badge, type BadgeTone } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { DepartmentOptions } from '@/features/employees/DepartmentOptions'
import { can } from '@/lib/permissions'
import { formatDate, formatPeso } from '@/lib/format'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'
import { useAuth } from '@/store/auth'
import { useCompany } from '@/store/company'
import {
  applicantStages,
  preEmploymentDocs,
  useApplicantMutations,
  useApplicants,
  type Applicant,
  type ApplicantInput,
  type ApplicantStage,
  type PreEmploymentDoc,
} from '@/services/platform'

export const applicantStageLabels: Record<ApplicantStage, string> = {
  applied: 'Applied',
  screening: 'Screening',
  interview: 'Interview',
  offer: 'Job offer',
  hired: 'Hired',
  rejected: 'Not selected',
  withdrawn: 'Withdrew',
}

const stageTone: Record<ApplicantStage, BadgeTone> = {
  applied: 'neutral',
  screening: 'warning',
  interview: 'violet',
  offer: 'primary',
  hired: 'success',
  rejected: 'danger',
  withdrawn: 'neutral',
}

const stageMeta: Record<'applied' | 'screening' | 'interview' | 'offer', { icon: LucideIcon; color: string; activeBg: string }> = {
  applied: { icon: FileText, color: 'text-ink', activeBg: 'bg-bg' },
  screening: { icon: UserCheck, color: 'text-warning', activeBg: 'bg-warning-50/60' },
  interview: { icon: CalendarClock, color: 'text-violet', activeBg: 'bg-violet-50/60' },
  offer: { icon: Briefcase, color: 'text-primary', activeBg: 'bg-primary-50/60' },
}

/** Mirrors aznar-api routes/platform.ts */
const nextStages: Record<ApplicantStage, ApplicantStage[]> = {
  applied: ['screening', 'interview', 'rejected', 'withdrawn'],
  screening: ['interview', 'rejected', 'withdrawn', 'applied'],
  interview: ['offer', 'rejected', 'withdrawn', 'screening'],
  offer: ['rejected', 'withdrawn', 'interview'],
  hired: [],
  rejected: ['applied'],
  withdrawn: ['applied'],
}

const openStages: ('applied' | 'screening' | 'interview' | 'offer')[] = ['applied', 'screening', 'interview', 'offer']
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

const toInput = (a: ApplicantInput): ApplicantInput => ({
  id: a.id,
  firstName: a.firstName,
  middleName: a.middleName,
  lastName: a.lastName,
  email: a.email,
  phone: a.phone,
  position: a.position,
  department: a.department,
  source: a.source,
  expectedSalary: a.expectedSalary,
  appliedDate: a.appliedDate,
  interviewAt: a.interviewAt,
  rating: a.rating,
  documents: a.documents,
  notes: a.notes,
})

const blank = (): ApplicantInput => ({
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  phone: '',
  position: '',
  department: '',
  source: '',
  expectedSalary: '',
  appliedDate: manilaToday(),
  interviewAt: null,
  rating: null,
  documents: {},
  notes: '',
})

/** Applicant tracking and pre-employment requirements (checklist #50, #51). */
export function RecruitmentPage() {
  const { data, isLoading } = useApplicants()
  const canManage = can(useAuth((s) => s.session?.user.role), 'employees.manage')
  const [filter, setFilter] = useState<'open' | ApplicantStage | 'all'>('open')
  const [dept, setDept] = useState<string>('all')
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<'cards' | 'board'>('cards')
  const [editing, setEditing] = useState<ApplicantInput | null>(null)
  const [viewing, setViewing] = useState<string | null>(null)

  const applicants = data ?? []

  const counts = useMemo(
    () => Object.fromEntries(applicantStages.map((s) => [s, applicants.filter((a) => a.stage === s).length])) as Record<ApplicantStage, number>,
    [applicants],
  )

  const openCount = openStages.reduce((sum, s) => sum + counts[s], 0)

  const deptOptions = useMemo(() => {
    const map = new Map<string, number>()
    for (const a of applicants) {
      if (a.department) map.set(a.department, (map.get(a.department) ?? 0) + 1)
    }
    return [...map.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [applicants])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return applicants.filter((a) => {
      if (viewMode === 'cards') {
        if (filter === 'open' && !openStages.includes(a.stage as (typeof openStages)[number])) return false
        if (filter !== 'all' && filter !== 'open' && a.stage !== filter) return false
      } else {
        if (!openStages.includes(a.stage as (typeof openStages)[number])) return false
      }
      if (dept !== 'all' && a.department !== dept) return false
      if (q && !`${a.fullName} ${a.position} ${a.department} ${a.source} ${a.email}`.toLowerCase().includes(q)) return false
      return true
    })
  }, [applicants, filter, dept, search, viewMode])

  const current = applicants.find((a) => a.id === viewing)
  const hasActiveFilter = search !== '' || dept !== 'all' || (viewMode === 'cards' && filter !== 'open')

  const resetFilters = () => {
    setSearch('')
    setDept('all')
    setFilter('open')
  }

  return (
    <div className="space-y-3.5">
      {/* Compact responsive header */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">People & Time</p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Recruitment</h1>
          <p className="mt-0.5 text-xs text-muted">
            Track applicants from application to job offer and pre-employment requirements. Hiring creates their AZONE account.
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <div className="inline-flex rounded-xl border border-line bg-surface p-0.5 shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                viewMode === 'cards' ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-primary-50 hover:text-primary',
              )}
            >
              <LayoutGrid className="size-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('board')}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                viewMode === 'board' ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-primary-50 hover:text-primary',
              )}
            >
              <Columns4 className="size-3.5" /> Pipeline
            </button>
          </div>

          {canManage && (
            <Button size="sm" className="h-9 px-3.5 text-xs sm:text-[13px]" onClick={() => setEditing(blank())}>
              <Plus className="size-3.5" /> Add applicant
            </Button>
          )}
        </div>
      </div>

      {/* Interactive 4-stage hairline KPI strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden sm:grid-cols-4 sm:divide-x sm:divide-y-0">
        {openStages.map((s) => {
          const meta = stageMeta[s]
          const Icon = meta.icon
          const active = viewMode === 'cards' && filter === s
          return (
            <button
              key={s}
              type="button"
              onClick={() => {
                setViewMode('cards')
                setFilter((cur) => (cur === s ? 'open' : s))
              }}
              className={cn('flex items-center justify-between px-4 py-3 text-left transition hover:bg-bg/70', active && meta.activeBg)}
            >
              <div>
                <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <Icon className={cn('size-3.5', meta.color)} />
                  {applicantStageLabels[s]}
                </p>
                <p className={cn('mt-0.5 text-xl font-bold tabular-nums', meta.color)}>{isLoading ? '—' : counts[s]}</p>
              </div>
              {active && <span className="rounded-full bg-surface px-2 py-0.5 text-[10px] font-bold text-primary ring-1 ring-line">Filtered</span>}
            </button>
          )
        })}
      </div>

      {/* Unified Filter Bar */}
      <div className="card p-2.5 sm:p-3">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-1">
            {viewMode === 'cards' ? (
              (['open', 'hired', 'rejected', 'withdrawn', 'all'] as const).map((f) => {
                const count = f === 'open' ? openCount : f === 'all' ? applicants.length : counts[f]
                const active = filter === f
                return (
                  <button
                    key={f}
                    type="button"
                    onClick={() => setFilter(f)}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition',
                      active ? 'bg-primary text-white shadow-xs' : 'text-ink hover:bg-primary-50 hover:text-primary',
                    )}
                  >
                    <span>{f === 'open' ? 'In progress' : f === 'all' ? 'All' : applicantStageLabels[f]}</span>
                    {count > 0 && (
                      <span
                        className={cn(
                          'rounded-full px-1.5 py-0.5 text-[10px] leading-none font-bold tabular-nums',
                          active ? 'bg-white/25 text-white' : 'bg-bg text-muted',
                        )}
                      >
                        {count}
                      </span>
                    )}
                  </button>
                )
              })
            ) : (
              <span className="px-2 text-xs font-semibold text-muted">
                Showing <strong className="text-navy">{filtered.length}</strong> active candidate{filtered.length === 1 ? '' : 's'} across 4 stages
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5 sm:gap-2">
            <label className="relative block flex-1 sm:w-56 sm:flex-none">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search applicant, role, source…"
                className="h-9 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:ring-3 focus:ring-primary-100 focus:outline-none"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label="Clear search"
                  className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </label>

            {deptOptions.length > 0 && (
              <DM.Root>
                <DM.Trigger
                  aria-label="Filter by department"
                  className={cn(
                    'group inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-semibold transition focus:outline-none focus-visible:ring-3 focus-visible:ring-primary-100',
                    dept !== 'all'
                      ? 'border-primary/40 bg-primary-50 text-primary'
                      : 'border-line bg-bg text-navy hover:border-primary-200 hover:bg-surface',
                  )}
                >
                  <Building2 className="size-3.5 text-muted" />
                  <span className="max-w-[140px] truncate">{dept === 'all' ? 'All departments' : dept}</span>
                  <ChevronDown className="size-3.5 text-muted transition-transform group-data-[state=open]:rotate-180" />
                </DM.Trigger>
                <DM.Portal>
                  <DM.Content align="end" sideOffset={6} className="z-50 w-56 rounded-2xl border border-line bg-surface p-1.5 shadow-float">
                    <DM.Label className="px-2.5 py-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">Department</DM.Label>
                    <DM.Separator className="my-1 h-px bg-line" />
                    <DM.Item
                      onSelect={() => setDept('all')}
                      className={cn(
                        'flex cursor-pointer items-center justify-between rounded-xl px-2.5 py-2 text-xs font-medium outline-none',
                        dept === 'all' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink data-highlighted:bg-primary-50/70',
                      )}
                    >
                      <span>All departments</span>
                      <Check className={cn('size-3.5 text-primary', dept === 'all' ? 'opacity-100' : 'opacity-0')} />
                    </DM.Item>
                    {deptOptions.map(([name, count]) => (
                      <DM.Item
                        key={name}
                        onSelect={() => setDept(name)}
                        className={cn(
                          'flex cursor-pointer items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-xs font-medium outline-none',
                          dept === name ? 'bg-primary-50 font-semibold text-primary' : 'text-ink data-highlighted:bg-primary-50/70',
                        )}
                      >
                        <span className="truncate">{name}</span>
                        <span className="flex items-center gap-1.5">
                          <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted">{count}</span>
                          <Check className={cn('size-3.5 text-primary', dept === name ? 'opacity-100' : 'opacity-0')} />
                        </span>
                      </DM.Item>
                    ))}
                  </DM.Content>
                </DM.Portal>
              </DM.Root>
            )}

            {hasActiveFilter && (
              <button type="button" onClick={resetFilters} className="px-1 text-xs font-semibold text-primary hover:underline">
                Reset
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content: Responsive 4-col Cards OR 4-Stage Pipeline Board */}
      {isLoading ? (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {Array.from({ length: 4 }, (_, i) => (
            <div key={i} className="card overflow-hidden">
              <div className="space-y-3 p-3.5">
                <div className="flex items-center gap-2.5">
                  <Skeleton className="size-9 shrink-0 rounded-full" />
                  <div className="flex-1 space-y-1.5">
                    <Skeleton className="h-3.5 w-3/4" />
                    <Skeleton className="h-2.5 w-1/2" />
                  </div>
                </div>
                <Skeleton className="h-3 w-2/3" />
                <Skeleton className="h-1.5 w-full rounded-full" />
              </div>
              <div className="flex justify-between border-t border-line bg-bg/60 px-3.5 py-2.5">
                <Skeleton className="h-3.5 w-16" />
                <Skeleton className="h-3.5 w-14" />
              </div>
            </div>
          ))}
        </div>
      ) : viewMode === 'board' ? (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
          {openStages.map((stage) => {
            const stageItems = filtered.filter((a) => a.stage === stage)
            const meta = stageMeta[stage]
            const Icon = meta.icon
            return (
              <div key={stage} className="card flex min-h-[260px] flex-col overflow-hidden">
                <div className="flex items-center justify-between border-b border-line bg-bg/70 px-3.5 py-2.5">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-navy">
                    <Icon className={cn('size-3.5', meta.color)} />
                    {applicantStageLabels[stage]}
                  </span>
                  <span className="rounded-full bg-surface px-2 py-0.5 text-[11px] font-bold text-muted ring-1 ring-line tabular-nums">
                    {stageItems.length}
                  </span>
                </div>
                <div className="flex-1 space-y-2.5 p-2.5">
                  {stageItems.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted/70">No candidates</p>
                  ) : (
                    stageItems.map((a) => <ApplicantCard key={a.id} applicant={a} compact onClick={() => setViewing(a.id)} />)
                  )}
                </div>
              </div>
            )
          })}
        </div>
      ) : filtered.length === 0 ? (
        <div className="card">
          <EmptyState
            icon={UserSearch}
            title={hasActiveFilter ? 'No matching applicants' : 'No applicants yet'}
            description={
              hasActiveFilter
                ? 'Try clearing your search or switching stage filters.'
                : canManage
                  ? 'Start building your hiring pipeline by adding your first applicant.'
                  : 'No applicants have been added yet.'
            }
          />
          <div className="pb-8 text-center">
            {hasActiveFilter ? (
              <Button variant="soft" size="sm" onClick={resetFilters}>
                Reset filters
              </Button>
            ) : (
              canManage && (
                <Button size="sm" onClick={() => setEditing(blank())}>
                  <Plus className="size-3.5" /> Add applicant
                </Button>
              )
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 sm:gap-3 md:grid-cols-3 lg:grid-cols-4 xl:gap-3.5 2xl:grid-cols-[repeat(auto-fill,minmax(270px,1fr))]">
          {filtered.map((a) => (
            <ApplicantCard key={a.id} applicant={a} onClick={() => setViewing(a.id)} />
          ))}
        </div>
      )}

      {current && <ApplicantDialog applicant={current} canManage={canManage} onClose={() => setViewing(null)} onEdit={() => setEditing(current)} />}
      {editing && <ApplicantForm initial={editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

function ApplicantCard({ applicant: a, compact = false, onClick }: { applicant: Applicant; compact?: boolean; onClick: () => void }) {
  const pct = a.documentsTotal > 0 ? Math.round((a.documentsReceived / a.documentsTotal) * 100) : 0
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'card card-hover group flex w-full min-w-0 flex-col overflow-hidden text-left focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100',
        compact && 'shadow-none hover:shadow-card',
      )}
    >
      <div className="flex flex-1 flex-col p-3 xl:p-3.5">
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <Avatar name={a.fullName} className="size-8 shrink-0 text-[11px] ring-2 xl:size-9 xl:text-xs" />
            <div className="min-w-0">
              <p className="truncate text-[13px] font-bold text-navy group-hover:text-primary xl:text-[13.5px]">{a.fullName}</p>
              <p className="truncate text-[11px] text-muted">{a.position}</p>
            </div>
          </div>
          {!compact && (
            <div className="shrink-0">
              <Badge size="sm" tone={stageTone[a.stage]}>
                {applicantStageLabels[a.stage]}
              </Badge>
            </div>
          )}
        </div>

        <div className="mt-2.5 space-y-1 text-[11px] text-muted xl:text-xs">
          {a.department && (
            <div className="flex items-center gap-1.5">
              <Building2 className="size-3 shrink-0" />
              <span className="truncate">{a.department}</span>
            </div>
          )}
          <div className="flex items-center justify-between gap-2">
            <span className="flex min-w-0 items-center gap-1.5">
              <Calendar className="size-3 shrink-0" />
              <span className="truncate">Applied {formatDate(a.appliedDate, 'MMM d, yyyy')}</span>
            </span>
            {a.rating && <Stars value={a.rating} />}
          </div>
          {a.source && <p className="truncate text-[10.5px] text-muted/80">Source: {a.source}</p>}
        </div>

        {/* Pre-employment checklist progress bar */}
        <div className="mt-3 space-y-1">
          <div className="flex items-center justify-between text-[10.5px]">
            <span className="flex items-center gap-1 font-medium text-muted">
              <FileCheck2 className="size-3" /> Requirements
            </span>
            <span className="font-bold text-navy tabular-nums">
              {a.documentsReceived}/{a.documentsTotal}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-bg">
            <div
              className={cn('h-full rounded-full transition-all', pct === 100 ? 'bg-success' : 'bg-primary')}
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      </div>

      {/* Footer strip */}
      <div className="flex items-center justify-between gap-2 border-t border-line bg-bg/70 px-3 py-2 text-[11.5px] xl:px-3.5">
        <span className="truncate font-semibold text-navy tabular-nums">
          {a.expectedSalary ? formatPeso(a.expectedSalary) : <span className="font-normal text-muted">Salary not set</span>}
        </span>
        <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-primary">
          Review <ArrowRight className="hover-arrow size-3 transition-transform" />
        </span>
      </div>
    </button>
  )
}

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex shrink-0" aria-label={`Rated ${value} of 5`}>
      {[1, 2, 3, 4, 5].map((i) => (
        <Star key={i} className={cn('size-3', i <= value ? 'fill-warning text-warning' : 'text-line')} />
      ))}
    </span>
  )
}

function ApplicantDialog({ applicant: a, canManage, onClose, onEdit }: { applicant: Applicant; canManage: boolean; onClose: () => void; onEdit: () => void }) {
  const m = useApplicantMutations()
  const navigate = useNavigate()
  const [note, setNote] = useState('')
  const [confirmDelete, setConfirmDelete] = useState(false)

  const toggleDoc = (d: PreEmploymentDoc) => {
    const got = a.documents[d]?.received
    m.save.mutate({ ...toInput(a), documents: { ...a.documents, [d]: got ? { received: false } : { received: true, date: manilaToday() } } })
  }

  const pct = a.documentsTotal > 0 ? Math.round((a.documentsReceived / a.documentsTotal) * 100) : 0

  return (
    <>
      <RD.Root open onOpenChange={(o) => !o && onClose()}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[88dvh] sm:w-[94vw] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl lg:max-w-3xl">
            {/* Pinned Header */}
            <div className="shrink-0 border-b border-line bg-surface px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5">
              <div className="flex items-start justify-between gap-4">
                <div className="flex min-w-0 items-center gap-3.5">
                  <Avatar name={a.fullName} className="size-12 shrink-0 text-sm ring-2" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <RD.Title className="truncate text-base font-bold text-navy sm:text-lg">{a.fullName}</RD.Title>
                      <Badge size="sm" tone={stageTone[a.stage]}>
                        {applicantStageLabels[a.stage]}
                      </Badge>
                      {a.rating && <Stars value={a.rating} />}
                    </div>
                    <RD.Description className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-muted">
                      <span className="font-semibold text-ink">{a.position}</span>
                      {a.department && (
                        <>
                          <span>·</span>
                          <span>{a.department}</span>
                        </>
                      )}
                      <span>·</span>
                      <span>Applied {formatDate(a.appliedDate)}</span>
                    </RD.Description>
                  </div>
                </div>
                <RD.Close className="rounded-xl p-1.5 text-muted hover:bg-primary-50 hover:text-primary" aria-label="Close">
                  <X className="size-5" />
                </RD.Close>
              </div>
            </div>

            {/* Scrollable Body */}
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] sm:px-6 sm:py-5">
              {/* Contact & Offer Snapshot */}
              <div className="grid grid-cols-1 gap-2.5 rounded-2xl border border-line bg-bg/55 p-3.5 text-xs sm:grid-cols-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Mail className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate font-medium text-navy">{a.email || 'No email'}</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Phone className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate font-medium text-navy">{a.phone || 'No phone'}</span>
                </div>
                <div className="flex items-center gap-2 min-w-0">
                  <Briefcase className="size-3.5 shrink-0 text-muted" />
                  <span className="truncate font-semibold text-navy tabular-nums">
                    {a.expectedSalary ? `Expects ${formatPeso(a.expectedSalary)}` : 'Expected salary not set'}
                  </span>
                </div>
                {a.interviewAt && (
                  <div className="flex items-center gap-2 sm:col-span-3">
                    <CalendarClock className="size-3.5 shrink-0 text-primary" />
                    <span className="font-semibold text-primary">
                      Interview: {new Date(a.interviewAt).toLocaleString('en-PH', { dateStyle: 'medium', timeStyle: 'short' })}
                    </span>
                  </div>
                )}
              </div>

              {a.notes && <p className="rounded-2xl border border-line bg-bg/50 px-4 py-3 text-xs leading-relaxed whitespace-pre-line text-ink">{a.notes}</p>}

              {/* Pre-employment requirements checklist */}
              <section className="rounded-2xl border border-line bg-bg/55 p-4">
                <div className="mb-3 flex items-center justify-between gap-2">
                  <h3 className="text-xs font-bold tracking-wide text-navy uppercase">
                    Pre-employment requirements ({a.documentsReceived}/{a.documentsTotal})
                  </h3>
                  <span className="text-xs font-bold text-primary tabular-nums">{pct}%</span>
                </div>
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-surface">
                  <div className={cn('h-full rounded-full transition-all', pct === 100 ? 'bg-success' : 'bg-primary')} style={{ width: `${pct}%` }} />
                </div>
                <ul className="grid gap-1.5 sm:grid-cols-2">
                  {(Object.keys(preEmploymentDocs) as PreEmploymentDoc[]).map((d) => {
                    const got = a.documents[d]?.received
                    return (
                      <li key={d}>
                        <button
                          type="button"
                          disabled={!canManage || m.save.isPending}
                          onClick={() => toggleDoc(d)}
                          className={cn(
                            'flex w-full items-center gap-2 rounded-xl border px-3 py-2 text-left text-xs transition',
                            got
                              ? 'border-success/30 bg-surface font-semibold text-navy'
                              : 'border-line bg-surface/60 text-muted hover:border-primary-200 hover:bg-surface',
                          )}
                        >
                          {got ? <CheckCircle2 className="size-4 shrink-0 text-success" /> : <Circle className="size-4 shrink-0 text-muted/50" />}
                          <span className="flex-1 truncate">{preEmploymentDocs[d]}</span>
                          {got && a.documents[d]?.date && <span className="text-[10.5px] font-normal text-muted">{formatDate(a.documents[d]!.date!, 'MMM d')}</span>}
                        </button>
                      </li>
                    )
                  })}
                </ul>
              </section>

              {/* Stage History */}
              <section className="rounded-2xl border border-line bg-bg/55 p-4">
                <h3 className="mb-2.5 text-xs font-bold tracking-wide text-navy uppercase">Stage history</h3>
                <ol className="space-y-1.5 text-xs text-muted">
                  {a.stageHistory.map((h, i) => (
                    <li key={i} className="flex flex-wrap items-center gap-1.5">
                      <Badge size="sm" tone={stageTone[h.stage]}>
                        {applicantStageLabels[h.stage]}
                      </Badge>
                      <span>· {formatDate(h.date)} · {h.by}</span>
                      {h.note && <span className="text-ink">— {h.note}</span>}
                    </li>
                  ))}
                </ol>
              </section>

              {a.employeeId && (
                <Link to={`/app/employees/${a.employeeId}`} className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline">
                  <UserPlus className="size-4" /> Open their employee profile →
                </Link>
              )}
            </div>

            {/* Pinned Stage Actions Footer */}
            {canManage && a.stage !== 'hired' && (
              <div className="shrink-0 space-y-2.5 border-t border-line bg-surface px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
                {(m.move.isError || m.save.isError) && (
                  <p className="rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{errorText(m.move.error ?? m.save.error)}</p>
                )}
                <Input
                  placeholder="Optional note when moving stage…"
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="py-2 text-xs"
                />
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {a.stage === 'offer' && (
                      <Button size="sm" className="h-8.5 text-xs" onClick={() => navigate(`/app/employees/new?applicant=${a.id}`)}>
                        <UserPlus className="size-3.5" /> Hire as employee
                      </Button>
                    )}
                    {nextStages[a.stage].map((s) => (
                      <Button
                        key={s}
                        size="sm"
                        className="h-8.5 text-xs"
                        variant={s === 'rejected' || s === 'withdrawn' ? 'outline' : 'soft'}
                        disabled={m.move.isPending}
                        onClick={() => m.move.mutate({ id: a.id, stage: s, note }, { onSuccess: () => setNote('') })}
                      >
                        Move to {applicantStageLabels[s]}
                      </Button>
                    ))}
                  </div>
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" className="h-8.5 text-xs" onClick={onEdit}>
                      <Pencil className="size-3.5" /> Edit
                    </Button>
                    <Button size="sm" variant="ghost" className="h-8.5 text-xs text-danger hover:bg-danger-50" onClick={() => setConfirmDelete(true)}>
                      <Trash2 className="size-3.5" /> Delete
                    </Button>
                  </div>
                </div>
              </div>
            )}
          </RD.Content>
        </RD.Portal>
      </RD.Root>

      {/* Clean Delete Confirmation Modal */}
      {confirmDelete && (
        <Dialog
          open
          onOpenChange={(o) => !o && setConfirmDelete(false)}
          title="Delete application?"
          description={`Remove ${a.fullName}'s application permanently.`}
        >
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" size="sm" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-danger text-white hover:bg-danger/90"
              disabled={m.remove.isPending}
              onClick={() => m.remove.mutate(a.id, { onSuccess: () => { setConfirmDelete(false); onClose() } })}
            >
              <Trash2 className="size-3.5" /> {m.remove.isPending ? 'Deleting…' : 'Confirm delete'}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  )
}

function ApplicantForm({ initial, onClose }: { initial: ApplicantInput; onClose: () => void }) {
  const company = useCompany((s) => s.company)
  const { save } = useApplicantMutations()
  const [v, setV] = useState<ApplicantInput>(() => toInput(initial))
  const set = (patch: Partial<ApplicantInput>) => setV({ ...v, ...patch })
  const toLocal = (iso: string | null) => (iso ? new Date(new Date(iso).getTime() + 8 * 3600_000).toISOString().slice(0, 16) : '')

  return (
    <RD.Root open onOpenChange={(o) => !o && !save.isPending && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl border border-line bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:max-h-[88dvh] sm:w-[94vw] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl lg:max-w-3xl">
          {/* Pinned Header */}
          <div className="shrink-0 border-b border-line bg-surface px-5 pt-4 pb-3.5 sm:px-6 sm:pt-5">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-2xl bg-primary-50 text-primary">
                  <UserPlus className="size-5" />
                </span>
                <div>
                  <RD.Title className="text-base font-bold text-navy sm:text-lg">
                    {v.id ? `Edit ${v.firstName} ${v.lastName}` : 'Add applicant'}
                  </RD.Title>
                  <RD.Description className="mt-0.5 text-xs text-muted">
                    Enter candidate contact details, target role, interview schedule and evaluation notes.
                  </RD.Description>
                </div>
              </div>
              <RD.Close className="rounded-xl p-1.5 text-muted hover:bg-primary-50 hover:text-primary" aria-label="Close">
                <X className="size-5" />
              </RD.Close>
            </div>
          </div>

          {/* Scrollable Body */}
          <form
            className="flex min-h-0 flex-1 flex-col"
            onSubmit={async (e) => {
              e.preventDefault()
              await save.mutateAsync({ ...v, expectedSalary: v.expectedSalary.replace(/,/g, '') })
              onClose()
            }}
          >
            <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin] sm:px-6 sm:py-5">
              {/* Panel 1: Candidate info */}
              <section className="rounded-2xl border border-line bg-bg/55 p-4">
                <div className="mb-3.5 flex items-center gap-2 border-b border-line pb-2.5">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <UserRound className="size-3.5" />
                  </span>
                  <h3 className="text-xs font-bold tracking-wide text-navy uppercase">Candidate details</h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="First name">
                    <Input required value={v.firstName} onChange={(e) => set({ firstName: e.target.value })} />
                  </Field>
                  <Field label="Middle name">
                    <Input placeholder="Optional" value={v.middleName} onChange={(e) => set({ middleName: e.target.value })} />
                  </Field>
                  <Field label="Last name">
                    <Input required value={v.lastName} onChange={(e) => set({ lastName: e.target.value })} />
                  </Field>
                  <Field label="Email">
                    <Input type="email" placeholder="name@email.com" value={v.email} onChange={(e) => set({ email: e.target.value })} />
                  </Field>
                  <Field label="Phone">
                    <Input placeholder="+63 917…" value={v.phone} onChange={(e) => set({ phone: e.target.value })} />
                  </Field>
                  <Field label="Applied on">
                    <Input type="date" value={v.appliedDate} onChange={(e) => set({ appliedDate: e.target.value })} />
                  </Field>
                </div>
              </section>

              {/* Panel 2: Role & evaluation */}
              <section className="rounded-2xl border border-line bg-bg/55 p-4">
                <div className="mb-3.5 flex items-center gap-2 border-b border-line pb-2.5">
                  <span className="flex size-7 items-center justify-center rounded-lg bg-primary-50 text-primary">
                    <Briefcase className="size-3.5" />
                  </span>
                  <h3 className="text-xs font-bold tracking-wide text-navy uppercase">Role & evaluation</h3>
                </div>
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <Field label="Position applied for">
                    <Input required minLength={2} placeholder="e.g. Accounting Staff" value={v.position} onChange={(e) => set({ position: e.target.value })} />
                  </Field>
                  <Field label="Department">
                    <Select value={v.department} onChange={(e) => set({ department: e.target.value })}>
                      <option value="">Select department…</option>
                      <DepartmentOptions company={company} current={v.department} />
                    </Select>
                  </Field>
                  <Field label="Source">
                    <Input placeholder="Walk-in, JobStreet, referral…" value={v.source} onChange={(e) => set({ source: e.target.value })} />
                  </Field>
                  <Field label="Expected monthly salary (₱)">
                    <Input inputMode="decimal" placeholder="25000" value={v.expectedSalary} onChange={(e) => set({ expectedSalary: e.target.value })} />
                  </Field>
                  <Field label="Interview schedule">
                    <Input
                      type="datetime-local"
                      value={toLocal(v.interviewAt)}
                      onChange={(e) => set({ interviewAt: e.target.value ? new Date(`${e.target.value}:00+08:00`).toISOString() : null })}
                    />
                  </Field>
                  <div>
                    <span className="mb-1.5 block text-sm font-semibold text-navy">Rating</span>
                    <div className="flex h-[42px] items-center gap-1 rounded-xl border border-line bg-surface px-3">
                      {[1, 2, 3, 4, 5].map((n) => (
                        <button
                          key={n}
                          type="button"
                          onClick={() => set({ rating: v.rating === n ? null : n })}
                          aria-label={`Rate ${n} stars`}
                          className="rounded-md p-0.5 transition hover:scale-110"
                        >
                          <Star className={cn('size-5', v.rating && n <= v.rating ? 'fill-warning text-warning' : 'text-line hover:text-warning/60')} />
                        </button>
                      ))}
                      {v.rating && <span className="ml-auto text-xs font-bold text-navy">{v.rating}/5</span>}
                    </div>
                  </div>
                  <div className="sm:col-span-3">
                    <Field label="Notes">
                      <Textarea className="min-h-[72px]" placeholder="Interview impressions, referrals, or follow-up notes…" value={v.notes} onChange={(e) => set({ notes: e.target.value })} />
                    </Field>
                  </div>
                </div>
              </section>
            </div>

            {/* Pinned Footer */}
            <div className="shrink-0 border-t border-line bg-surface px-5 py-3.5 pb-[max(0.875rem,env(safe-area-inset-bottom))] sm:px-6">
              {save.isError && <p className="mb-2.5 rounded-xl bg-danger-50 px-3 py-2 text-xs font-medium text-danger">{errorText(save.error)}</p>}
              <div className="flex items-center justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" className="h-9 px-4" onClick={onClose} disabled={save.isPending}>
                  Cancel
                </Button>
                <Button type="submit" size="sm" className="h-9 px-5" disabled={save.isPending}>
                  {save.isPending ? 'Saving…' : v.id ? 'Save changes' : 'Add applicant'}
                </Button>
              </div>
            </div>
          </form>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
