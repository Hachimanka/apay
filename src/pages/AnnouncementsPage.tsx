import { useMemo, useRef, useState } from 'react'
import { addDays, format, formatDistanceToNowStrict, parseISO } from 'date-fns'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import * as DM from '@radix-ui/react-dropdown-menu'
import * as RD from '@radix-ui/react-dialog'
import {
  Bell,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  ChevronDown,
  Clock,
  Eye,
  FileEdit,
  Globe,
  Image as ImageIcon,
  ImagePlus,
  Layers,
  LayoutGrid,
  List,
  Megaphone,
  MessageCircle,
  MoreHorizontal,
  Pencil,
  Plus,
  Search,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
  Users,
  X,
  type LucideIcon,
} from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Input, Select, Textarea } from '@/components/ui/Field'
import { EmptyState, PageHeader, Skeleton } from '@/components/ui/Misc'
import {
  useAddAnnouncementComment,
  useAnnouncementComments,
  useAnnouncements,
  useDeleteAnnouncement,
  useDeleteAnnouncementComment,
  useEmployees,
  useSaveAnnouncement,
  useVessels,
} from '@/services/queries'
import type { Announcement, AnnouncementCategory } from '@/services/types'
import { useAuth } from '@/store/auth'
import { useCompany } from '@/store/company'
import { companyMeta } from '@/lib/companies'
import { DepartmentOptions } from '@/features/employees/DepartmentOptions'
import { departmentsForCompany } from '@/features/employees/employeeForm'
import { can } from '@/lib/permissions'
import { formatDate } from '@/lib/format'
import { announcementImageDataUrl } from '@/lib/image'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'

const CATEGORIES: AnnouncementCategory[] = ['HR', 'General', 'Policy', 'Event']

const CATEGORY_META: Record<
  AnnouncementCategory,
  { icon: LucideIcon; bar: string; pill: string; dot: string }
> = {
  HR: {
    icon: Users,
    bar: 'bg-primary',
    pill: 'bg-primary-50 text-primary',
    dot: 'bg-primary',
  },
  General: {
    icon: Megaphone,
    bar: 'bg-success',
    pill: 'bg-success-50 text-success',
    dot: 'bg-success',
  },
  Policy: {
    icon: ShieldAlert,
    bar: 'bg-violet-500',
    pill: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
    dot: 'bg-violet-500',
  },
  Event: {
    icon: CalendarDays,
    bar: 'bg-warning',
    pill: 'bg-warning-50 text-warning',
    dot: 'bg-warning',
  },
}

type StatusFilter = 'all' | 'published' | 'expired' | 'draft'

function isExpired(a: Pick<Announcement, 'status' | 'displayUntil'>, today: string) {
  return a.status === 'published' && Boolean(a.displayUntil && a.displayUntil < today)
}

function audienceLabel(audience: string) {
  return !audience || audience === 'all' ? 'All employees' : audience
}

export function AnnouncementsPage() {
  const { data, isLoading } = useAnnouncements()
  const { data: employees } = useEmployees()
  const { data: liveVessels } = useVessels()
  const company = useCompany((s) => s.company)
  const save = useSaveAnnouncement()
  const remove = useDeleteAnnouncement()
  const role = useAuth((s) => s.session?.user.role)
  const canManage = can(role, 'announcements.manage') || can(role, 'payroll.process')

  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<AnnouncementCategory | 'ALL'>('ALL')
  const [search, setSearch] = useState('')
  const [viewMode, setViewMode] = useState<'cards' | 'list'>('cards')
  const [viewing, setViewing] = useState<Announcement | null>(null)
  const [editing, setEditing] = useState<Announcement | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Announcement | null>(null)

  const announcements = data ?? []
  const today = useMemo(() => manilaToday(), [])

  const departmentOptions = useMemo(() => {
    const counts = new Map<string, number>()
    const liveVesselNames = liveVessels !== undefined ? liveVessels.filter((v) => v.status !== 'sold').map((v) => v.name) : undefined
    for (const d of departmentsForCompany(company, liveVesselNames)) counts.set(d, 0)
    for (const e of employees ?? []) {
      if (e.status === 'resigned' || !e.department) continue
      counts.set(e.department, (counts.get(e.department) ?? 0) + 1)
    }
    for (const a of announcements) {
      if (a.audience && a.audience !== 'all' && !counts.has(a.audience)) counts.set(a.audience, 0)
    }
    return [...counts.entries()].sort((a, b) => a[0].localeCompare(b[0]))
  }, [company, liveVessels, employees, announcements])

  const activeHeadcount = useMemo(
    () => (employees ?? []).filter((e) => e.status !== 'resigned').length,
    [employees],
  )

  const summary = useMemo(() => {
    const total = announcements.length
    const expired = announcements.filter((a) => isExpired(a, today)).length
    const published = announcements.filter((a) => a.status === 'published' && !isExpired(a, today)).length
    const drafts = announcements.filter((a) => a.status === 'draft').length
    const companyWide = announcements.filter((a) => !a.audience || a.audience === 'all').length
    const targeted = total - companyWide
    return { total, published, expired, drafts, companyWide, targeted }
  }, [announcements, today])

  const categoryCounts = useMemo(() => {
    const map: Record<AnnouncementCategory, number> = { HR: 0, General: 0, Policy: 0, Event: 0 }
    for (const a of announcements) map[a.category] = (map[a.category] ?? 0) + 1
    return map
  }, [announcements])

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return announcements.filter((a) => {
      const exp = isExpired(a, today)
      if (statusFilter === 'published' && (a.status !== 'published' || exp)) return false
      if (statusFilter === 'expired' && !exp) return false
      if (statusFilter === 'draft' && a.status !== 'draft') return false
      if (categoryFilter !== 'ALL' && a.category !== categoryFilter) return false
      if (!q) return true
      return `${a.title} ${a.body} ${a.author} ${a.category} ${audienceLabel(a.audience)}`.toLowerCase().includes(q)
    })
  }, [announcements, statusFilter, categoryFilter, search, today])

  const hasFilters = statusFilter !== 'all' || categoryFilter !== 'ALL' || Boolean(search.trim())

  const togglePublish = async (a: Announcement) => {
    const nextStatus: Announcement['status'] = a.status === 'published' ? 'draft' : 'published'
    await save.mutateAsync({
      id: a.id,
      category: a.category,
      title: a.title,
      body: a.body,
      audience: a.audience || 'all',
      displayUntil: a.displayUntil ?? null,
      imageUrl: a.imageUrl ?? null,
      imageMode: a.imageMode ?? 'background',
      allCompanies: a.company == null,
      status: nextStatus,
    })
    if (viewing?.id === a.id) setViewing({ ...a, status: nextStatus })
  }

  const confirmDelete = async () => {
    if (!deleting) return
    await remove.mutateAsync(deleting.id)
    if (viewing?.id === deleting.id) setViewing(null)
    setDeleting(null)
  }

  return (
    <div className="space-y-4">
      <PageHeader
        eyebrow="Administration"
        title="Announcements"
        description="Published announcements appear on every employee’s AZONE dashboard and trigger in-app notifications."
        actions={
          canManage && (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" /> New announcement
            </Button>
          )
        }
      />

      {/* 4-Stat Hairline Summary Strip */}
      <div className="card grid grid-cols-2 divide-y divide-line overflow-hidden lg:grid-cols-4 lg:divide-x lg:divide-y-0">
        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Megaphone className="size-3.5 text-primary" /> Total posts
          </p>
          <p className="mt-1 text-lg font-extrabold tracking-tight text-navy tabular-nums">{summary.total}</p>
        </div>

        <div className="bg-success-50/35 px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-success uppercase">
            <CheckCircle2 className="size-3.5" /> Live on AZONE
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-success tabular-nums">
            <span>{summary.published}</span>
            <span className="text-[11px] font-semibold text-muted">
              active{summary.expired > 0 ? ` · ${summary.expired} expired` : ''}
            </span>
          </p>
        </div>

        <div className={cn('px-4 py-3', summary.drafts > 0 && 'bg-warning-50/40')}>
          <p
            className={cn(
              'flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider uppercase',
              summary.drafts > 0 ? 'text-warning' : 'text-muted',
            )}
          >
            <FileEdit className="size-3.5" /> Saved drafts
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span
              className={cn(
                'text-lg font-extrabold tracking-tight tabular-nums',
                summary.drafts > 0 ? 'text-warning' : 'text-navy',
              )}
            >
              {summary.drafts}
            </span>
            {summary.drafts > 0 && (
              <button
                type="button"
                onClick={() => setStatusFilter((s) => (s === 'draft' ? 'all' : 'draft'))}
                className="text-[11px] font-semibold text-primary hover:underline"
              >
                {statusFilter === 'draft' ? 'Show all' : 'Review drafts →'}
              </button>
            )}
          </div>
        </div>

        <div className="px-4 py-3">
          <p className="flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
            <Globe className="size-3.5 text-primary" /> Audience reach
          </p>
          <p className="mt-1 flex items-baseline gap-2 text-lg font-extrabold tracking-tight text-navy tabular-nums">
            <span>{summary.companyWide}</span>
            <span className="truncate text-[11px] font-semibold text-muted">
              all-staff{summary.targeted > 0 ? ` · ${summary.targeted} targeted` : ''}
            </span>
          </p>
        </div>
      </div>

      {/* Single-Row Unified Filter & Search Toolbar */}
      <div className="card flex flex-col gap-2.5 px-3.5 py-2.5 lg:flex-row lg:items-center lg:justify-between">
        {/* Left: Status Filter Pills */}
        <div className="flex flex-wrap items-center gap-1 rounded-xl border border-line bg-bg/60 p-0.5">
          {(
            [
              ['all', 'All', summary.total],
              ['published', 'Live', summary.published],
              ['expired', 'Expired', summary.expired],
              ['draft', 'Drafts', summary.drafts],
            ] as const
          ).map(([key, label, count]) => (
            <button
              key={key}
              type="button"
              onClick={() => setStatusFilter(key)}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition',
                statusFilter === key ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
              )}
            >
              <span>{label}</span>
              <span
                className={cn(
                  'rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums',
                  statusFilter === key ? 'bg-primary-50 text-primary' : 'bg-surface text-muted',
                )}
              >
                {count}
              </span>
            </button>
          ))}
        </div>

        {/* Right: Category Dropdown + View Mode + Search */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Category Dropdown */}
          <DM.Root>
            <DM.Trigger asChild>
              <button
                type="button"
                className={cn(
                  'inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                  categoryFilter === 'ALL'
                    ? 'border-line bg-surface text-ink hover:border-primary/45 hover:text-navy'
                    : 'border-primary/40 bg-primary-50/75 text-primary',
                )}
              >
                {categoryFilter !== 'ALL' && (
                  <span className={cn('size-2 rounded-full', CATEGORY_META[categoryFilter].dot)} />
                )}
                <span>{categoryFilter === 'ALL' ? 'All categories' : categoryFilter}</span>
                <ChevronDown className="size-3.5 text-muted" />
              </button>
            </DM.Trigger>
            <DM.Portal>
              <DM.Content
                align="end"
                sideOffset={6}
                className="z-50 w-52 rounded-xl border border-line bg-surface p-1 shadow-float"
              >
                <DM.Item
                  onSelect={() => setCategoryFilter('ALL')}
                  className={cn(
                    'flex cursor-pointer items-center justify-between rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                    categoryFilter === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                  )}
                >
                  <span>All categories</span>
                  {categoryFilter === 'ALL' && <Check className="size-3.5 text-primary" />}
                </DM.Item>
                <DM.Separator className="my-1 h-px bg-line" />
                {CATEGORIES.map((c) => (
                  <DM.Item
                    key={c}
                    onSelect={() => setCategoryFilter(c)}
                    className={cn(
                      'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                      categoryFilter === c ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                    )}
                  >
                    <span className="flex items-center gap-2">
                      <span className={cn('size-2 rounded-full', CATEGORY_META[c].dot)} />
                      <span>{c}</span>
                    </span>
                    <span className="flex items-center gap-1.5">
                      <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                        {categoryCounts[c]}
                      </span>
                      {categoryFilter === c && <Check className="size-3.5 text-primary" />}
                    </span>
                  </DM.Item>
                ))}
              </DM.Content>
            </DM.Portal>
          </DM.Root>

          {/* Cards | List Switcher */}
          <div className="inline-flex h-9 items-center rounded-xl border border-line bg-bg/60 p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              aria-pressed={viewMode === 'cards'}
              aria-label="Cards view"
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                viewMode === 'cards' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
              )}
            >
              <LayoutGrid className="size-3.5" /> Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-pressed={viewMode === 'list'}
              aria-label="List view"
              className={cn(
                'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                viewMode === 'list' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
              )}
            >
              <List className="size-3.5" /> List
            </button>
          </div>

          {/* Search Input */}
          <div className="relative w-full sm:w-56">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted" />
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search announcements…"
              className="h-9 w-full rounded-xl border border-line bg-surface pr-7 pl-8.5 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15"
            />
            {search && (
              <button
                type="button"
                onClick={() => setSearch('')}
                aria-label="Clear search"
                className="absolute top-1/2 right-2 -translate-y-1/2 text-muted hover:text-navy"
              >
                <X className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Main Content */}
      {isLoading ? (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {Array.from({ length: 6 }, (_, i) => (
            <div key={i} className="card space-y-3 p-5">
              <div className="flex items-center justify-between">
                <Skeleton className="h-5 w-20 rounded-full" />
                <Skeleton className="h-5 w-16 rounded-full" />
              </div>
              <Skeleton className="h-5 w-44" />
              <Skeleton className="h-12 w-full" />
              <Skeleton className="h-6 w-32" />
            </div>
          ))}
        </div>
      ) : !announcements.length ? (
        <div className="card p-8 text-center">
          <EmptyState
            icon={Megaphone}
            title="No announcements yet"
            description="Create your first company announcement to share updates directly on AZONE."
          />
          {canManage && (
            <Button size="sm" className="mt-3" onClick={() => setEditing('new')}>
              <Plus className="size-4" /> New announcement
            </Button>
          )}
        </div>
      ) : !filtered.length ? (
        <div className="card p-6 text-center">
          <EmptyState
            icon={Search}
            title="No matching announcements"
            description="Try a different search keyword or reset the status and category filters."
          />
          {hasFilters && (
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => {
                setStatusFilter('all')
                setCategoryFilter('ALL')
                setSearch('')
              }}
            >
              Reset filters
            </Button>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        /* Executive Announcement Cards Grid */
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {filtered.map((a) => {
            const cat = CATEGORY_META[a.category] ?? CATEGORY_META.General
            const CatIcon = cat.icon
            const isPublished = a.status === 'published'
            const expired = isExpired(a, today)
            const isAll = !a.audience || a.audience === 'all'
            return (
              <article
                key={a.id}
                className={cn(
                  'group flex flex-col overflow-hidden rounded-2xl border border-line bg-surface shadow-card transition hover:-translate-y-0.5 hover:border-primary/45 hover:shadow-md',
                  expired && 'opacity-85',
                )}
              >
                {/* Category Top Accent Stripe */}
                <div className={cn('h-1 w-full', expired ? 'bg-muted/40' : cat.bar)} />

                {/* Optional Visual Preview Strip */}
                {a.imageUrl && (
                  <button
                    type="button"
                    onClick={() => setViewing(a)}
                    className="relative block h-36 w-full overflow-hidden border-b border-line bg-bg focus:outline-none"
                  >
                    <img
                      src={a.imageUrl}
                      alt={a.title}
                      className={cn(
                        'h-full w-full transition duration-300 group-hover:scale-[1.03]',
                        a.imageMode === 'poster' ? 'object-contain bg-[#06223d]/90' : 'object-cover',
                      )}
                    />
                    <span className="absolute right-2.5 bottom-2 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                      {a.imageMode === 'poster' ? (
                        <>
                          <ImageIcon className="size-2.5" /> Image post
                        </>
                      ) : (
                        <>
                          <Layers className="size-2.5" /> Background
                        </>
                      )}
                    </span>
                  </button>
                )}

                {/* Clickable Main Body */}
                <div className="flex flex-1 flex-col p-4.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold', cat.pill)}>
                        <CatIcon className="size-3" />
                        {a.category}
                      </span>
                      <span
                        className={cn(
                          'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                          expired
                            ? 'bg-warning-50 text-warning'
                            : isPublished
                              ? 'bg-success-50 text-success'
                              : 'bg-bg text-muted',
                        )}
                      >
                        <span
                          className={cn(
                            'size-1.5 rounded-full',
                            expired ? 'bg-warning' : isPublished ? 'bg-success' : 'bg-muted/60',
                          )}
                        />
                        {expired ? 'Expired' : isPublished ? 'Published' : 'Draft'}
                      </span>
                      {a.displayUntil && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-bg px-2 py-0.5 text-[10px] font-semibold text-muted tabular-nums">
                          <Clock className="size-2.5" />
                          {expired ? `Ended ${formatDate(a.displayUntil, 'MMM d')}` : `Until ${formatDate(a.displayUntil, 'MMM d')}`}
                        </span>
                      )}
                    </div>

                    {canManage && (
                      <AnnouncementMenu
                        item={a}
                        busy={save.isPending || remove.isPending}
                        onPreview={() => setViewing(a)}
                        onEdit={() => setEditing(a)}
                        onTogglePublish={() => togglePublish(a)}
                        onDelete={() => setDeleting(a)}
                      />
                    )}
                  </div>

                    <button type="button" onClick={() => setViewing(a)} className="mt-3 flex-1 text-left focus-visible:outline-none">
                      <h3 className="line-clamp-2 text-[15px] leading-snug font-extrabold text-navy transition group-hover:text-primary">
                        {a.title}
                      </h3>
                      {a.body ? (
                        <p className="mt-2 line-clamp-3 text-[13px] leading-relaxed whitespace-pre-line text-muted">
                          {a.body}
                        </p>
                      ) : (
                        <p className="mt-1.5 text-xs italic text-muted">Image-only announcement</p>
                      )}
                    </button>

                  {/* Metadata & Quick Actions Footer */}
                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-line pt-3">
                    <div className="flex min-w-0 items-center gap-2">
                      <Avatar name={a.author} className="size-6.5 shrink-0 text-[9.5px] ring-2" />
                      <div className="min-w-0">
                        <p className="truncate text-[11.5px] font-semibold text-ink">{a.author}</p>
                        <p className="truncate text-[10.5px] text-muted">
                          {formatDate(a.publishedAt)} ·{' '}
                          <span className="inline-flex items-center gap-0.5">
                            {isAll ? 'All staff' : a.audience}
                          </span>
                        </p>
                      </div>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => setViewing(a)}
                        title="View comments"
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-bg/50 px-2 py-1 text-[11px] font-semibold text-muted transition hover:border-primary/45 hover:bg-primary-50/50 hover:text-primary tabular-nums"
                      >
                        <MessageCircle className="size-3" /> {a.commentCount ?? 0}
                      </button>
                      {canManage ? (
                        isPublished ? (
                          <button
                            type="button"
                            onClick={() => setEditing(a)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-line bg-bg/50 px-2.5 py-1 text-[11px] font-semibold text-navy transition hover:border-primary/45 hover:bg-primary-50/50 hover:text-primary"
                          >
                            <Pencil className="size-3" /> Edit
                          </button>
                        ) : (
                          <button
                            type="button"
                            disabled={save.isPending}
                            onClick={() => togglePublish(a)}
                            className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-primary px-2.5 py-1 text-[11px] font-semibold text-white shadow-2xs transition hover:bg-primary-600 disabled:opacity-50"
                          >
                            <Send className="size-3" /> Publish
                          </button>
                        )
                      ) : (
                        <button
                          type="button"
                          onClick={() => setViewing(a)}
                          className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                        >
                          Read <Eye className="size-3" />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      ) : (
        /* Zero-Clip Compact List View */
        <div className="card overflow-hidden">
          <div className="hidden lg:block">
            <table className="w-full table-fixed border-collapse text-left text-[12.5px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <th className="w-[38%] py-3 pr-2 pl-4">Announcement</th>
                  <th className="w-[11%] px-2 py-3">Category</th>
                  <th className="w-[15%] px-2 py-3">Audience</th>
                  <th className="w-[16%] px-2 py-3">Author &amp; date</th>
                  <th className="w-[10%] px-2 py-3">Status</th>
                  <th className="w-[10%] py-3 pr-4 pl-2 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {filtered.map((a) => {
                  const cat = CATEGORY_META[a.category] ?? CATEGORY_META.General
                  const isPublished = a.status === 'published'
                  const expired = isExpired(a, today)
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setViewing(a)}
                      className="group cursor-pointer transition hover:bg-primary-50/35"
                    >
                      <td className="py-3 pr-2 pl-4">
                        <p className="truncate font-bold text-navy transition group-hover:text-primary">{a.title}</p>
                        <p className="truncate text-[11.5px] text-muted">{a.body}</p>
                      </td>
                      <td className="px-2 py-3">
                        <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold', cat.pill)}>
                          <span className={cn('size-1.5 rounded-full', cat.dot)} />
                          {a.category}
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <span className="inline-flex max-w-full items-center gap-1 truncate text-xs text-ink">
                          {!a.audience || a.audience === 'all' ? (
                            <Globe className="size-3 shrink-0 text-primary" />
                          ) : (
                            <Building2 className="size-3 shrink-0 text-muted" />
                          )}
                          <span className="truncate">{audienceLabel(a.audience)}</span>
                        </span>
                      </td>
                      <td className="px-2 py-3">
                        <p className="truncate text-xs font-semibold text-ink">{a.author}</p>
                        <p className="text-[11px] text-muted tabular-nums">
                          {formatDate(a.publishedAt)}
                          {a.displayUntil ? ` · Until ${formatDate(a.displayUntil, 'MMM d')}` : ''}
                        </p>
                      </td>
                      <td className="px-2 py-3">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                            expired
                              ? 'bg-warning-50 text-warning'
                              : isPublished
                                ? 'bg-success-50 text-success'
                                : 'bg-bg text-muted',
                          )}
                        >
                          <span
                            className={cn(
                              'size-1.5 rounded-full',
                              expired ? 'bg-warning' : isPublished ? 'bg-success' : 'bg-muted/60',
                            )}
                          />
                          {expired ? 'Expired' : isPublished ? 'Published' : 'Draft'}
                        </span>
                      </td>
                      <td className="py-3 pr-4 pl-2 text-right" onClick={(e) => e.stopPropagation()}>
                        {canManage ? (
                          <div className="inline-flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => setEditing(a)}
                              title="Edit announcement"
                              className="rounded-lg p-1.5 text-muted transition hover:bg-bg hover:text-primary"
                            >
                              <Pencil className="size-3.5" />
                            </button>
                            <AnnouncementMenu
                              item={a}
                              busy={save.isPending || remove.isPending}
                              onPreview={() => setViewing(a)}
                              onEdit={() => setEditing(a)}
                              onTogglePublish={() => togglePublish(a)}
                              onDelete={() => setDeleting(a)}
                            />
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setViewing(a)}
                            className="text-xs font-semibold text-primary hover:underline"
                          >
                            Read
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile / Tablet Compact Rows */}
          <ul className="divide-y divide-line lg:hidden">
            {filtered.map((a) => {
              const cat = CATEGORY_META[a.category] ?? CATEGORY_META.General
              const isPublished = a.status === 'published'
              return (
                <li key={a.id} className="p-3.5">
                  <button type="button" onClick={() => setViewing(a)} className="w-full space-y-1.5 text-left">
                    <div className="flex items-center justify-between gap-2">
                      <span className={cn('rounded-full px-2 py-0.5 text-[10px] font-bold', cat.pill)}>{a.category}</span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10px] font-bold',
                          isPublished ? 'bg-success-50 text-success' : 'bg-bg text-muted',
                        )}
                      >
                        {isPublished ? 'Published' : 'Draft'}
                      </span>
                    </div>
                    <p className="text-[13.5px] font-bold text-navy">{a.title}</p>
                    <p className="line-clamp-2 text-xs text-muted">{a.body}</p>
                    <p className="text-[11px] text-muted">
                      {formatDate(a.publishedAt)} · {a.author} · {audienceLabel(a.audience)}
                    </p>
                  </button>
                </li>
              )
            })}
          </ul>
        </div>
      )}

      {/* Full Read / Preview Modal */}
      <RD.Root open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            {viewing && (
              <>
                <div className={cn('h-1.5 w-full shrink-0', (CATEGORY_META[viewing.category] ?? CATEGORY_META.General).bar)} />
                <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                          (CATEGORY_META[viewing.category] ?? CATEGORY_META.General).pill,
                        )}
                      >
                        {viewing.category}
                      </span>
                      <span
                        className={cn(
                          'rounded-full px-2 py-0.5 text-[10.5px] font-bold',
                          isExpired(viewing, today)
                            ? 'bg-warning-50 text-warning'
                            : viewing.status === 'published'
                              ? 'bg-success-50 text-success'
                              : 'bg-bg text-muted',
                        )}
                      >
                        {isExpired(viewing, today) ? 'Expired' : viewing.status === 'published' ? 'Published' : 'Draft'}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                        <Globe className="size-3" /> {audienceLabel(viewing.audience)}
                      </span>
                      {viewing.displayUntil && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-semibold text-muted tabular-nums">
                          <Clock className="size-3" /> Display until {formatDate(viewing.displayUntil, 'MMM d, yyyy')}
                        </span>
                      )}
                    </div>
                    <RD.Title className="mt-2 text-lg font-extrabold text-navy">{viewing.title}</RD.Title>
                    <RD.Description className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <Avatar name={viewing.author} className="size-5 text-[8.5px] ring-1" />
                      <span>
                        {viewing.author} · {formatDate(viewing.publishedAt)}
                      </span>
                    </RD.Description>
                  </div>
                  <RD.Close aria-label="Close" className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy">
                    <X className="size-5" />
                  </RD.Close>
                </div>

                <div className="flex-1 space-y-4 overflow-y-auto px-5 py-5 sm:px-6">
                  {viewing.imageUrl && (
                    <div className="overflow-hidden rounded-2xl border border-line bg-bg">
                      <img
                        src={viewing.imageUrl}
                        alt={viewing.title}
                        className={cn(
                          'w-full',
                          viewing.imageMode === 'poster'
                            ? 'max-h-[55dvh] object-contain bg-[#06223d]/95'
                            : 'max-h-60 object-cover',
                        )}
                      />
                    </div>
                  )}
                  {viewing.body ? (
                    <p className="text-sm leading-relaxed whitespace-pre-line text-ink">{viewing.body}</p>
                  ) : (
                    <p className="text-xs italic text-muted">Displayed as a full-image announcement on AZONE.</p>
                  )}

                  {/* Employee Comments & HR Replies */}
                  <ApayAnnouncementComments announcementId={viewing.id} canManage={canManage} />
                </div>

                {canManage && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-line bg-bg/40 px-5 py-3 sm:px-6">
                    <button
                      type="button"
                      onClick={() => setDeleting(viewing)}
                      className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-danger transition hover:bg-danger-50"
                    >
                      <Trash2 className="size-3.5" /> Delete
                    </button>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={save.isPending}
                        onClick={() => togglePublish(viewing)}
                      >
                        {viewing.status === 'published' ? 'Move to draft' : 'Publish now'}
                      </Button>
                      <Button
                        size="sm"
                        onClick={() => {
                          const target = viewing
                          setViewing(null)
                          setEditing(target)
                        }}
                      >
                        <Pencil className="size-3.5" /> Edit
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </RD.Content>
        </RD.Portal>
      </RD.Root>

      {/* Create / Edit Composer Modal */}
      {editing && (
        <AnnouncementDialog
          item={editing === 'new' ? null : editing}
          departments={departmentOptions}
          totalActive={activeHeadcount}
          onClose={() => setEditing(null)}
        />
      )}

      {/* Delete Confirmation Dialog */}
      <Dialog
        open={!!deleting}
        onOpenChange={(o) => !o && setDeleting(null)}
        title="Delete announcement?"
        description="This permanently removes the announcement from APAY and AZONE."
      >
        {deleting && (
          <div className="space-y-4">
            <div className="rounded-xl border border-line bg-bg/50 p-3.5">
              <p className="text-sm font-bold text-navy">{deleting.title}</p>
              <p className="mt-1 line-clamp-2 text-xs text-muted">{deleting.body}</p>
            </div>
            <div className="flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setDeleting(null)}>
                Cancel
              </Button>
              <Button
                size="sm"
                className="bg-danger text-white shadow-none hover:bg-danger/90"
                disabled={remove.isPending}
                onClick={confirmDelete}
              >
                <Trash2 className="size-3.5" /> {remove.isPending ? 'Deleting…' : 'Delete announcement'}
              </Button>
            </div>
          </div>
        )}
      </Dialog>
    </div>
  )
}

function ApayAnnouncementComments({ announcementId, canManage }: { announcementId: string; canManage: boolean }) {
  const comments = useAnnouncementComments(announcementId, Boolean(announcementId))
  const add = useAddAnnouncementComment(announcementId)
  const remove = useDeleteAnnouncementComment(announcementId)
  const [text, setText] = useState('')
  const list = comments.data ?? []

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    const body = text.trim()
    if (!body || add.isPending) return
    setText('')
    try {
      await add.mutateAsync(body)
    } catch {
      setText(body)
    }
  }

  return (
    <div className="border-t border-line pt-4">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="flex items-center gap-1.5 text-xs font-extrabold text-navy">
          <MessageCircle className="size-3.5 text-primary" />
          Comments ({list.length})
        </p>
        <span className="text-[11px] text-muted">Synced live with AZONE</span>
      </div>

      {comments.isLoading ? (
        <Skeleton className="h-16 w-full rounded-xl" />
      ) : list.length === 0 ? (
        <p className="rounded-xl bg-bg/60 px-3.5 py-3 text-xs text-muted">No employee comments yet.</p>
      ) : (
        <ul className="max-h-56 space-y-2.5 overflow-y-auto pr-1">
          {list.map((c) => (
            <li key={c.id} className="flex items-start gap-2.5 rounded-xl bg-bg/60 px-3 py-2.5">
              <Avatar name={c.authorName} className="mt-0.5 size-7 shrink-0 text-[9.5px] ring-1" />
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-1.5">
                    <span className="truncate text-xs font-bold text-navy">{c.authorName}</span>
                    {c.authorTitle && (
                      <span className="rounded-full bg-surface px-1.5 py-0.25 text-[9.5px] font-semibold text-muted">
                        {c.authorTitle}
                      </span>
                    )}
                    <span className="shrink-0 text-[10px] text-muted">
                      · {formatDistanceToNowStrict(new Date(c.createdAt), { addSuffix: true })}
                    </span>
                  </div>
                  {canManage && (
                    <button
                      type="button"
                      disabled={remove.isPending}
                      onClick={() => remove.mutate(c.id)}
                      title="Delete comment"
                      className="rounded-md p-1 text-muted transition hover:bg-danger-50 hover:text-danger"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  )}
                </div>
                <p className="mt-0.5 text-xs leading-relaxed whitespace-pre-line text-ink">{c.body}</p>
              </div>
            </li>
          ))}
        </ul>
      )}

      {canManage && (
        <form onSubmit={submit} className="mt-3 flex items-center gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={1000}
            placeholder="Reply as HR…"
            className="h-9 min-w-0 flex-1 rounded-xl border border-line bg-surface px-3 text-xs text-ink outline-none transition placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          <Button type="submit" size="sm" className="h-9 px-3 text-xs" disabled={add.isPending || !text.trim()}>
            <Send className="size-3.5" /> Reply
          </Button>
        </form>
      )}
    </div>
  )
}

function AnnouncementMenu({
  item,
  busy,
  onPreview,
  onEdit,
  onTogglePublish,
  onDelete,
}: {
  item: Announcement
  busy: boolean
  onPreview: () => void
  onEdit: () => void
  onTogglePublish: () => void
  onDelete: () => void
}) {
  return (
    <DM.Root>
      <DM.Trigger asChild>
        <button
          type="button"
          aria-label="Announcement actions"
          className="rounded-lg p-1 text-muted transition hover:bg-bg hover:text-navy"
        >
          <MoreHorizontal className="size-4" />
        </button>
      </DM.Trigger>
      <DM.Portal>
        <DM.Content
          align="end"
          sideOffset={6}
          className="z-50 w-44 rounded-xl border border-line bg-surface p-1 shadow-float"
        >
          <DM.Item
            onSelect={onPreview}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink outline-none hover:bg-bg"
          >
            <Eye className="size-3.5 text-muted" /> Preview
          </DM.Item>
          <DM.Item
            onSelect={onEdit}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink outline-none hover:bg-bg"
          >
            <Pencil className="size-3.5 text-muted" /> Edit
          </DM.Item>
          <DM.Item
            disabled={busy}
            onSelect={onTogglePublish}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-medium text-ink outline-none hover:bg-bg"
          >
            {item.status === 'published' ? (
              <>
                <FileEdit className="size-3.5 text-muted" /> Move to draft
              </>
            ) : (
              <>
                <Send className="size-3.5 text-primary" /> Publish to AZONE
              </>
            )}
          </DM.Item>
          <DM.Separator className="my-1 h-px bg-line" />
          <DM.Item
            disabled={busy}
            onSelect={onDelete}
            className="flex cursor-pointer items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs font-semibold text-danger outline-none hover:bg-danger-50"
          >
            <Trash2 className="size-3.5" /> Delete
          </DM.Item>
        </DM.Content>
      </DM.Portal>
    </DM.Root>
  )
}

const schema = z
  .object({
    category: z.enum(['HR', 'General', 'Policy', 'Event']),
    title: z.string().trim().min(4, 'Add a title (at least 4 characters)').max(140, 'Keep the title under 140 characters'),
    body: z.string().trim().max(5000, 'Keep the message under 5,000 characters'),
    audience: z.string(),
    displayUntil: z.union([z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick a valid date'), z.literal('')]).optional(),
    imageUrl: z.string().nullable().optional(),
    imageMode: z.enum(['background', 'poster']),
    allCompanies: z.boolean(),
  })
  .superRefine((v, ctx) => {
    const hasImage = Boolean(v.imageUrl)
    if (v.imageMode === 'poster' && !hasImage) {
      ctx.addIssue({ code: 'custom', path: ['imageUrl'], message: 'Upload an image for Display Image mode' })
    }
    if (!(v.imageMode === 'poster' && hasImage) && v.body.length < 10) {
      ctx.addIssue({ code: 'custom', path: ['body'], message: 'Write a message (at least 10 characters)' })
    }
  })

type FormValues = z.infer<typeof schema>

function AnnouncementDialog({
  item,
  departments,
  totalActive,
  onClose,
}: {
  item: Announcement | null
  departments: [string, number][]
  totalActive: number
  onClose: () => void
}) {
  const save = useSaveAnnouncement()
  const company = useCompany((s) => s.company)
  const userName = useAuth((s) => s.session?.user.name ?? 'HR')
  const [mobileTab, setMobileTab] = useState<'write' | 'preview'>('write')
  const [imageError, setImageError] = useState<string | null>(null)
  const [uploadingImage, setUploadingImage] = useState(false)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const today = useMemo(() => manilaToday(), [])

  const {
    register,
    watch,
    setValue,
    handleSubmit,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: item
      ? {
          category: item.category,
          title: item.title,
          body: item.body,
          audience: item.audience || 'all',
          displayUntil: item.displayUntil ?? '',
          imageUrl: item.imageUrl ?? null,
          imageMode: item.imageMode ?? 'background',
          allCompanies: item.company == null,
        }
      : { category: 'HR', title: '', body: '', audience: 'all', displayUntil: '', imageUrl: null, imageMode: 'background', allCompanies: false },
  })

  const values = watch()
  const catMeta = CATEGORY_META[values.category] ?? CATEGORY_META.HR
  const CatIcon = catMeta.icon
  const hasImage = Boolean(values.imageUrl)
  const isPoster = hasImage && values.imageMode === 'poster'

  const recipientCount = useMemo(() => {
    if (!values.audience || values.audience === 'all') return totalActive
    return departments.find(([d]) => d === values.audience)?.[1] ?? 0
  }, [values.audience, totalActive, departments])

  const submit = (status: Announcement['status']) =>
    handleSubmit(async (v) => {
      await save.mutateAsync({
        ...v,
        displayUntil: v.displayUntil || null,
        imageUrl: v.imageUrl || null,
        imageMode: v.imageUrl ? v.imageMode : 'background',
        status,
        id: item?.id,
      })
      onClose()
    })

  const setPresetDays = (days: number) => {
    const target = format(addDays(parseISO(today), days), 'yyyy-MM-dd')
    setValue('displayUntil', target, { shouldDirty: true, shouldValidate: true })
  }

  const pickImage = async (file: File | undefined) => {
    if (!file) return
    setImageError(null)
    setUploadingImage(true)
    try {
      const dataUrl = await announcementImageDataUrl(file)
      setValue('imageUrl', dataUrl, { shouldDirty: true, shouldValidate: true })
    } catch (e) {
      setImageError((e as Error).message)
    } finally {
      setUploadingImage(false)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }

  const clearImage = () => {
    setImageError(null)
    setValue('imageUrl', null, { shouldDirty: true, shouldValidate: true })
    setValue('imageMode', 'background', { shouldDirty: true })
  }

  return (
    <RD.Root open onOpenChange={(o) => !o && onClose()}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
        <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[92dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-4xl sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
          {/* Live Category Accent Top Stripe */}
          <div className={cn('h-1.5 w-full shrink-0 transition-colors', catMeta.bar)} />

          {/* Compact Fixed Header */}
          <div className="flex shrink-0 items-center justify-between gap-3 border-b border-line px-5 py-3.5 sm:px-6">
            <div className="flex min-w-0 items-center gap-3">
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-xl transition-colors', catMeta.pill)}>
                <CatIcon className="size-4.5" />
              </span>
              <div className="min-w-0">
                <RD.Title className="truncate text-base font-extrabold text-navy">
                  {item ? 'Edit announcement' : 'New announcement'}
                </RD.Title>
                <RD.Description className="truncate text-xs text-muted">
                  Compose your update and see how it looks live on AZONE.
                </RD.Description>
              </div>
            </div>

            <div className="flex shrink-0 items-center gap-2">
              {/* Mobile/Tablet Write | Preview Switcher (hidden on lg where both show side-by-side) */}
              <div className="inline-flex h-8 items-center rounded-xl border border-line bg-bg/60 p-0.5 lg:hidden">
                <button
                  type="button"
                  onClick={() => setMobileTab('write')}
                  className={cn(
                    'inline-flex h-full items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition',
                    mobileTab === 'write' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <Pencil className="size-3" /> Write
                </button>
                <button
                  type="button"
                  onClick={() => setMobileTab('preview')}
                  className={cn(
                    'inline-flex h-full items-center gap-1 rounded-lg px-2.5 text-xs font-semibold transition',
                    mobileTab === 'preview' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                  )}
                >
                  <Sparkles className="size-3" /> Preview
                </button>
              </div>

              <RD.Close
                aria-label="Close"
                className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy"
              >
                <X className="size-5" />
              </RD.Close>
            </div>
          </div>

          {/* Main Split Body */}
          <form onSubmit={submit('published')} className="flex min-h-0 flex-1 flex-col">
            <div className="grid min-h-0 flex-1 overflow-y-auto lg:grid-cols-12 lg:overflow-hidden">
              {/* Left: Composer Controls */}
              <div
                className={cn(
                  'space-y-3.5 p-5 sm:px-6 lg:col-span-7 lg:overflow-y-auto',
                  mobileTab === 'preview' && 'hidden lg:block',
                )}
              >
                {/* Visual Category Pills + Audience Selector */}
                <div className="grid gap-3.5 sm:grid-cols-12">
                  <div className="sm:col-span-7">
                    <span className="mb-1.5 block text-xs font-bold text-navy">Category</span>
                    <div className="grid grid-cols-4 gap-1.5">
                      {CATEGORIES.map((c) => {
                        const m = CATEGORY_META[c]
                        const Icon = m.icon
                        const active = values.category === c
                        return (
                          <button
                            key={c}
                            type="button"
                            onClick={() => setValue('category', c, { shouldDirty: true })}
                            className={cn(
                              'flex h-9 items-center justify-center gap-1.5 rounded-xl border text-xs font-semibold transition',
                              active
                                ? 'border-primary bg-primary-50/80 text-primary ring-1 ring-primary/25'
                                : 'border-line bg-surface text-muted hover:border-primary/40 hover:text-navy',
                            )}
                          >
                            <Icon className="size-3.5 shrink-0" />
                            <span className="truncate">{c}</span>
                          </button>
                        )
                      })}
                    </div>
                  </div>

                  <div className="sm:col-span-5">
                    <label className="mb-1.5 block text-xs font-bold text-navy" htmlFor="ann-audience">
                      Audience
                    </label>
                    <Select id="ann-audience" className="h-9 py-0 text-xs" {...register('audience')}>
                      <option value="all">
                        All employees{totalActive > 0 ? ` (${totalActive})` : ''}
                      </option>
                      <DepartmentOptions
                        company={company}
                        allCompanies={values.allCompanies}
                        current={values.audience === 'all' ? undefined : values.audience}
                        counts={new Map(departments)}
                      />
                    </Select>
                  </div>

                  <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-line bg-bg/50 px-3 py-2.5 sm:col-span-full">
                    <input type="checkbox" className="mt-0.5 size-4 accent-[var(--color-primary)]" {...register('allCompanies')} />
                    <span>
                      <span className="block text-xs font-bold text-navy">Post to all companies</span>
                      <span className="block text-[11px] text-muted">
                        {values.allCompanies
                          ? 'Employees across all companies will see this.'
                          : `Only ${company ? companyMeta[company].short : 'this company'}’s employees will see this.`}
                      </span>
                    </span>
                  </label>
                </div>

                {/* Optional Display Until Date + Quick Presets */}
                <div>
                  <div className="mb-1.5 flex flex-wrap items-center justify-between gap-2">
                    <label className="text-xs font-bold text-navy" htmlFor="ann-display-until">
                      Display until <span className="font-normal text-muted">(optional)</span>
                    </label>
                    <div className="flex items-center gap-1">
                      {[
                        { label: '+7d', days: 7 },
                        { label: '+14d', days: 14 },
                        { label: '+30d', days: 30 },
                      ].map((p) => (
                        <button
                          key={p.days}
                          type="button"
                          onClick={() => setPresetDays(p.days)}
                          className="rounded-md border border-line bg-bg/60 px-2 py-0.5 text-[10.5px] font-semibold text-muted transition hover:border-primary/40 hover:text-primary"
                        >
                          {p.label}
                        </button>
                      ))}
                      {values.displayUntil && (
                        <button
                          type="button"
                          onClick={() => setValue('displayUntil', '', { shouldDirty: true, shouldValidate: true })}
                          className="rounded-md border border-line bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-danger transition hover:border-danger/40 hover:bg-danger-50"
                        >
                          No expiry
                        </button>
                      )}
                    </div>
                  </div>
                  <div className="relative">
                    <Input id="ann-display-until" type="date" className="h-9 text-xs" {...register('displayUntil')} />
                  </div>
                  <p className="mt-1 text-[11px] text-muted">
                    {values.displayUntil
                      ? `Visible on AZONE through ${formatDate(values.displayUntil, 'MMMM d, yyyy')}, then hidden automatically.`
                      : 'Leave blank to keep visible on AZONE until moved to draft or deleted.'}
                  </p>
                  {errors.displayUntil?.message && (
                    <p className="mt-1 text-xs font-medium text-danger">{errors.displayUntil.message}</p>
                  )}
                </div>

                {/* Optional Visual Media: Background or Display Image (Poster / Flyer) */}
                <div>
                  <div className="mb-1.5 flex items-center justify-between gap-2">
                    <span className="text-xs font-bold text-navy">
                      Background / Image <span className="font-normal text-muted">(optional)</span>
                    </span>
                    {hasImage && (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => fileInputRef.current?.click()}
                          className="rounded-md border border-line bg-bg/60 px-2 py-0.5 text-[10.5px] font-semibold text-navy transition hover:border-primary/40 hover:text-primary"
                        >
                          Change
                        </button>
                        <button
                          type="button"
                          onClick={clearImage}
                          className="rounded-md border border-line bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-danger transition hover:border-danger/40 hover:bg-danger-50"
                        >
                          Remove
                        </button>
                      </div>
                    )}
                  </div>

                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => pickImage(e.target.files?.[0])}
                  />

                  {!hasImage ? (
                    <button
                      type="button"
                      disabled={uploadingImage}
                      onClick={() => fileInputRef.current?.click()}
                      className="group flex w-full items-center gap-3 rounded-xl border border-dashed border-line bg-bg/45 px-3.5 py-2.5 text-left transition hover:border-primary/50 hover:bg-primary-50/35 disabled:opacity-60"
                    >
                      <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary transition group-hover:scale-105">
                        <ImagePlus className="size-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-xs font-bold text-navy">
                          {uploadingImage ? 'Processing image…' : 'Add a background or poster image'}
                        </p>
                        <p className="text-[11px] text-muted">JPG, PNG, or WebP · Use behind text or display as a full poster</p>
                      </div>
                    </button>
                  ) : (
                    <div className="space-y-2.5 rounded-xl border border-line bg-bg/40 p-2.5">
                      <div className="grid grid-cols-2 gap-1.5">
                        <button
                          type="button"
                          onClick={() => setValue('imageMode', 'background', { shouldDirty: true, shouldValidate: true })}
                          className={cn(
                            'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition',
                            values.imageMode === 'background'
                              ? 'border-primary bg-primary-50/80 text-primary ring-1 ring-primary/20'
                              : 'border-line bg-surface text-ink hover:border-primary/40',
                          )}
                        >
                          <Layers className="size-4 shrink-0" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">Background</p>
                            <p className="truncate text-[10px] opacity-80">Behind title &amp; text</p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => setValue('imageMode', 'poster', { shouldDirty: true, shouldValidate: true })}
                          className={cn(
                            'flex items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition',
                            values.imageMode === 'poster'
                              ? 'border-primary bg-primary-50/80 text-primary ring-1 ring-primary/20'
                              : 'border-line bg-surface text-ink hover:border-primary/40',
                          )}
                        >
                          <ImageIcon className="size-4 shrink-0" />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-bold">Display Image</p>
                            <p className="truncate text-[10px] opacity-80">Clean poster / flyer</p>
                          </div>
                        </button>
                      </div>
                    </div>
                  )}

                  {(imageError || errors.imageUrl?.message) && (
                    <p className="mt-1 text-xs font-medium text-danger">{imageError ?? errors.imageUrl?.message}</p>
                  )}
                </div>

                {/* Title with inline character counter */}
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label className="text-xs font-bold text-navy" htmlFor="ann-title">
                      Title
                    </label>
                    <span className="text-[11px] font-medium text-muted tabular-nums">{values.title.length}/140</span>
                  </div>
                  <Input
                    id="ann-title"
                    placeholder="e.g., 13th Month Pay Release Schedule"
                    {...register('title')}
                  />
                  {errors.title?.message && (
                    <p className="mt-1 text-xs font-medium text-danger">{errors.title.message}</p>
                  )}
                </div>

                {/* Message with inline character counter */}
                <div>
                  <div className="mb-1.5 flex items-baseline justify-between gap-2">
                    <label className="text-xs font-bold text-navy" htmlFor="ann-body">
                      {isPoster ? (
                        <>
                          Caption <span className="font-normal text-muted">(optional for image post)</span>
                        </>
                      ) : (
                        'Message'
                      )}
                    </label>
                    <span className="text-[11px] font-medium text-muted tabular-nums">{values.body.length}/5000</span>
                  </div>
                  <Textarea
                    id="ann-body"
                    rows={isPoster ? 3 : 5}
                    placeholder={
                      isPoster
                        ? 'Optional short caption to show under the poster image…'
                        : 'Share clear details, dates, and next steps for employees…'
                    }
                    {...register('body')}
                  />
                  {errors.body?.message && (
                    <p className="mt-1 text-xs font-medium text-danger">{errors.body.message}</p>
                  )}
                </div>
              </div>

              {/* Right: Live Real-Time AZONE Preview */}
              <div
                className={cn(
                  'flex flex-col justify-between gap-4 border-t border-line bg-bg/50 p-5 lg:col-span-5 lg:border-t-0 lg:border-l',
                  mobileTab === 'write' && 'hidden lg:flex',
                )}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                      <Sparkles className="size-3.5 text-primary" /> Live AZONE preview
                    </span>
                    <span className="inline-flex items-center gap-1 rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-semibold text-muted shadow-2xs tabular-nums">
                      <Globe className="size-3 text-primary" />
                      {recipientCount > 0 ? `${recipientCount} staff` : audienceLabel(values.audience)}
                    </span>
                  </div>

                  {/* Preview Card (adapts live to Default / Background / Display Image modes) */}
                  {hasImage && values.imageMode === 'background' ? (
                    <div className="relative overflow-hidden rounded-2xl border border-line bg-[#06223d] text-white shadow-card">
                      <img
                        src={values.imageUrl!}
                        alt="Background preview"
                        className="absolute inset-0 h-full w-full object-cover"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/45 to-black/35" />
                      <div className="relative p-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="inline-flex items-center gap-1 rounded-full bg-white/20 px-2 py-0.5 text-[10px] font-bold text-white ring-1 ring-white/25 backdrop-blur-xs">
                            <CatIcon className="size-3" /> {values.category}
                          </span>
                          <span className="rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white/90">
                            {audienceLabel(values.audience)}
                          </span>
                          {values.displayUntil && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-black/35 px-2 py-0.5 text-[10px] font-semibold text-white/90 tabular-nums">
                              <Clock className="size-2.5" /> Until {formatDate(values.displayUntil, 'MMM d')}
                            </span>
                          )}
                        </div>

                        <h4 className="mt-3 text-[15px] leading-snug font-extrabold text-white drop-shadow-2xs">
                          {values.title.trim() || 'Your announcement title'}
                        </h4>
                        <p className="mt-2 line-clamp-4 text-xs leading-relaxed whitespace-pre-line text-white/90">
                          {values.body.trim() || 'Your message appears cleanly over your chosen background image.'}
                        </p>
                        <div className="mt-3 flex items-center gap-1.5 border-t border-white/20 pt-2.5 text-[11px] text-white/85">
                          <Avatar name={item?.author ?? userName} className="size-4.5 text-[8px] ring-1 ring-white/40" />
                          <span>{item?.author ?? userName} · Just now</span>
                        </div>
                      </div>
                    </div>
                  ) : isPoster ? (
                    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
                      <div className="relative bg-[#06223d]">
                        <img
                          src={values.imageUrl!}
                          alt="Poster preview"
                          className="max-h-56 w-full object-contain"
                        />
                        <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold text-white backdrop-blur-xs">
                          <CatIcon className="size-3" /> {values.category}
                        </span>
                      </div>
                      <div className="p-3.5">
                        <h4 className="text-[13.5px] leading-snug font-extrabold text-navy">
                          {values.title.trim() || 'Your announcement title'}
                        </h4>
                        {values.body.trim() && (
                          <p className="mt-1 line-clamp-2 text-xs text-muted">{values.body.trim()}</p>
                        )}
                        <div className="mt-2 flex items-center justify-between gap-2 text-[10.5px] text-muted">
                          <span>{item?.author ?? userName} · Just now</span>
                          {values.displayUntil && <span>Until {formatDate(values.displayUntil, 'MMM d')}</span>}
                        </div>
                      </div>
                    </div>
                  ) : (
                    <div className="overflow-hidden rounded-2xl border border-line bg-surface shadow-card">
                      <div className={cn('h-1 w-full transition-colors', catMeta.bar)} />
                      <div className="p-4">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={cn(
                              'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold',
                              catMeta.pill,
                            )}
                          >
                            <CatIcon className="size-3" /> {values.category}
                          </span>
                          <span className="rounded-full bg-bg px-2 py-0.5 text-[10px] font-semibold text-muted">
                            {audienceLabel(values.audience)}
                          </span>
                          {values.displayUntil && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-bg px-2 py-0.5 text-[10px] font-semibold text-muted tabular-nums">
                              <Clock className="size-2.5" /> Until {formatDate(values.displayUntil, 'MMM d')}
                            </span>
                          )}
                        </div>

                        <h4 className="mt-2.5 text-[14.5px] leading-snug font-extrabold text-navy">
                          {values.title.trim() || 'Your announcement title'}
                        </h4>

                        <div className="mt-1.5 flex items-center gap-1.5 text-[11px] text-muted">
                          <Avatar name={item?.author ?? userName} className="size-4.5 text-[8px] ring-1" />
                          <span>{item?.author ?? userName} · Just now</span>
                        </div>

                        <p className="mt-2.5 line-clamp-5 text-xs leading-relaxed whitespace-pre-line text-ink/85">
                          {values.body.trim() || 'Start typing your message on the left to preview how employees will read it on AZONE.'}
                        </p>
                      </div>
                    </div>
                  )}
                </div>

                {/* Live Notification Preview */}
                <div className="rounded-2xl border border-line bg-surface/90 p-3">
                  <p className="mb-1.5 text-[10px] font-bold tracking-wider text-muted uppercase">
                    In-app notification
                  </p>
                  <div className="flex items-start gap-2.5">
                    <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-primary-50 text-primary">
                      <Bell className="size-3.5" />
                    </span>
                    <div className="min-w-0">
                      <p className="truncate text-[11.5px] font-bold text-navy">
                        New announcement: {values.category}
                      </p>
                      <p className="truncate text-[11px] text-muted">
                        {values.title.trim() || 'Your announcement title'}
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Fixed Footer Actions (Always Visible — Zero Scroll) */}
            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-line bg-bg/40 px-5 py-3.5 sm:px-6">
              <p className="hidden text-[11.5px] text-muted sm:block">
                Publishing notifies{' '}
                <span className="font-semibold text-ink">
                  {audienceLabel(values.audience)}
                  {recipientCount > 0 ? ` (${recipientCount})` : ''}
                </span>{' '}
                in AZONE.
              </p>

              <div className="flex w-full items-center justify-end gap-2 sm:w-auto">
                <Button type="button" variant="ghost" size="sm" onClick={onClose}>
                  Cancel
                </Button>
                <Button type="button" variant="outline" size="sm" disabled={save.isPending} onClick={submit('draft')}>
                  Save draft
                </Button>
                <Button type="submit" size="sm" disabled={save.isPending}>
                  <Send className="size-3.5" /> Publish to AZONE
                </Button>
              </div>
            </div>
          </form>
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
