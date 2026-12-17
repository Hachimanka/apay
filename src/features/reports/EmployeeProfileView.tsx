import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DM from '@radix-ui/react-dropdown-menu'
import * as RD from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Copy,
  ExternalLink,
  Filter,
  IdCard,
  Mail,
  MapPin,
  Phone,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import { Pagination } from '@/components/ui/Pagination'
import { formatDate, formatPeso } from '@/lib/format'
import { cn } from '@/lib/cn'
import type { Report, ReportCell } from '@/services/types'

const PAGE_SIZE = 20

type SectionKey = 'overview' | 'personal' | 'employment' | 'contact' | 'gov'
type SortKey = 'name' | 'department' | 'age' | 'hireDate' | 'tenure' | 'monthlyBasic' | 'govComplete'

type ProfileRow = {
  id: string | null
  displayName: string
  avatarVersion: string | null
  employeeNo: string
  name: string
  gender: string
  civilStatus: string
  birthday: string | null
  age: number | null
  department: string
  position: string
  level: string
  employmentType: string
  status: string
  hireDate: string | null
  tenure: number
  monthlyBasic: string
  email: string
  phone: string
  address: string
  tin: string
  sss: string
  philhealth: string
  pagibig: string
  govComplete: number
}

const SECTIONS: { key: SectionKey; label: string }[] = [
  { key: 'overview', label: 'Overview' },
  { key: 'personal', label: 'Personal' },
  { key: 'employment', label: 'Employment' },
  { key: 'contact', label: 'Contact' },
  { key: 'gov', label: 'Gov IDs' },
]

function str(v: ReportCell | undefined): string {
  return v === null || v === undefined ? '' : String(v).trim()
}

function titleCase(s: string): string {
  if (!s) return '—'
  return s
    .replaceAll('_', ' ')
    .split(/\s+/)
    .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : ''))
    .join(' ')
}

function statusBadge(status: string) {
  const s = status.toLowerCase()
  if (s === 'active') return { label: 'Active', cls: 'bg-success-50 text-success', dot: 'bg-success' }
  if (s === 'on_leave' || s === 'on leave') return { label: 'On leave', cls: 'bg-warning-50 text-warning', dot: 'bg-warning' }
  if (s === 'resigned' || s === 'inactive') return { label: titleCase(s), cls: 'bg-danger-50 text-danger', dot: 'bg-danger' }
  return { label: titleCase(s || 'Unknown'), cls: 'bg-bg text-muted', dot: 'bg-muted' }
}

function formatIsoDate(iso: string | null): string {
  if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '—'
  return formatDate(iso)
}

function ProfileAvatar({ row, className }: { row: ProfileRow; className?: string }) {
  if (row.id && row.avatarVersion) {
    return (
      <EmployeeAvatar
        employee={{ id: row.id, fullName: row.displayName, avatarVersion: row.avatarVersion }}
        className={className}
      />
    )
  }
  return <Avatar name={row.displayName} className={className} />
}

/** Executive Employee Profile report view: zero-clip grouped master table + dossier cards + full 21-field inspector modal. */
export function EmployeeProfileView({ report, mode }: { report: Report; mode: 'table' | 'cards' }) {
  const [section, setSection] = useState<SectionKey>('overview')
  const [deptFilter, setDeptFilter] = useState<string>('ALL')
  const [statusFilter, setStatusFilter] = useState<string>('ALL')
  const [missingGovOnly, setMissingGovOnly] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; desc: boolean }>({ key: 'name', desc: false })
  const [page, setPage] = useState(0)
  const [selected, setSelected] = useState<ProfileRow | null>(null)

  const parsed: ProfileRow[] = useMemo(
    () =>
      report.rows.map((r) => {
        const name = str(r.name)
        const displayName = str(r.displayName) || (name.includes(',') ? name.split(',').reverse().map((s) => s.trim()).join(' ') : name)
        const tin = str(r.tin)
        const sss = str(r.sss)
        const philhealth = str(r.philhealth)
        const pagibig = str(r.pagibig)
        const govComplete = [tin, sss, philhealth, pagibig].filter(Boolean).length
        return {
          id: str(r.id) || null,
          displayName,
          avatarVersion: str(r.avatarVersion) || null,
          employeeNo: str(r.employeeNo),
          name,
          gender: str(r.gender),
          civilStatus: str(r.civilStatus),
          birthday: str(r.birthday) || null,
          age: r.age !== null && r.age !== undefined && r.age !== '' ? Number(r.age) : null,
          department: str(r.department),
          position: str(r.position),
          level: str(r.level),
          employmentType: str(r.employmentType),
          status: str(r.status) || 'active',
          hireDate: str(r.hireDate) || null,
          tenure: Number(r.tenure ?? 0),
          monthlyBasic: str(r.monthlyBasic) || '0',
          email: str(r.email),
          phone: str(r.phone),
          address: str(r.address),
          tin,
          sss,
          philhealth,
          pagibig,
          govComplete,
        }
      }),
    [report.rows],
  )

  const departments = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of parsed) {
      const d = r.department || 'Not set'
      counts.set(d, (counts.get(d) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [parsed])

  const statuses = useMemo(() => {
    const counts = new Map<string, number>()
    for (const r of parsed) {
      const s = r.status.toLowerCase()
      counts.set(s, (counts.get(s) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1])
  }, [parsed])

  const summary = useMemo(() => {
    const total = parsed.length
    const active = parsed.filter((r) => r.status.toLowerCase() === 'active').length
    const onLeave = parsed.filter((r) => r.status.toLowerCase() === 'on_leave').length
    const resigned = parsed.filter((r) => r.status.toLowerCase() === 'resigned').length
    const avgTenure = total ? Math.round((parsed.reduce((s, r) => s + r.tenure, 0) / total) * 10) / 10 : 0
    const totalGovSlots = total * 4
    const filledGovSlots = parsed.reduce((s, r) => s + r.govComplete, 0)
    const govPct = totalGovSlots ? Math.round((filledGovSlots / totalGovSlots) * 100) : 100
    const incompleteGovCount = parsed.filter((r) => r.govComplete < 4).length
    return { total, active, onLeave, resigned, deptCount: departments.length, avgTenure, govPct, incompleteGovCount }
  }, [parsed, departments.length])

  const filtered = useMemo(() => {
    const list = parsed.filter((r) => {
      if (deptFilter !== 'ALL' && (r.department || 'Not set') !== deptFilter) return false
      if (statusFilter !== 'ALL' && r.status.toLowerCase() !== statusFilter) return false
      if (missingGovOnly && r.govComplete >= 4) return false
      return true
    })

    return [...list].sort((a, b) => {
      let cmp = 0
      switch (sort.key) {
        case 'name':
          cmp = a.name.localeCompare(b.name)
          break
        case 'department':
          cmp = a.department.localeCompare(b.department) || a.name.localeCompare(b.name)
          break
        case 'age':
          cmp = (a.age ?? -1) - (b.age ?? -1)
          break
        case 'hireDate':
          cmp = (a.hireDate ?? '').localeCompare(b.hireDate ?? '')
          break
        case 'tenure':
          cmp = a.tenure - b.tenure
          break
        case 'monthlyBasic':
          cmp = Number(a.monthlyBasic) - Number(b.monthlyBasic)
          break
        case 'govComplete':
          cmp = a.govComplete - b.govComplete
          break
      }
      return sort.desc ? -cmp : cmp
    })
  }, [parsed, deptFilter, statusFilter, missingGovOnly, sort])

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const safePage = Math.min(page, totalPages - 1)
  const visible = useMemo(() => filtered.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE), [filtered, safePage])

  const hasLocalFilters = deptFilter !== 'ALL' || statusFilter !== 'ALL' || missingGovOnly

  const toggleSort = (key: SortKey, defaultDesc = false) => {
    setSort((s) => (s.key === key ? { key, desc: !s.desc } : { key, desc: defaultDesc }))
    setPage(0)
  }

  const resetFilters = () => {
    setDeptFilter('ALL')
    setStatusFilter('ALL')
    setMissingGovOnly(false)
    setPage(0)
  }

  if (!parsed.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={Users}
          title="No matching employee profiles"
          description="Try clearing the search filter or add employees to populate the master list."
        />
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Users className="size-3.5 text-primary" /> Employees
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{summary.total}</span>
            <span className="truncate text-[11px] font-semibold text-muted">
              {summary.active} active
              {summary.onLeave > 0 ? ` · ${summary.onLeave} leave` : ''}
              {summary.resigned > 0 ? ` · ${summary.resigned} resigned` : ''}
            </span>
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Building2 className="size-3.5 text-primary" /> Departments
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{summary.deptCount}</span>
            {departments[0] && (
              <span className="truncate text-[11px] font-semibold text-muted">
                Top: {departments[0][0]} ({departments[0][1]})
              </span>
            )}
          </p>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Clock className="size-3.5 text-primary" /> Average tenure
          </p>
          <p className="mt-1 flex items-baseline gap-1.5 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{summary.avgTenure}</span>
            <span className="text-xs font-semibold text-muted">years</span>
          </p>
        </div>

        <div className={cn('px-4 py-3', summary.incompleteGovCount > 0 ? 'bg-warning-50/45' : 'bg-success-50/45')}>
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              summary.incompleteGovCount > 0 ? 'text-warning' : 'text-success',
            )}
          >
            {summary.incompleteGovCount > 0 ? (
              <>
                <AlertTriangle className="size-3.5" /> Gov ID readiness
              </>
            ) : (
              <>
                <CheckCircle2 className="size-3.5" /> Gov ID readiness
              </>
            )}
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                'text-lg font-extrabold tracking-tight tabular-nums',
                summary.incompleteGovCount > 0 ? 'text-warning' : 'text-success',
              )}
            >
              {summary.govPct}%
            </span>
            {summary.incompleteGovCount > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setSection('gov')
                  setMissingGovOnly((v) => !v)
                  setPage(0)
                }}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                {missingGovOnly ? 'Show all' : `${summary.incompleteGovCount} incomplete →`}
              </button>
            ) : (
              <span className="text-[11px] font-semibold text-success">All 4 IDs on file</span>
            )}
          </div>
        </div>
      </div>

      {/* Single-Row Section Tabs & Clean Dropdown Filters */}
      <div className="card flex flex-col gap-2.5 px-3.5 py-2.5 lg:flex-row lg:items-center lg:justify-between print:hidden">
        {mode === 'table' ? (
          <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-bg/60 p-0.5">
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                type="button"
                onClick={() => setSection(s.key)}
                className={cn(
                  'inline-flex h-7.5 items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  section === s.key ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                )}
              >
                <span>{s.label}</span>
                {s.key === 'gov' && summary.incompleteGovCount > 0 && (
                  <span className="rounded-full bg-warning-50 px-1.5 py-0.25 text-[10px] font-bold text-warning tabular-nums">
                    {summary.incompleteGovCount}
                  </span>
                )}
              </button>
            ))}
          </div>
        ) : (
          <p className="text-xs font-semibold text-muted">
            Showing <span className="text-navy tabular-nums">{filtered.length}</span> employee
            {filtered.length === 1 ? '' : 's'} · Click any card for full 21-field dossier
          </p>
        )}

        {/* Right: Department Dropdown + Status Dropdown + Reset */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Department Dropdown */}
          <DM.Root>
            <DM.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex h-8.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                  deptFilter === 'ALL'
                    ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                    : 'border-primary/40 bg-primary-50/75 text-primary',
                )}
              >
                <Building2 className="size-3.5 text-primary" />
                <span className="max-w-36 truncate">{deptFilter === 'ALL' ? 'All departments' : deptFilter}</span>
                <ChevronDown className="size-3.5 text-muted" />
              </button>
            </DM.Trigger>
            <DM.Portal>
              <DM.Content
                align="end"
                sideOffset={6}
                className="z-50 max-h-72 w-60 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                <DM.Item
                  onSelect={() => {
                    setDeptFilter('ALL')
                    setPage(0)
                  }}
                  className={cn(
                    'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                    deptFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                  )}
                >
                  <span>All departments</span>
                  <span className="flex items-center gap-1.5">
                    <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                      {parsed.length}
                    </span>
                    {deptFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                  </span>
                </DM.Item>
                <DM.Separator className="my-1 h-px bg-line" />
                {departments.map(([dept, count]) => (
                  <DM.Item
                    key={dept}
                    onSelect={() => {
                      setDeptFilter(dept)
                      setPage(0)
                    }}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                      deptFilter === dept ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span className="truncate">{dept}</span>
                    <span className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                        {count}
                      </span>
                      {deptFilter === dept && <Check className="size-3.5 text-primary" />}
                    </span>
                  </DM.Item>
                ))}
              </DM.Content>
            </DM.Portal>
          </DM.Root>

          {/* Status Dropdown */}
          <DM.Root>
            <DM.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex h-8.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                  statusFilter === 'ALL'
                    ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                    : 'border-primary/40 bg-primary-50/75 text-primary',
                )}
              >
                <Filter className="size-3.5 text-muted" />
                <span>{statusFilter === 'ALL' ? 'All statuses' : titleCase(statusFilter)}</span>
                <ChevronDown className="size-3.5 text-muted" />
              </button>
            </DM.Trigger>
            <DM.Portal>
              <DM.Content
                align="end"
                sideOffset={6}
                className="z-50 w-48 rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                <DM.Item
                  onSelect={() => {
                    setStatusFilter('ALL')
                    setPage(0)
                  }}
                  className={cn(
                    'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                    statusFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                  )}
                >
                  <span>All statuses</span>
                  {statusFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                </DM.Item>
                <DM.Separator className="my-1 h-px bg-line" />
                {statuses.map(([st, count]) => {
                  const badge = statusBadge(st)
                  return (
                    <DM.Item
                      key={st}
                      onSelect={() => {
                        setStatusFilter(st)
                        setPage(0)
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                        statusFilter === st ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <span className={cn('size-2 rounded-full', badge.dot)} />
                        <span>{badge.label}</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                          {count}
                        </span>
                        {statusFilter === st && <Check className="size-3.5 text-primary" />}
                      </span>
                    </DM.Item>
                  )
                })}
              </DM.Content>
            </DM.Portal>
          </DM.Root>

          {hasLocalFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-bg/60 px-2.5 text-xs font-semibold text-muted transition hover:border-primary/40 hover:text-navy"
            >
              <X className="size-3.5" /> Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Content */}
      {!filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={Users}
            title="No employees match these filters"
            description="Try clearing the department, status, or Gov ID filter."
          />
          <button
            type="button"
            onClick={resetFilters}
            className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-line bg-surface px-3 py-1.5 text-xs font-semibold text-navy hover:border-primary/45 hover:text-primary"
          >
            Reset filters
          </button>
        </div>
      ) : mode === 'cards' ? (
        /* Executive Profile Cards Grid */
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
          {visible.map((row) => (
            <EmployeeProfileCard key={row.id ?? row.employeeNo} row={row} onOpen={() => setSelected(row)} />
          ))}
        </div>
      ) : (
        /* Zero-Clip Grouped Master Table */
        <div className="card overflow-hidden">
          <div className="hidden lg:block">
            <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[26%] py-3 pr-2 pl-4">
                    <SortBtn label="Employee" active={sort.key === 'name'} desc={sort.desc} onClick={() => toggleSort('name')} />
                  </th>

                  {section === 'overview' && (
                    <>
                      <th className="w-[23%] px-2 py-3">
                        <SortBtn
                          label="Role & department"
                          active={sort.key === 'department'}
                          desc={sort.desc}
                          onClick={() => toggleSort('department')}
                        />
                      </th>
                      <th className="w-[14%] px-2 py-3">Status & type</th>
                      <th className="w-[13%] px-2 py-3 text-right">
                        <SortBtn
                          label="Tenure"
                          align="right"
                          active={sort.key === 'tenure'}
                          desc={sort.desc}
                          onClick={() => toggleSort('tenure', true)}
                        />
                      </th>
                      <th className="w-[13%] px-2 py-3 text-right">
                        <SortBtn
                          label="Monthly basic"
                          align="right"
                          active={sort.key === 'monthlyBasic'}
                          desc={sort.desc}
                          onClick={() => toggleSort('monthlyBasic', true)}
                        />
                      </th>
                      <th className="w-[11%] py-3 pr-4 pl-2 text-right">
                        <SortBtn
                          label="Gov IDs"
                          align="right"
                          active={sort.key === 'govComplete'}
                          desc={sort.desc}
                          onClick={() => toggleSort('govComplete')}
                        />
                      </th>
                    </>
                  )}

                  {section === 'personal' && (
                    <>
                      <th className="w-[10%] px-2 py-3">Gender</th>
                      <th className="w-[12%] px-2 py-3">Civil status</th>
                      <th className="w-[14%] px-2 py-3">Birthday</th>
                      <th className="w-[8%] px-2 py-3 text-right">
                        <SortBtn
                          label="Age"
                          align="right"
                          active={sort.key === 'age'}
                          desc={sort.desc}
                          onClick={() => toggleSort('age', true)}
                        />
                      </th>
                      <th className="w-[30%] py-3 pr-4 pl-2">Present address</th>
                    </>
                  )}

                  {section === 'employment' && (
                    <>
                      <th className="w-[22%] px-2 py-3">
                        <SortBtn
                          label="Department & position"
                          active={sort.key === 'department'}
                          desc={sort.desc}
                          onClick={() => toggleSort('department')}
                        />
                      </th>
                      <th className="w-[13%] px-2 py-3">Level</th>
                      <th className="w-[14%] px-2 py-3">Type & status</th>
                      <th className="w-[13%] px-2 py-3">
                        <SortBtn
                          label="Hired"
                          active={sort.key === 'hireDate'}
                          desc={sort.desc}
                          onClick={() => toggleSort('hireDate', true)}
                        />
                      </th>
                      <th className="w-[12%] py-3 pr-4 pl-2 text-right">
                        <SortBtn
                          label="Monthly basic"
                          align="right"
                          active={sort.key === 'monthlyBasic'}
                          desc={sort.desc}
                          onClick={() => toggleSort('monthlyBasic', true)}
                        />
                      </th>
                    </>
                  )}

                  {section === 'contact' && (
                    <>
                      <th className="w-[26%] px-2 py-3">Email</th>
                      <th className="w-[17%] px-2 py-3">Phone</th>
                      <th className="w-[31%] py-3 pr-4 pl-2">Present address</th>
                    </>
                  )}

                  {section === 'gov' && (
                    <>
                      <th className="w-[16%] px-2 py-3">TIN</th>
                      <th className="w-[16%] px-2 py-3">SSS</th>
                      <th className="w-[16%] px-2 py-3">PhilHealth</th>
                      <th className="w-[16%] px-2 py-3">Pag-IBIG</th>
                      <th className="w-[10%] py-3 pr-4 pl-2 text-right">Status</th>
                    </>
                  )}
                </tr>
              </thead>

              <tbody className="divide-y divide-line">
                {visible.map((row) => {
                  const st = statusBadge(row.status)
                  return (
                    <tr
                      key={row.id ?? row.employeeNo}
                      onClick={() => setSelected(row)}
                      className="group cursor-pointer transition hover:bg-primary-50/35"
                    >
                      {/* Shared Identity Column (Zero Wrapping) */}
                      <td className="py-2.5 pr-2 pl-4">
                        <div className="flex min-w-0 items-center gap-2.5">
                          <ProfileAvatar row={row} className="size-8 shrink-0 text-[11px] ring-2" />
                          <div className="min-w-0">
                            <p className="truncate font-bold text-navy transition group-hover:text-primary">{row.name}</p>
                            <p className="truncate font-mono text-[11px] text-muted">{row.employeeNo || '—'}</p>
                          </div>
                        </div>
                      </td>

                      {section === 'overview' && (
                        <>
                          <td className="px-2 py-2.5">
                            <p className="truncate font-semibold text-ink">{row.position || '—'}</p>
                            <p className="truncate text-[11px] text-muted">
                              {row.department || 'No department'}
                              {row.level ? ` · ${row.level}` : ''}
                            </p>
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap',
                                  st.cls,
                                )}
                              >
                                <span className={cn('size-1.5 rounded-full', st.dot)} />
                                {st.label}
                              </span>
                              {row.employmentType && (
                                <span className="pl-0.5 text-[11px] text-muted">{row.employmentType}</span>
                              )}
                            </div>
                          </td>
                          <td className="px-2 py-2.5 text-right whitespace-nowrap tabular-nums">
                            <p className="font-bold text-navy">{row.tenure} yrs</p>
                            <p className="text-[11px] text-muted">{formatIsoDate(row.hireDate)}</p>
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold whitespace-nowrap text-navy tabular-nums">
                            {formatPeso(row.monthlyBasic)}
                          </td>
                          <td className="py-2.5 pr-4 pl-2 text-right">
                            <div className="inline-flex items-center gap-1.5">
                              <span
                                className={cn(
                                  'rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap tabular-nums',
                                  row.govComplete === 4 ? 'bg-success-50 text-success' : 'bg-warning-50 text-warning',
                                )}
                              >
                                {row.govComplete}/4
                              </span>
                              <ChevronRight className="size-3.5 text-muted/60 transition group-hover:translate-x-0.5 group-hover:text-primary" />
                            </div>
                          </td>
                        </>
                      )}

                      {section === 'personal' && (
                        <>
                          <td className="px-2 py-2.5 whitespace-nowrap text-ink">{titleCase(row.gender)}</td>
                          <td className="px-2 py-2.5 whitespace-nowrap text-ink">{titleCase(row.civilStatus)}</td>
                          <td className="px-2 py-2.5 whitespace-nowrap text-ink tabular-nums">
                            {formatIsoDate(row.birthday)}
                          </td>
                          <td className="px-2 py-2.5 text-right font-bold whitespace-nowrap text-navy tabular-nums">
                            {row.age !== null ? `${row.age}` : '—'}
                          </td>
                          <td className="py-2.5 pr-4 pl-2">
                            <p className="truncate text-ink" title={row.address}>
                              {row.address || '—'}
                            </p>
                          </td>
                        </>
                      )}

                      {section === 'employment' && (
                        <>
                          <td className="px-2 py-2.5">
                            <p className="truncate font-semibold text-ink">{row.department || '—'}</p>
                            <p className="truncate text-[11px] text-muted">{row.position || '—'}</p>
                          </td>
                          <td className="px-2 py-2.5">
                            {row.level ? (
                              <span className="inline-block max-w-full truncate rounded-md bg-bg px-2 py-0.5 text-[11px] font-semibold text-ink">
                                {row.level}
                              </span>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="px-2 py-2.5">
                            <div className="flex flex-col items-start gap-1">
                              <span
                                className={cn(
                                  'inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap',
                                  st.cls,
                                )}
                              >
                                <span className={cn('size-1.5 rounded-full', st.dot)} />
                                {st.label}
                              </span>
                              <span className="pl-0.5 text-[11px] text-muted">{row.employmentType || '—'}</span>
                            </div>
                          </td>
                          <td className="px-2 py-2.5 whitespace-nowrap tabular-nums">
                            <p className="font-semibold text-ink">{formatIsoDate(row.hireDate)}</p>
                            <p className="text-[11px] text-muted">{row.tenure} yrs</p>
                          </td>
                          <td className="py-2.5 pr-4 pl-2 text-right font-bold whitespace-nowrap text-navy tabular-nums">
                            {formatPeso(row.monthlyBasic)}
                          </td>
                        </>
                      )}

                      {section === 'contact' && (
                        <>
                          <td className="px-2 py-2.5">
                            {row.email ? (
                              <a
                                href={`mailto:${row.email}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex max-w-full items-center gap-1.5 text-ink hover:text-primary hover:underline"
                              >
                                <Mail className="size-3.5 shrink-0 text-primary/80" />
                                <span className="truncate">{row.email}</span>
                              </a>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="px-2 py-2.5 whitespace-nowrap tabular-nums">
                            {row.phone ? (
                              <a
                                href={`tel:${row.phone}`}
                                onClick={(e) => e.stopPropagation()}
                                className="inline-flex items-center gap-1.5 text-ink hover:text-primary hover:underline"
                              >
                                <Phone className="size-3.5 shrink-0 text-primary/80" />
                                <span>{row.phone}</span>
                              </a>
                            ) : (
                              <span className="text-muted">—</span>
                            )}
                          </td>
                          <td className="py-2.5 pr-4 pl-2">
                            <p className="truncate text-ink" title={row.address}>
                              {row.address || '—'}
                            </p>
                          </td>
                        </>
                      )}

                      {section === 'gov' && (
                        <>
                          <td className="px-2 py-2.5 whitespace-nowrap">
                            <GovIdCell value={row.tin} />
                          </td>
                          <td className="px-2 py-2.5 whitespace-nowrap">
                            <GovIdCell value={row.sss} />
                          </td>
                          <td className="px-2 py-2.5 whitespace-nowrap">
                            <GovIdCell value={row.philhealth} />
                          </td>
                          <td className="px-2 py-2.5 whitespace-nowrap">
                            <GovIdCell value={row.pagibig} />
                          </td>
                          <td className="py-2.5 pr-4 pl-2 text-right">
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[10.5px] font-bold whitespace-nowrap tabular-nums',
                                row.govComplete === 4 ? 'bg-success-50 text-success' : 'bg-warning-50 text-warning',
                              )}
                            >
                              {row.govComplete === 4 ? 'Complete' : `${4 - row.govComplete} missing`}
                            </span>
                          </td>
                        </>
                      )}
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Zero-Scroll Compact Rows */}
          <ul className="divide-y divide-line lg:hidden">
            {visible.map((row) => {
              const st = statusBadge(row.status)
              return (
                <li key={row.id ?? row.employeeNo}>
                  <button
                    type="button"
                    onClick={() => setSelected(row)}
                    className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition hover:bg-primary-50/35"
                  >
                    <div className="flex min-w-0 items-center gap-2.5">
                      <ProfileAvatar row={row} className="size-9 shrink-0 text-xs ring-2" />
                      <div className="min-w-0">
                        <p className="truncate text-[13px] font-bold text-navy">{row.name}</p>
                        <p className="truncate text-[11px] text-muted">
                          {row.position} · {row.department}
                        </p>
                        <p className="mt-0.5 font-mono text-[10.5px] text-muted">
                          {row.employeeNo} · {row.tenure} yrs · {formatPeso(row.monthlyBasic)}
                        </p>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1">
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold', st.cls)}>
                        <span className={cn('size-1.5 rounded-full', st.dot)} />
                        {st.label}
                      </span>
                      <span
                        className={cn(
                          'text-[10px] font-bold tabular-nums',
                          row.govComplete === 4 ? 'text-success' : 'text-warning',
                        )}
                      >
                        {row.govComplete}/4 IDs
                      </span>
                    </div>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      <Pagination page={safePage} pageSize={PAGE_SIZE} totalItems={filtered.length} onPageChange={setPage} className="print:hidden" />

      {/* Full 21-Field Employee Profile Dossier Modal */}
      <RD.Root open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-2xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            {selected && <EmployeeDossierModal row={selected} />}
          </RD.Content>
        </RD.Portal>
      </RD.Root>
    </div>
  )
}

function SortBtn({
  label,
  active,
  desc,
  align = 'left',
  onClick,
}: {
  label: string
  active: boolean
  desc: boolean
  align?: 'left' | 'right'
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'inline-flex items-center gap-1 uppercase transition hover:text-primary',
        align === 'right' && 'ml-auto justify-end',
        active && 'text-primary',
      )}
    >
      <span>{label}</span>
      {active && <span>{desc ? '↓' : '↑'}</span>}
    </button>
  )
}

function GovIdCell({ value }: { value: string }) {
  if (!value) {
    return (
      <span className="inline-flex rounded-md bg-warning-50 px-1.5 py-0.5 text-[10.5px] font-semibold text-warning">
        Missing
      </span>
    )
  }
  return <span className="font-mono text-[11.5px] text-ink tabular-nums">{value}</span>
}

function EmployeeProfileCard({ row, onOpen }: { row: ProfileRow; onOpen: () => void }) {
  const st = statusBadge(row.status)
  const govBadges: [string, boolean][] = [
    ['TIN', Boolean(row.tin)],
    ['SSS', Boolean(row.sss)],
    ['PHIC', Boolean(row.philhealth)],
    ['HDMF', Boolean(row.pagibig)],
  ]

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group flex flex-col justify-between rounded-2xl border border-line bg-surface p-4 text-left shadow-card transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/30 focus-visible:outline-none"
    >
      <div>
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <ProfileAvatar row={row} className="size-10 shrink-0 text-xs ring-2" />
            <div className="min-w-0">
              <p className="truncate text-[13.5px] font-bold text-navy transition group-hover:text-primary">{row.name}</p>
              <p className="truncate font-mono text-[11px] text-muted">{row.employeeNo || '—'}</p>
            </div>
          </div>
          <span className={cn('inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold', st.cls)}>
            <span className={cn('size-1.5 rounded-full', st.dot)} />
            {st.label}
          </span>
        </div>

        <div className="mt-3 rounded-xl bg-bg/60 px-3 py-2">
          <p className="truncate text-xs font-bold text-ink">{row.position || 'No position'}</p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {row.department || 'No department'}
            {row.level ? ` · ${row.level}` : ''}
            {row.employmentType ? ` · ${row.employmentType}` : ''}
          </p>
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div>
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Tenure</p>
            <p className="font-bold text-navy tabular-nums">
              {row.tenure} yrs <span className="font-normal text-muted">({formatIsoDate(row.hireDate)})</span>
            </p>
          </div>
          <div className="text-right">
            <p className="text-[10px] font-bold tracking-wider text-muted uppercase">Monthly basic</p>
            <p className="font-bold text-navy tabular-nums">{formatPeso(row.monthlyBasic)}</p>
          </div>
        </div>

        <div className="mt-2.5 space-y-1 text-[11.5px] text-muted">
          {row.email && (
            <p className="flex items-center gap-1.5 truncate">
              <Mail className="size-3 shrink-0 text-primary/80" />
              <span className="truncate">{row.email}</span>
            </p>
          )}
          {row.phone && (
            <p className="flex items-center gap-1.5 truncate tabular-nums">
              <Phone className="size-3 shrink-0 text-primary/80" />
              <span>{row.phone}</span>
            </p>
          )}
        </div>
      </div>

      <div className="mt-3.5 flex items-center justify-between gap-2 border-t border-line pt-2.5">
        <div className="flex items-center gap-1">
          {govBadges.map(([label, ok]) => (
            <span
              key={label}
              className={cn(
                'rounded-md px-1.5 py-0.5 text-[9.5px] font-bold',
                ok ? 'bg-success-50 text-success' : 'bg-warning-50 text-warning',
              )}
            >
              {label}
            </span>
          ))}
        </div>
        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-primary">
          Details <ChevronRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
        </span>
      </div>
    </button>
  )
}

function EmployeeDossierModal({ row }: { row: ProfileRow }) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null)
  const st = statusBadge(row.status)

  const copyText = (key: string, value: string) => {
    if (!value) return
    navigator.clipboard?.writeText(value)
    setCopiedKey(key)
    setTimeout(() => setCopiedKey((cur) => (cur === key ? null : cur)), 1500)
  }

  return (
    <>
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3.5">
          <ProfileAvatar row={row} className="size-12 shrink-0 text-sm ring-2" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <RD.Title className="truncate text-base font-extrabold text-navy">{row.name}</RD.Title>
              <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold', st.cls)}>
                <span className={cn('size-1.5 rounded-full', st.dot)} />
                {st.label}
              </span>
            </div>
            <RD.Description className="mt-0.5 truncate text-xs text-muted">
              <span className="font-mono font-semibold text-ink">{row.employeeNo}</span> · {row.position} · {row.department}
            </RD.Description>
          </div>
        </div>
        <RD.Close aria-label="Close" className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy">
          <X className="size-5" />
        </RD.Close>
      </div>

      {/* Body: All 21 Fields Neatly Grouped */}
      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
        <div className="grid gap-3.5 sm:grid-cols-2">
          {/* Personal */}
          <div className="rounded-2xl border border-line bg-bg/35 p-3.5">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <User className="size-3.5 text-primary" /> Personal details
            </p>
            <dl className="mt-2.5 space-y-2 text-xs">
              <DetailRow label="Gender" value={titleCase(row.gender)} />
              <DetailRow label="Civil status" value={titleCase(row.civilStatus)} />
              <DetailRow label="Birthday" value={formatIsoDate(row.birthday)} />
              <DetailRow label="Age" value={row.age !== null ? `${row.age} years old` : '—'} />
            </dl>
          </div>

          {/* Employment & Compensation */}
          <div className="rounded-2xl border border-line bg-bg/35 p-3.5">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <Briefcase className="size-3.5 text-primary" /> Employment &amp; pay
            </p>
            <dl className="mt-2.5 space-y-2 text-xs">
              <DetailRow label="Department" value={row.department || '—'} />
              <DetailRow label="Position" value={row.position || '—'} />
              <DetailRow label="Level / Type" value={[row.level, row.employmentType].filter(Boolean).join(' · ') || '—'} />
              <DetailRow
                label="Hired / Tenure"
                value={`${formatIsoDate(row.hireDate)} (${row.tenure} yrs)`}
              />
              <DetailRow label="Monthly basic" value={formatPeso(row.monthlyBasic)} strong />
            </dl>
          </div>
        </div>

        {/* Contact */}
        <div className="rounded-2xl border border-line bg-bg/35 p-3.5">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Mail className="size-3.5 text-primary" /> Contact &amp; address
          </p>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs">
              <Mail className="size-3.5 shrink-0 text-primary" />
              {row.email ? (
                <a href={`mailto:${row.email}`} className="truncate text-ink hover:text-primary hover:underline">
                  {row.email}
                </a>
              ) : (
                <span className="text-muted">No email on file</span>
              )}
            </div>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs tabular-nums">
              <Phone className="size-3.5 shrink-0 text-primary" />
              {row.phone ? (
                <a href={`tel:${row.phone}`} className="truncate text-ink hover:text-primary hover:underline">
                  {row.phone}
                </a>
              ) : (
                <span className="text-muted">No phone on file</span>
              )}
            </div>
          </div>
          <div className="mt-2 flex items-start gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs">
            <MapPin className="mt-0.5 size-3.5 shrink-0 text-primary" />
            <span className={row.address ? 'text-ink' : 'text-muted'}>{row.address || 'No present address on file'}</span>
          </div>
        </div>

        {/* Government IDs */}
        <div className="rounded-2xl border border-line bg-bg/35 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
              <IdCard className="size-3.5 text-primary" /> Government IDs
            </p>
            <span
              className={cn(
                'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums',
                row.govComplete === 4 ? 'bg-success-50 text-success' : 'bg-warning-50 text-warning',
              )}
            >
              <ShieldCheck className="size-3" /> {row.govComplete}/4 on file
            </span>
          </div>
          <div className="mt-2.5 grid gap-2 sm:grid-cols-2">
            {(
              [
                ['tin', 'TIN', row.tin],
                ['sss', 'SSS', row.sss],
                ['philhealth', 'PhilHealth', row.philhealth],
                ['pagibig', 'Pag-IBIG', row.pagibig],
              ] as const
            ).map(([key, label, value]) => (
              <div
                key={key}
                className="flex items-center justify-between gap-2 rounded-xl border border-line bg-surface px-3 py-2"
              >
                <div className="min-w-0">
                  <p className="text-[10px] font-bold tracking-wider text-muted uppercase">{label}</p>
                  {value ? (
                    <p className="truncate font-mono text-xs font-semibold text-navy tabular-nums">{value}</p>
                  ) : (
                    <p className="text-xs font-semibold text-warning">Missing</p>
                  )}
                </div>
                {value && (
                  <button
                    type="button"
                    onClick={() => copyText(key, value)}
                    title={`Copy ${label}`}
                    className="rounded-lg p-1.5 text-muted transition hover:bg-bg hover:text-primary"
                  >
                    {copiedKey === key ? <Check className="size-3.5 text-success" /> : <Copy className="size-3.5" />}
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Footer */}
      {row.id && (
        <div className="flex items-center justify-end border-t border-line bg-bg/40 px-5 py-3 sm:px-6">
          <Link
            to={`/app/employees/${row.id}`}
            className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-primary-600"
          >
            <span>Open employee profile</span>
            <ExternalLink className="size-3.5" />
          </Link>
        </div>
      )}
    </>
  )
}

function DetailRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <dt className="shrink-0 text-muted">{label}</dt>
      <dd className={cn('truncate text-right tabular-nums', strong ? 'font-extrabold text-primary' : 'font-semibold text-navy')}>
        {value}
      </dd>
    </div>
  )
}
