import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import * as DM from '@radix-ui/react-dropdown-menu'
import * as RD from '@radix-ui/react-dialog'
import {
  AlertTriangle,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  ExternalLink,
  GitFork,
  LayoutList,
  Mail,
  Maximize2,
  Minimize2,
  Network,
  Phone,
  Scan,
  Search,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react'
import { EmployeeAvatar } from '@/components/shared/EmployeeAvatar'
import { Avatar } from '@/components/ui/Avatar'
import { EmptyState } from '@/components/ui/Misc'
import type { ReportCell } from '@/services/types'
import { cn } from '@/lib/cn'

export type OrgNode = {
  id: string
  employeeNo: string
  name: string
  position: string
  department: string
  level: string
  status: string
  employmentType: string
  email: string
  phone: string
  avatarVersion: string | null
  managerId: string | null
  manager: string
}

type DeptTone = {
  bar: string
  pill: string
  dot: string
  ring: string
}

const DEPT_PALETTE: DeptTone[] = [
  {
    bar: 'bg-primary',
    pill: 'bg-primary-50 text-primary',
    dot: 'bg-primary',
    ring: 'ring-primary/25',
  },
  {
    bar: 'bg-emerald-500',
    pill: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
    dot: 'bg-emerald-500',
    ring: 'ring-emerald-500/25',
  },
  {
    bar: 'bg-violet-500',
    pill: 'bg-violet-50 text-violet-700 dark:bg-violet-950/50 dark:text-violet-300',
    dot: 'bg-violet-500',
    ring: 'ring-violet-500/25',
  },
  {
    bar: 'bg-amber-500',
    pill: 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300',
    dot: 'bg-amber-500',
    ring: 'ring-amber-500/25',
  },
  {
    bar: 'bg-rose-500',
    pill: 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
    dot: 'bg-rose-500',
    ring: 'ring-rose-500/25',
  },
  {
    bar: 'bg-sky-500',
    pill: 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300',
    dot: 'bg-sky-500',
    ring: 'ring-sky-500/25',
  },
  {
    bar: 'bg-indigo-500',
    pill: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
    dot: 'bg-indigo-500',
    ring: 'ring-indigo-500/25',
  },
  {
    bar: 'bg-teal-500',
    pill: 'bg-teal-50 text-teal-700 dark:bg-teal-950/50 dark:text-teal-300',
    dot: 'bg-teal-500',
    ring: 'ring-teal-500/25',
  },
]

function deptToneFor(department: string, deptIndex: Map<string, number>): DeptTone {
  const idx = deptIndex.get(department || '') ?? 0
  return DEPT_PALETTE[idx % DEPT_PALETTE.length]
}

/** Build reporting trees: employees whose manager is another employee hang under them; the rest are roots. */
export function buildTree(rows: Record<string, ReportCell>[]) {
  const nodes: OrgNode[] = rows.map((r) => ({
    id: String(r.id),
    employeeNo: String(r.employeeNo ?? ''),
    name: String(r.name),
    position: String(r.position ?? ''),
    department: String(r.department ?? ''),
    level: String(r.level ?? ''),
    status: String(r.status ?? 'active'),
    employmentType: String(r.employmentType ?? ''),
    email: String(r.email ?? ''),
    phone: String(r.phone ?? ''),
    avatarVersion: r.avatarVersion ? String(r.avatarVersion) : null,
    managerId: r.managerId ? String(r.managerId) : null,
    manager: String(r.manager ?? ''),
  }))
  const ids = new Set(nodes.map((n) => n.id))
  const children = new Map<string, OrgNode[]>()
  for (const n of nodes) {
    if (n.managerId && ids.has(n.managerId) && n.managerId !== n.id) {
      children.set(n.managerId, [...(children.get(n.managerId) ?? []), n])
    }
  }
  const roots = nodes.filter((n) => !n.managerId || !ids.has(n.managerId) || n.managerId === n.id)

  // Break any mutual reporting cycles (e.g., A -> B -> A) so nobody disappears from the chart
  const visited = new Set<string>()
  const walk = (id: string) => {
    if (visited.has(id)) return
    visited.add(id)
    for (const c of children.get(id) ?? []) walk(c.id)
  }
  for (const r of roots) walk(r.id)
  for (const n of nodes) {
    if (!visited.has(n.id)) {
      roots.push(n)
      walk(n.id)
    }
  }

  return { roots, children, nodes }
}

/** Compute total descendant headcount (excluding self) and max depth per node, cycle-safe. */
export function computeSubtreeStats(nodes: OrgNode[], children: Map<string, OrgNode[]>) {
  const totalReports = new Map<string, number>()
  const maxDepthBelow = new Map<string, number>()

  const visit = (id: string, stack: Set<string>): { count: number; depth: number } => {
    if (totalReports.has(id)) {
      return { count: totalReports.get(id)!, depth: maxDepthBelow.get(id)! }
    }
    if (stack.has(id)) return { count: 0, depth: 0 }
    const nextStack = new Set(stack).add(id)
    const kids = children.get(id) ?? []
    let count = 0
    let depth = 0
    for (const k of kids) {
      const res = visit(k.id, nextStack)
      count += 1 + res.count
      depth = Math.max(depth, 1 + res.depth)
    }
    totalReports.set(id, count)
    maxDepthBelow.set(id, depth)
    return { count, depth }
  }

  for (const n of nodes) visit(n.id, new Set())
  return { totalReports, maxDepthBelow }
}

/** Return ancestor chain from top-most root down to the node's direct manager. */
export function getReportingChain(nodeId: string, byId: Map<string, OrgNode>): OrgNode[] {
  const chain: OrgNode[] = []
  const seen = new Set<string>([nodeId])
  let cur = byId.get(nodeId)
  while (cur?.managerId && !seen.has(cur.managerId)) {
    const boss = byId.get(cur.managerId)
    if (!boss) break
    seen.add(boss.id)
    chain.unshift(boss)
    cur = boss
  }
  return chain
}

/** Resolve matching node IDs and their ancestor context IDs for search highlighting without breaking hierarchy. */
export function matchOrgSearch(nodes: OrgNode[], byId: Map<string, OrgNode>, query: string) {
  const q = query.trim().toLowerCase()
  if (!q) return { matched: null as Set<string> | null, visible: null as Set<string> | null }
  const matched = new Set<string>()
  const visible = new Set<string>()
  for (const n of nodes) {
    const haystack = `${n.name} ${n.position} ${n.department} ${n.level} ${n.manager} ${n.employeeNo}`.toLowerCase()
    if (haystack.includes(q)) {
      matched.add(n.id)
      visible.add(n.id)
      for (const ancestor of getReportingChain(n.id, byId)) visible.add(ancestor.id)
    }
  }
  return { matched, visible }
}

function NodeAvatar({ node, className }: { node: OrgNode; className?: string }) {
  if (node.avatarVersion) {
    return (
      <EmployeeAvatar
        employee={{ id: node.id, fullName: node.name, avatarVersion: node.avatarVersion }}
        className={className}
      />
    )
  }
  return <Avatar name={node.name} className={className} />
}

/** Interactive Organizational Chart (checklist #53): auto-fit single-screen visual hierarchy + directory tree + inspector. */
export function OrgChart({ rows, search = '' }: { rows: Record<string, ReportCell>[]; search?: string }) {
  const [layout, setLayout] = useState<'diagram' | 'directory'>('diagram')
  const [selectedDept, setSelectedDept] = useState<string>('ALL')
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set())
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null)
  const [fullscreen, setFullscreen] = useState(false)

  // Auto-fit & manual zoom/pan state
  const [zoomMode, setZoomMode] = useState<'fit' | 'manual'>('fit')
  const [manualZoom, setManualZoom] = useState(1)
  const [fitScale, setFitScale] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const [canvasHeight, setCanvasHeight] = useState(520)
  const [measured, setMeasured] = useState(false)

  const canvasRef = useRef<HTMLDivElement | null>(null)
  const contentRef = useRef<HTMLDivElement | null>(null)
  const dragState = useRef<{ active: boolean; x: number; y: number; panX: number; panY: number; moved: boolean }>({
    active: false,
    x: 0,
    y: 0,
    panX: 0,
    panY: 0,
    moved: false,
  })
  const [isPanning, setIsPanning] = useState(false)

  // Full organization tree
  const fullTree = useMemo(() => buildTree(rows), [rows])
  const fullById = useMemo(() => new Map(fullTree.nodes.map((n) => [n.id, n])), [fullTree.nodes])
  const fullStats = useMemo(() => computeSubtreeStats(fullTree.nodes, fullTree.children), [fullTree.nodes, fullTree.children])

  // Distinct departments sorted by headcount descending, then alphabetically
  const departments = useMemo(() => {
    const counts = new Map<string, number>()
    for (const n of fullTree.nodes) {
      const d = n.department || 'No department'
      counts.set(d, (counts.get(d) ?? 0) + 1)
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  }, [fullTree.nodes])

  const deptIndex = useMemo(() => {
    const m = new Map<string, number>()
    departments.forEach(([name], i) => m.set(name, i))
    return m
  }, [departments])

  const activeDept = selectedDept === 'ALL' || departments.some(([d]) => d === selectedDept) ? selectedDept : 'ALL'
  const activeDeptCount =
    activeDept === 'ALL' ? fullTree.nodes.length : (departments.find(([d]) => d === activeDept)?.[1] ?? 0)

  const scopedTree = useMemo(() => {
    if (activeDept === 'ALL') return fullTree
    const deptRows = rows.filter((r) => (String(r.department ?? '') || 'No department') === activeDept)
    return buildTree(deptRows)
  }, [activeDept, fullTree, rows])

  const scopedById = useMemo(() => new Map(scopedTree.nodes.map((n) => [n.id, n])), [scopedTree.nodes])
  const scopedStats = useMemo(
    () => computeSubtreeStats(scopedTree.nodes, scopedTree.children),
    [scopedTree.nodes, scopedTree.children],
  )

  const searchState = useMemo(() => matchOrgSearch(scopedTree.nodes, scopedById, search), [scopedTree.nodes, scopedById, search])

  const sortedRoots = useMemo(() => {
    const list = searchState.visible ? scopedTree.roots.filter((r) => searchState.visible!.has(r.id)) : scopedTree.roots
    return [...list].sort(
      (a, b) =>
        (scopedStats.totalReports.get(b.id) ?? 0) - (scopedStats.totalReports.get(a.id) ?? 0) ||
        a.department.localeCompare(b.department) ||
        a.name.localeCompare(b.name),
    )
  }, [scopedTree.roots, scopedStats.totalReports, searchState.visible])

  const getVisibleChildren = useCallback(
    (id: string) => {
      const raw = scopedTree.children.get(id) ?? []
      const filtered = searchState.visible ? raw.filter((c) => searchState.visible!.has(c.id)) : raw
      return [...filtered].sort(
        (a, b) =>
          (scopedStats.totalReports.get(b.id) ?? 0) - (scopedStats.totalReports.get(a.id) ?? 0) ||
          a.name.localeCompare(b.name),
      )
    },
    [scopedTree.children, scopedStats.totalReports, searchState.visible],
  )

  const summary = useMemo(() => {
    const totalEmployees = fullTree.nodes.length
    const managers = fullTree.nodes.filter((n) => (fullTree.children.get(n.id)?.length ?? 0) > 0)
    const managerCount = managers.length
    const totalDirect = managers.reduce((s, m) => s + (fullTree.children.get(m.id)?.length ?? 0), 0)
    const avgSpan = managerCount > 0 ? Math.round((totalDirect / managerCount) * 10) / 10 : 0
    const maxLevels = fullTree.roots.reduce((m, r) => Math.max(m, 1 + (fullStats.maxDepthBelow.get(r.id) ?? 0)), 0)
    const unlinkedCount = fullTree.nodes.filter((n) => !n.managerId && n.manager.trim().length > 0).length
    return { totalEmployees, deptCount: departments.length, managerCount, avgSpan, maxLevels, unlinkedCount }
  }, [fullTree.nodes, fullTree.children, fullTree.roots, fullStats.maxDepthBelow, departments.length])

  const managerIds = useMemo(
    () => scopedTree.nodes.filter((n) => (scopedTree.children.get(n.id)?.length ?? 0) > 0).map((n) => n.id),
    [scopedTree.nodes, scopedTree.children],
  )

  const fitToScreen = useCallback(() => {
    setZoomMode('fit')
    setPan({ x: 0, y: 0 })
  }, [])

  const toggleCollapse = (id: string) => {
    setCollapsed((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
    fitToScreen()
  }

  const expandAll = () => {
    setCollapsed(new Set())
    fitToScreen()
  }

  const collapseAll = () => {
    setCollapsed(new Set(managerIds))
    fitToScreen()
  }

  // Exit fullscreen on Escape (preventing ReportLibrary from closing)
  useEffect(() => {
    if (!fullscreen) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !selectedNodeId) {
        e.preventDefault()
        setFullscreen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [fullscreen, selectedNodeId])

  // Compute remaining viewport height so the entire chart sits on one screen with no page scroll
  const recalcCanvasHeight = useCallback(() => {
    if (fullscreen || !canvasRef.current) return
    const rect = canvasRef.current.getBoundingClientRect()
    const topFromDoc = rect.top + window.scrollY
    // Reserve ~68px at bottom for the report note strip + main bottom padding
    const available = Math.floor(window.innerHeight - topFromDoc - 68)
    setCanvasHeight(Math.max(320, Math.min(760, available)))
  }, [fullscreen])

  // Measure canvas & unscaled tree dimensions to compute exact fit-to-screen scale
  const recalcFit = useCallback(() => {
    const canvas = canvasRef.current
    const content = contentRef.current
    if (!canvas || !content) return
    const cw = canvas.clientWidth
    const ch = canvas.clientHeight
    const tw = content.offsetWidth
    const th = content.offsetHeight
    if (!cw || !ch || !tw || !th) return
    const next = Math.min(1, cw / tw, ch / th)
    setFitScale(Math.max(0.32, Math.round(next * 1000) / 1000))
    setMeasured(true)
  }, [])

  useLayoutEffect(() => {
    if (layout !== 'diagram') return
    recalcCanvasHeight()
    const raf = requestAnimationFrame(() => {
      recalcCanvasHeight()
      recalcFit()
    })
    return () => cancelAnimationFrame(raf)
  }, [layout, fullscreen, activeDept, collapsed, search, sortedRoots.length, recalcCanvasHeight, recalcFit])

  useEffect(() => {
    if (layout !== 'diagram') return
    const onResize = () => {
      recalcCanvasHeight()
      recalcFit()
    }
    window.addEventListener('resize', onResize)
    const ro = new ResizeObserver(() => recalcFit())
    if (canvasRef.current) ro.observe(canvasRef.current)
    if (contentRef.current) ro.observe(contentRef.current)
    return () => {
      window.removeEventListener('resize', onResize)
      ro.disconnect()
    }
  }, [layout, fullscreen, recalcCanvasHeight, recalcFit])

  const effectiveScale = zoomMode === 'fit' ? fitScale : manualZoom

  const stepZoom = (delta: number) => {
    const base = zoomMode === 'fit' ? fitScale : manualZoom
    const next = Math.min(1.5, Math.max(0.35, Math.round((base + delta) * 20) / 20))
    setManualZoom(next)
    setZoomMode('manual')
  }

  const selectedNode = selectedNodeId ? fullById.get(selectedNodeId) ?? null : null

  if (!fullTree.nodes.length) {
    return (
      <div className="card p-6">
        <EmptyState
          icon={Network}
          title="No active employees"
          description="Add active employees and set their “Reports to” field to build the organizational chart."
        />
      </div>
    )
  }

  const isSearching = Boolean(search.trim())
  const matchCount = searchState.matched?.size ?? 0

  return (
    <div
      className={cn(
        fullscreen
          ? 'fixed inset-0 z-50 flex flex-col bg-bg p-3 sm:p-4'
          : 'space-y-3',
      )}
    >
      {/* Unified Org Chart Frame: Sleek Single-Row Header + Canvas (or Directory) */}
      <div className={cn('card overflow-hidden', fullscreen && 'flex min-h-0 flex-1 flex-col')}>
        {/* Single-Row Unified Toolbar & Inline Stats */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-surface px-3.5 py-2.5 print:hidden">
          {/* Left: Department Dropdown + Compact Metrics */}
          <div className="flex min-w-0 flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-1">
              <DM.Root>
                <DM.Trigger asChild>
                  <button
                    type="button"
                    className={cn(
                      'inline-flex h-8.5 items-center gap-2 rounded-xl border px-3 text-xs font-semibold transition outline-none',
                      activeDept === 'ALL'
                        ? 'border-line bg-bg/60 text-navy hover:border-primary/45 hover:bg-primary-50/40'
                        : 'border-primary/40 bg-primary-50/75 text-primary hover:bg-primary-50',
                    )}
                  >
                    {activeDept === 'ALL' ? (
                      <Building2 className="size-3.5 text-primary" />
                    ) : (
                      <span className={cn('size-2 rounded-full', deptToneFor(activeDept, deptIndex).dot)} />
                    )}
                    <span className="max-w-44 truncate">
                      {activeDept === 'ALL' ? 'All departments' : activeDept}
                    </span>
                    <span
                      className={cn(
                        'rounded-full px-1.5 py-0.25 text-[10px] font-bold tabular-nums',
                        activeDept === 'ALL' ? 'bg-surface text-muted' : 'bg-primary text-white',
                      )}
                    >
                      {activeDeptCount}
                    </span>
                    <ChevronDown className="size-3.5 text-muted" />
                  </button>
                </DM.Trigger>
                <DM.Portal>
                  <DM.Content
                    align="start"
                    sideOffset={6}
                    className="z-50 max-h-80 w-64 overflow-y-auto rounded-xl border border-line bg-surface p-1 shadow-float"
                  >
                    <DM.Item
                      onSelect={() => {
                        setSelectedDept('ALL')
                        fitToScreen()
                      }}
                      className={cn(
                        'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                        activeDept === 'ALL' ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                      )}
                    >
                      <span className="flex items-center gap-2">
                        <Building2 className="size-3.5 text-primary" />
                        <span>All departments</span>
                      </span>
                      <span className="flex items-center gap-1.5">
                        <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                          {fullTree.nodes.length}
                        </span>
                        {activeDept === 'ALL' && <Check className="size-3.5 text-primary" />}
                      </span>
                    </DM.Item>

                    <DM.Separator className="my-1 h-px bg-line" />

                    {departments.map(([dept, count]) => {
                      const tone = deptToneFor(dept, deptIndex)
                      const active = activeDept === dept
                      return (
                        <DM.Item
                          key={dept}
                          onSelect={() => {
                            setSelectedDept(dept)
                            fitToScreen()
                          }}
                          className={cn(
                            'flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs outline-none transition',
                            active ? 'bg-primary-50 font-semibold text-primary' : 'text-ink hover:bg-bg',
                          )}
                        >
                          <span className="flex min-w-0 items-center gap-2">
                            <span className={cn('size-2 shrink-0 rounded-full', tone.dot)} />
                            <span className="truncate">{dept}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded-full bg-bg px-1.5 py-0.5 text-[10px] font-bold text-muted tabular-nums">
                              {count}
                            </span>
                            {active && <Check className="size-3.5 text-primary" />}
                          </span>
                        </DM.Item>
                      )
                    })}
                  </DM.Content>
                </DM.Portal>
              </DM.Root>

              {activeDept !== 'ALL' && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDept('ALL')
                    fitToScreen()
                  }}
                  aria-label="Clear department filter"
                  title="Show all departments"
                  className="inline-flex size-8 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-primary/40 hover:text-navy"
                >
                  <X className="size-3.5" />
                </button>
              )}
            </div>

            {/* Inline Hairline Metrics */}
            <div className="hidden items-center gap-2.5 border-l border-line pl-2.5 text-[11.5px] text-muted xl:flex">
              <span className="tabular-nums">
                <b className="font-bold text-navy">{summary.deptCount}</b> depts
              </span>
              <span className="text-line">·</span>
              <span className="tabular-nums">
                <b className="font-bold text-navy">{summary.managerCount}</b> managers
                {summary.managerCount > 0 && ` (avg ${summary.avgSpan})`}
              </span>
              <span className="text-line">·</span>
              <span className="tabular-nums">
                <b className="font-bold text-navy">{summary.maxLevels}</b> level{summary.maxLevels === 1 ? '' : 's'}
              </span>
              {summary.unlinkedCount > 0 && (
                <>
                  <span className="text-line">·</span>
                  <Link
                    to="/app/employees"
                    className="inline-flex items-center gap-1 rounded-full bg-warning-50 px-2 py-0.5 text-[10.5px] font-bold text-warning hover:underline"
                  >
                    <AlertTriangle className="size-3" />
                    {summary.unlinkedCount} unlinked
                  </Link>
                </>
              )}
            </div>
          </div>

          {/* Right: View Switcher + Expand/Collapse + Fit/Zoom + Fullscreen */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {/* Hierarchy vs Directory */}
            <div className="inline-flex h-8.5 items-center rounded-xl border border-line bg-bg/60 p-0.5">
              <button
                type="button"
                onClick={() => setLayout('diagram')}
                aria-pressed={layout === 'diagram'}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  layout === 'diagram' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                )}
              >
                <GitFork className="size-3.5" /> Hierarchy
              </button>
              <button
                type="button"
                onClick={() => setLayout('directory')}
                aria-pressed={layout === 'directory'}
                className={cn(
                  'inline-flex h-full items-center gap-1.5 rounded-lg px-2.5 text-xs font-semibold transition',
                  layout === 'directory' ? 'bg-surface text-primary shadow-2xs' : 'text-muted hover:text-navy',
                )}
              >
                <LayoutList className="size-3.5" /> Directory
              </button>
            </div>

            {managerIds.length > 0 && (
              <div className="inline-flex h-8.5 items-center overflow-hidden rounded-xl border border-line bg-surface">
                <button
                  type="button"
                  onClick={expandAll}
                  title="Expand all branches"
                  className="inline-flex h-full items-center gap-1 px-2 text-xs font-semibold text-muted transition hover:bg-bg hover:text-navy"
                >
                  <ChevronsUpDown className="size-3.5" />
                  <span className="hidden 2xl:inline">Expand</span>
                </button>
                <span className="h-4 w-px bg-line" />
                <button
                  type="button"
                  onClick={collapseAll}
                  title="Collapse all branches"
                  className="inline-flex h-full items-center gap-1 px-2 text-xs font-semibold text-muted transition hover:bg-bg hover:text-navy"
                >
                  <ChevronsDownUp className="size-3.5" />
                  <span className="hidden 2xl:inline">Collapse</span>
                </button>
              </div>
            )}

            {layout === 'diagram' && (
              <>
                <div className="inline-flex h-8.5 items-center overflow-hidden rounded-xl border border-line bg-surface">
                  <button
                    type="button"
                    onClick={() => stepZoom(-0.1)}
                    disabled={effectiveScale <= 0.35}
                    aria-label="Zoom out"
                    title="Zoom out"
                    className="inline-flex h-full items-center px-2 text-muted transition hover:bg-bg hover:text-navy disabled:opacity-35"
                  >
                    <ZoomOut className="size-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={fitToScreen}
                    title="Fit entire chart to screen"
                    className={cn(
                      'inline-flex h-full items-center gap-1 border-x border-line px-2 text-[11px] font-bold tabular-nums transition',
                      zoomMode === 'fit'
                        ? 'bg-primary-50/75 text-primary'
                        : 'text-navy hover:bg-bg',
                    )}
                  >
                    <Scan className="size-3" />
                    <span>{Math.round(effectiveScale * 100)}%</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => stepZoom(0.1)}
                    disabled={effectiveScale >= 1.5}
                    aria-label="Zoom in"
                    title="Zoom in"
                    className="inline-flex h-full items-center px-2 text-muted transition hover:bg-bg hover:text-navy disabled:opacity-35"
                  >
                    <ZoomIn className="size-3.5" />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setFullscreen((f) => !f)
                    fitToScreen()
                  }}
                  title={fullscreen ? 'Exit full screen' : 'Full screen'}
                  aria-label={fullscreen ? 'Exit full screen' : 'Full screen'}
                  className="inline-flex size-8.5 items-center justify-center rounded-xl border border-line bg-surface text-muted transition hover:border-primary/45 hover:text-primary"
                >
                  {fullscreen ? <Minimize2 className="size-3.5" /> : <Maximize2 className="size-3.5" />}
                </button>
              </>
            )}
          </div>
        </div>

        {/* Search context banner (only while searching) */}
        {isSearching && (
          <div className="flex items-center justify-between gap-2 border-b border-line bg-primary-50/70 px-3.5 py-1.5 text-xs text-primary print:hidden">
            <span className="flex items-center gap-1.5 font-semibold">
              <Search className="size-3.5 shrink-0" />
              {matchCount > 0
                ? `Highlighting ${matchCount} matching employee${matchCount === 1 ? '' : 's'} with reporting lines`
                : `No employees match “${search.trim()}”${activeDept !== 'ALL' ? ` in ${activeDept}` : ''}`}
            </span>
            {activeDept !== 'ALL' && matchCount === 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedDept('ALL')
                  fitToScreen()
                }}
                className="shrink-0 font-bold underline hover:opacity-80"
              >
                Search all departments
              </button>
            )}
          </div>
        )}

        {/* Main Chart Body */}
        {sortedRoots.length === 0 ? (
          <div className="p-8">
            <EmptyState
              icon={Search}
              title="No matching employees"
              description="Try a different search term or switch back to All departments."
            />
          </div>
        ) : layout === 'diagram' ? (
          <div className={cn('relative flex flex-col', fullscreen && 'min-h-0 flex-1')}>
            {/* Auto-Fit Single-Screen Canvas (Zero Scrollbars) */}
            <div
              ref={canvasRef}
              style={{
                height: fullscreen ? undefined : `${canvasHeight}px`,
                backgroundImage: 'radial-gradient(circle, var(--color-line) 1.25px, transparent 1.25px)',
                backgroundSize: '20px 20px',
              }}
              onDoubleClick={(e) => {
                if ((e.target as HTMLElement).closest('button, a')) return
                fitToScreen()
              }}
              onMouseDown={(e) => {
                if ((e.target as HTMLElement).closest('button, a')) return
                dragState.current = {
                  active: true,
                  x: e.clientX,
                  y: e.clientY,
                  panX: pan.x,
                  panY: pan.y,
                  moved: false,
                }
                setIsPanning(true)
              }}
              onMouseMove={(e) => {
                if (!dragState.current.active) return
                const dx = e.clientX - dragState.current.x
                const dy = e.clientY - dragState.current.y
                if (Math.abs(dx) > 3 || Math.abs(dy) > 3) dragState.current.moved = true
                setPan({ x: dragState.current.panX + dx, y: dragState.current.panY + dy })
              }}
              onMouseUp={() => {
                dragState.current.active = false
                setIsPanning(false)
              }}
              onMouseLeave={() => {
                dragState.current.active = false
                setIsPanning(false)
              }}
              className={cn(
                'relative w-full overflow-hidden bg-bg/45 select-none print:h-auto! print:overflow-visible print:bg-none',
                fullscreen && 'min-h-0 flex-1',
                isPanning ? 'cursor-grabbing' : 'cursor-grab',
              )}
            >
              <div
                className={cn(
                  'absolute top-1/2 left-1/2 origin-center print:static print:transform-none',
                  !isPanning && measured && 'transition-transform duration-150 ease-out',
                )}
                style={{
                  transform: `translate(calc(-50% + ${pan.x}px), calc(-50% + ${pan.y}px)) scale(${effectiveScale})`,
                }}
              >
                <div ref={contentRef} className="w-max p-5 print:p-2">
                  {sortedRoots.length > 1 ? (
                    <div className="flex flex-col items-center">
                      {/* Organization / Department Capstone Header */}
                      <div className="flex items-center gap-2.5 rounded-2xl border border-primary/25 bg-surface px-3.5 py-2 shadow-card">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-xs">
                          <Building2 className="size-4" />
                        </span>
                        <div>
                          <p className="text-[12.5px] font-extrabold tracking-tight text-navy">
                            {activeDept === 'ALL' ? 'Organization Structure' : activeDept}
                          </p>
                          <p className="text-[10.5px] font-semibold text-muted tabular-nums">
                            {scopedTree.nodes.length} employee{scopedTree.nodes.length === 1 ? '' : 's'}
                            {activeDept === 'ALL'
                              ? ` · ${departments.length} department${departments.length === 1 ? '' : 's'}`
                              : ''}
                          </p>
                        </div>
                      </div>

                      {/* Vertical stem from capstone down to root rail */}
                      <div className="h-5 w-0.5 bg-primary-200" />

                      {/* Root Leaders Row */}
                      <ul className="flex items-start justify-center">
                        {sortedRoots.map((root, i) => (
                          <li key={root.id} className="relative flex flex-col items-center px-2 pt-4">
                            {sortedRoots.length > 1 && (
                              <span
                                aria-hidden
                                className={cn(
                                  'pointer-events-none absolute top-0 h-0.5 bg-primary-200',
                                  i === 0 ? 'right-0 left-1/2' : i === sortedRoots.length - 1 ? 'right-1/2 left-0' : 'inset-x-0',
                                )}
                              />
                            )}
                            <span
                              aria-hidden
                              className="pointer-events-none absolute top-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-primary-200"
                            />
                            <DiagramBranch
                              node={root}
                              parentDept={null}
                              getVisibleChildren={getVisibleChildren}
                              totalReports={scopedStats.totalReports}
                              collapsed={collapsed}
                              onToggle={toggleCollapse}
                              onSelect={setSelectedNodeId}
                              deptIndex={deptIndex}
                              matched={searchState.matched}
                              fullById={fullById}
                              depth={0}
                              seen={new Set()}
                            />
                          </li>
                        ))}
                      </ul>
                    </div>
                  ) : (
                    <div className="flex justify-center">
                      <DiagramBranch
                        node={sortedRoots[0]}
                        parentDept={null}
                        getVisibleChildren={getVisibleChildren}
                        totalReports={scopedStats.totalReports}
                        collapsed={collapsed}
                        onToggle={toggleCollapse}
                        onSelect={setSelectedNodeId}
                        deptIndex={deptIndex}
                        matched={searchState.matched}
                        fullById={fullById}
                        depth={0}
                        seen={new Set()}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Floating subtle legend/hint pill */}
              <div className="pointer-events-none absolute right-3 bottom-2.5 flex items-center gap-2 print:hidden">
                {(zoomMode === 'manual' || pan.x !== 0 || pan.y !== 0) && (
                  <button
                    type="button"
                    onClick={fitToScreen}
                    className="pointer-events-auto inline-flex items-center gap-1 rounded-full border border-primary/30 bg-surface/95 px-2.5 py-1 text-[11px] font-semibold text-primary shadow-sm backdrop-blur-xs transition hover:bg-primary-50"
                  >
                    <Scan className="size-3" /> Fit to screen
                  </button>
                )}
                <span className="hidden rounded-full border border-line bg-surface/90 px-2.5 py-1 text-[10.5px] font-medium text-muted shadow-2xs backdrop-blur-xs sm:inline">
                  Click any card to inspect · Drag to pan
                </span>
              </div>
            </div>
          </div>
        ) : (
          /* Directory Tree View */
          <div className={cn('p-4', fullscreen && 'min-h-0 flex-1 overflow-y-auto')}>
            <DirectoryView
              roots={sortedRoots}
              getVisibleChildren={getVisibleChildren}
              totalReports={scopedStats.totalReports}
              collapsed={collapsed}
              onToggle={toggleCollapse}
              onSelect={setSelectedNodeId}
              deptIndex={deptIndex}
              matched={searchState.matched}
              fullById={fullById}
            />
          </div>
        )}
      </div>

      {/* Employee Quick-Inspect Modal */}
      <RD.Root open={!!selectedNode} onOpenChange={(o) => !o && setSelectedNodeId(null)}>
        <RD.Portal>
          <RD.Overlay className="fixed inset-0 z-50 bg-navy/45 backdrop-blur-sm dark:bg-black/65" />
          <RD.Content className="fixed inset-x-0 bottom-0 z-50 flex max-h-[90dvh] flex-col overflow-hidden rounded-t-3xl bg-surface shadow-float sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-[calc(100%-2rem)] sm:max-w-lg sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl">
            {selectedNode && (
              <NodeDetailModal
                node={selectedNode}
                byId={fullById}
                directReports={fullTree.children.get(selectedNode.id) ?? []}
                totalTeam={fullStats.totalReports.get(selectedNode.id) ?? 0}
                tone={deptToneFor(selectedNode.department || 'No department', deptIndex)}
                onJump={setSelectedNodeId}
              />
            )}
          </RD.Content>
        </RD.Portal>
      </RD.Root>
    </div>
  )
}

/* --------------------------------- Visual Diagram Branch --------------------------------- */

function DiagramBranch({
  node,
  parentDept,
  getVisibleChildren,
  totalReports,
  collapsed,
  onToggle,
  onSelect,
  deptIndex,
  matched,
  fullById,
  depth,
  seen,
}: {
  node: OrgNode
  parentDept: string | null
  getVisibleChildren: (id: string) => OrgNode[]
  totalReports: Map<string, number>
  collapsed: Set<string>
  onToggle: (id: string) => void
  onSelect: (id: string) => void
  deptIndex: Map<string, number>
  matched: Set<string> | null
  fullById: Map<string, OrgNode>
  depth: number
  seen: Set<string>
}) {
  const kids = seen.has(node.id) ? [] : getVisibleChildren(node.id)
  const nextSeen = new Set(seen).add(node.id)
  const isCollapsed = matched ? false : collapsed.has(node.id)
  const showKids = kids.length > 0 && !isCollapsed && depth < 12

  // Smart leaf stacking keeps the overall tree balanced for a single widescreen viewport
  const allKidsAreLeaves = showKids && kids.every((k) => getVisibleChildren(k.id).length === 0)
  const useLeafPod = allKidsAreLeaves && kids.length >= 2

  return (
    <div className="flex flex-col items-center">
      <DiagramCard
        node={node}
        parentDept={parentDept}
        directCount={kids.length}
        totalCount={totalReports.get(node.id) ?? kids.length}
        isCollapsed={isCollapsed}
        onToggle={() => onToggle(node.id)}
        onSelect={() => onSelect(node.id)}
        tone={deptToneFor(node.department || 'No department', deptIndex)}
        isMatch={matched ? matched.has(node.id) : false}
        isDimmed={matched ? !matched.has(node.id) : false}
        fullById={fullById}
      />

      {showKids && (
        <>
          <div className="h-4 w-0.5 bg-primary-200" />
          {useLeafPod ? (
            <LeafTeamPod
              kids={kids}
              parentDept={node.department}
              onSelect={onSelect}
              deptIndex={deptIndex}
              matched={matched}
              fullById={fullById}
            />
          ) : (
            <ul className="flex items-start justify-center">
              {kids.map((k, i) => (
                <li key={k.id} className={cn('relative flex flex-col items-center px-2', kids.length > 1 && 'pt-4')}>
                  {kids.length > 1 && (
                    <>
                      <span
                        aria-hidden
                        className={cn(
                          'pointer-events-none absolute top-0 h-0.5 bg-primary-200',
                          i === 0 ? 'right-0 left-1/2' : i === kids.length - 1 ? 'right-1/2 left-0' : 'inset-x-0',
                        )}
                      />
                      <span
                        aria-hidden
                        className="pointer-events-none absolute top-0 left-1/2 h-4 w-0.5 -translate-x-1/2 bg-primary-200"
                      />
                    </>
                  )}
                  <DiagramBranch
                    node={k}
                    parentDept={node.department}
                    getVisibleChildren={getVisibleChildren}
                    totalReports={totalReports}
                    collapsed={collapsed}
                    onToggle={onToggle}
                    onSelect={onSelect}
                    deptIndex={deptIndex}
                    matched={matched}
                    fullById={fullById}
                    depth={depth + 1}
                    seen={nextSeen}
                  />
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </div>
  )
}

/** Compact connected pod for leaf teams: 1-col (2–4), 2-col (5–9), 3-col (10+) for ideal single-screen proportions. */
function LeafTeamPod({
  kids,
  parentDept,
  onSelect,
  deptIndex,
  matched,
  fullById,
}: {
  kids: OrgNode[]
  parentDept: string
  onSelect: (id: string) => void
  deptIndex: Map<string, number>
  matched: Set<string> | null
  fullById: Map<string, OrgNode>
}) {
  const colsClass = kids.length >= 10 ? 'grid-cols-3' : kids.length >= 5 ? 'grid-cols-2' : 'grid-cols-1'

  return (
    <div className="rounded-2xl border border-primary-200/80 bg-surface/85 p-2 shadow-2xs backdrop-blur-xs">
      <div className={cn('grid gap-1.5', colsClass)}>
        {kids.map((k) => (
          <DiagramCard
            key={k.id}
            node={k}
            parentDept={parentDept}
            directCount={0}
            totalCount={0}
            isCollapsed={false}
            onToggle={() => {}}
            onSelect={() => onSelect(k.id)}
            tone={deptToneFor(k.department || 'No department', deptIndex)}
            isMatch={matched ? matched.has(k.id) : false}
            isDimmed={matched ? !matched.has(k.id) : false}
            fullById={fullById}
            compact
          />
        ))}
      </div>
    </div>
  )
}

function DiagramCard({
  node,
  parentDept,
  directCount,
  totalCount,
  isCollapsed,
  onToggle,
  onSelect,
  tone,
  isMatch,
  isDimmed,
  fullById,
  compact = false,
}: {
  node: OrgNode
  parentDept: string | null
  directCount: number
  totalCount: number
  isCollapsed: boolean
  onToggle: () => void
  onSelect: () => void
  tone: DeptTone
  isMatch: boolean
  isDimmed: boolean
  fullById: Map<string, OrgNode>
  compact?: boolean
}) {
  const isCrossDept = parentDept !== null && node.department && node.department !== parentDept
  const externalManager = !node.managerId && node.manager.trim().length > 0
  const scopedOutManager = node.managerId && parentDept === null ? fullById.get(node.managerId) : null
  const isOnLeave = node.status === 'on_leave'

  return (
    <div className="relative flex flex-col items-center">
      <button
        type="button"
        onClick={onSelect}
        className={cn(
          'group relative overflow-hidden rounded-xl border bg-surface text-left shadow-card transition hover:-translate-y-0.5 hover:border-primary/50 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/35 focus-visible:outline-none',
          compact ? 'w-46' : 'w-52',
          isMatch ? 'border-primary ring-2 ring-primary/30' : 'border-line',
          isDimmed && 'opacity-55 hover:opacity-100',
        )}
      >
        <div className={cn('h-1 w-full', tone.bar)} />

        <div className={cn(compact ? 'px-2.5 py-2' : 'px-2.5 py-2.5')}>
          <div className="flex items-center gap-2">
            <div className="relative shrink-0">
              <NodeAvatar
                node={node}
                className={cn(compact ? 'size-7 text-[10px] ring-2' : 'size-8 text-[11px] ring-2')}
              />
              {isOnLeave && (
                <span
                  title="On leave"
                  className="absolute -right-0.5 -bottom-0.5 size-2.5 rounded-full bg-warning ring-2 ring-surface"
                />
              )}
            </div>

            <div className="min-w-0 flex-1">
              <p className="truncate text-[12px] leading-tight font-bold text-navy transition group-hover:text-primary">
                {node.name}
              </p>
              <p className="mt-0.5 truncate text-[10.5px] leading-tight font-medium text-muted">
                {node.position || 'No position'}
              </p>
            </div>
          </div>

          {(parentDept === null || isCrossDept || node.level || isOnLeave) && (
            <div className="mt-1.5 flex flex-wrap items-center gap-1">
              {(parentDept === null || isCrossDept) && (
                <span className={cn('max-w-full truncate rounded-md px-1.5 py-0.25 text-[9.5px] font-bold', tone.pill)}>
                  {node.department || 'No department'}
                </span>
              )}
              {node.level && (
                <span className="rounded-md bg-bg px-1.5 py-0.25 text-[9.5px] font-semibold text-muted">{node.level}</span>
              )}
              {isOnLeave && (
                <span className="rounded-md bg-warning-50 px-1.5 py-0.25 text-[9.5px] font-bold text-warning">On leave</span>
              )}
            </div>
          )}

          {scopedOutManager && (
            <p className="mt-1 truncate border-t border-line/70 pt-1 text-[10px] text-muted">
              Reports to <span className="font-semibold text-ink">{scopedOutManager.name}</span>
            </p>
          )}
          {externalManager && (
            <p className="mt-1 truncate border-t border-line/70 pt-1 text-[10px] text-warning">
              Reports to {node.manager} (unlinked)
            </p>
          )}
        </div>
      </button>

      {directCount > 0 && (
        <button
          type="button"
          onClick={onToggle}
          aria-expanded={!isCollapsed}
          title={isCollapsed ? 'Expand direct reports' : 'Collapse direct reports'}
          className={cn(
            '-mt-2 z-10 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold tabular-nums shadow-2xs transition',
            isCollapsed
              ? 'border-primary bg-primary text-white hover:bg-primary-600'
              : 'border-primary-200 bg-surface text-primary hover:border-primary hover:bg-primary-50',
          )}
        >
          <span>
            {directCount} direct{totalCount > directCount ? ` · ${totalCount}` : ''}
          </span>
          {isCollapsed ? <ChevronRight className="size-3" /> : <ChevronDown className="size-3" />}
        </button>
      )}
    </div>
  )
}

/* --------------------------------- Directory Tree View --------------------------------- */

function DirectoryView({
  roots,
  getVisibleChildren,
  totalReports,
  collapsed,
  onToggle,
  onSelect,
  deptIndex,
  matched,
  fullById,
}: {
  roots: OrgNode[]
  getVisibleChildren: (id: string) => OrgNode[]
  totalReports: Map<string, number>
  collapsed: Set<string>
  onToggle: (id: string) => void
  onSelect: (id: string) => void
  deptIndex: Map<string, number>
  matched: Set<string> | null
  fullById: Map<string, OrgNode>
}) {
  const depts = [...new Set(roots.map((r) => r.department || 'No department'))].sort()
  return (
    <div className="grid gap-3.5 md:grid-cols-2">
      {depts.map((d) => {
        const deptRoots = roots.filter((r) => (r.department || 'No department') === d)
        const tone = deptToneFor(d, deptIndex)
        const branchHeadcount = deptRoots.reduce((s, r) => s + 1 + (totalReports.get(r.id) ?? 0), 0)
        return (
          <section key={d} className="overflow-hidden rounded-2xl border border-line bg-bg/25">
            <div className={cn('h-1 w-full', tone.bar)} />
            <div className="p-3.5">
              <div className="mb-2.5 flex items-center justify-between gap-2 border-b border-line pb-2">
                <div className="flex min-w-0 items-center gap-2">
                  <span className={cn('size-2.5 shrink-0 rounded-full', tone.dot)} />
                  <h3 className="truncate text-xs font-extrabold tracking-wider text-navy uppercase">{d}</h3>
                </div>
                <span className="shrink-0 rounded-full bg-surface px-2 py-0.5 text-[10.5px] font-bold text-muted tabular-nums">
                  {branchHeadcount} in tree
                </span>
              </div>

              <ul className="space-y-1.5">
                {deptRoots.map((r) => (
                  <DirectoryBranch
                    key={r.id}
                    node={r}
                    parentDept={null}
                    getVisibleChildren={getVisibleChildren}
                    totalReports={totalReports}
                    collapsed={collapsed}
                    onToggle={onToggle}
                    onSelect={onSelect}
                    deptIndex={deptIndex}
                    matched={matched}
                    fullById={fullById}
                    depth={0}
                    seen={new Set()}
                  />
                ))}
              </ul>
            </div>
          </section>
        )
      })}
    </div>
  )
}

function DirectoryBranch({
  node,
  parentDept,
  getVisibleChildren,
  totalReports,
  collapsed,
  onToggle,
  onSelect,
  deptIndex,
  matched,
  fullById,
  depth,
  seen,
}: {
  node: OrgNode
  parentDept: string | null
  getVisibleChildren: (id: string) => OrgNode[]
  totalReports: Map<string, number>
  collapsed: Set<string>
  onToggle: (id: string) => void
  onSelect: (id: string) => void
  deptIndex: Map<string, number>
  matched: Set<string> | null
  fullById: Map<string, OrgNode>
  depth: number
  seen: Set<string>
}) {
  const kids = seen.has(node.id) ? [] : getVisibleChildren(node.id)
  const nextSeen = new Set(seen).add(node.id)
  const isCollapsed = matched ? false : collapsed.has(node.id)
  const showKids = kids.length > 0 && !isCollapsed && depth < 12
  const isMatch = matched ? matched.has(node.id) : false
  const isDimmed = matched ? !matched.has(node.id) : false
  const isCrossDept = parentDept !== null && node.department && node.department !== parentDept
  const tone = deptToneFor(node.department || 'No department', deptIndex)
  const totalCount = totalReports.get(node.id) ?? kids.length
  const scopedOutManager = node.managerId && parentDept === null ? fullById.get(node.managerId) : null

  return (
    <li>
      <div
        className={cn(
          'flex items-center gap-2 rounded-xl border px-2.5 py-2 transition',
          isMatch
            ? 'border-primary bg-primary-50/60 ring-1 ring-primary/30'
            : 'border-line bg-surface hover:border-primary/40',
          isDimmed && 'opacity-55 hover:opacity-100',
        )}
      >
        {kids.length > 0 ? (
          <button
            type="button"
            onClick={() => onToggle(node.id)}
            aria-label={isCollapsed ? `Expand ${node.name}'s team` : `Collapse ${node.name}'s team`}
            className="flex size-6 shrink-0 items-center justify-center rounded-lg text-muted transition hover:bg-primary-50 hover:text-primary"
          >
            {isCollapsed ? <ChevronRight className="size-3.5" /> : <ChevronDown className="size-3.5" />}
          </button>
        ) : (
          <span className="size-6 shrink-0" />
        )}

        <button
          type="button"
          onClick={() => onSelect(node.id)}
          className="flex min-w-0 flex-1 items-center gap-2.5 text-left"
        >
          <NodeAvatar node={node} className="size-8 shrink-0 text-[11px] ring-2" />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5">
              <p className="truncate text-[13px] font-bold text-navy">{node.name}</p>
              {node.status === 'on_leave' && (
                <span className="shrink-0 rounded-md bg-warning-50 px-1.5 py-0.25 text-[9.5px] font-bold text-warning">
                  On leave
                </span>
              )}
              {isCrossDept && (
                <span className={cn('shrink-0 rounded-md px-1.5 py-0.25 text-[9.5px] font-bold', tone.pill)}>
                  {node.department}
                </span>
              )}
            </div>
            <p className="truncate text-[11px] text-muted">
              {node.position}
              {scopedOutManager ? ` · reports to ${scopedOutManager.name}` : ''}
              {!node.managerId && node.manager ? ` · reports to ${node.manager} (unlinked)` : ''}
            </p>
          </div>
          {kids.length > 0 && (
            <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.5 text-[10.5px] font-bold text-primary tabular-nums">
              {kids.length}
              {totalCount > kids.length ? ` / ${totalCount}` : ''}
            </span>
          )}
        </button>
      </div>

      {showKids && (
        <ul className="mt-1.5 ml-5 space-y-1.5 border-l-2 border-primary-100 pl-3">
          {kids.map((k) => (
            <DirectoryBranch
              key={k.id}
              node={k}
              parentDept={node.department}
              getVisibleChildren={getVisibleChildren}
              totalReports={totalReports}
              collapsed={collapsed}
              onToggle={onToggle}
              onSelect={onSelect}
              deptIndex={deptIndex}
              matched={matched}
              fullById={fullById}
              depth={depth + 1}
              seen={nextSeen}
            />
          ))}
        </ul>
      )}
    </li>
  )
}

/* --------------------------------- Node Detail Modal --------------------------------- */

function NodeDetailModal({
  node,
  byId,
  directReports,
  totalTeam,
  tone,
  onJump,
}: {
  node: OrgNode
  byId: Map<string, OrgNode>
  directReports: OrgNode[]
  totalTeam: number
  tone: DeptTone
  onJump: (id: string) => void
}) {
  const chain = useMemo(() => getReportingChain(node.id, byId), [node.id, byId])
  const sortedDirect = useMemo(() => [...directReports].sort((a, b) => a.name.localeCompare(b.name)), [directReports])

  return (
    <>
      <div className={cn('h-1.5 w-full shrink-0', tone.bar)} />
      <div className="flex items-start justify-between gap-3 border-b border-line px-5 py-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <NodeAvatar node={node} className="size-12 shrink-0 text-sm ring-2" />
          <div className="min-w-0">
            <RD.Title className="truncate text-base font-extrabold text-navy">{node.name}</RD.Title>
            <RD.Description className="mt-0.5 truncate text-xs text-muted">
              {node.position || 'No position'}
              {node.employeeNo ? ` · ${node.employeeNo}` : ''}
            </RD.Description>
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              <span className={cn('rounded-full px-2 py-0.5 text-[10.5px] font-bold', tone.pill)}>
                {node.department || 'No department'}
              </span>
              {node.level && (
                <span className="rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-semibold text-muted">{node.level}</span>
              )}
              {node.employmentType && (
                <span className="rounded-full bg-bg px-2 py-0.5 text-[10.5px] font-semibold text-muted">
                  {node.employmentType}
                </span>
              )}
              {node.status === 'on_leave' && (
                <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[10.5px] font-bold text-warning">On leave</span>
              )}
            </div>
          </div>
        </div>

        <RD.Close aria-label="Close" className="rounded-xl p-1.5 text-muted transition hover:bg-bg hover:text-navy">
          <X className="size-5" />
        </RD.Close>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto px-5 py-4 sm:px-6">
        {/* Reporting Chain */}
        <div className="rounded-2xl border border-line bg-bg/40 p-3.5">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Reporting chain</p>
          {chain.length > 0 ? (
            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
              {chain.map((ancestor) => (
                <span key={ancestor.id} className="inline-flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => onJump(ancestor.id)}
                    className="rounded-lg border border-line bg-surface px-2 py-1 font-semibold text-navy transition hover:border-primary/50 hover:text-primary"
                  >
                    {ancestor.name}
                  </button>
                  <ChevronRight className="size-3.5 text-muted" />
                </span>
              ))}
              <span className="rounded-lg bg-primary-50 px-2 py-1 font-bold text-primary">{node.name}</span>
            </div>
          ) : node.manager && !node.managerId ? (
            <p className="mt-1.5 text-xs text-warning">
              Reports to <span className="font-semibold">{node.manager}</span> (not matched to an active employee)
            </p>
          ) : (
            <p className="mt-1.5 text-xs text-muted">Top-level leader — no manager assigned.</p>
          )}
        </div>

        {/* Contact Info */}
        {(node.email || node.phone) && (
          <div className="grid gap-2 sm:grid-cols-2">
            {node.email && (
              <a
                href={`mailto:${node.email}`}
                className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink transition hover:border-primary/45 hover:text-primary"
              >
                <Mail className="size-3.5 shrink-0 text-primary" />
                <span className="truncate">{node.email}</span>
              </a>
            )}
            {node.phone && (
              <a
                href={`tel:${node.phone}`}
                className="flex items-center gap-2 rounded-xl border border-line bg-surface px-3 py-2 text-xs text-ink transition hover:border-primary/45 hover:text-primary"
              >
                <Phone className="size-3.5 shrink-0 text-primary" />
                <span className="truncate">{node.phone}</span>
              </a>
            )}
          </div>
        )}

        {/* Direct Reports */}
        <div>
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">
            Direct reports ({sortedDirect.length}
            {totalTeam > sortedDirect.length ? ` · ${totalTeam} total team` : ''})
          </p>
          {sortedDirect.length > 0 ? (
            <ul className="mt-2 grid gap-1.5 sm:grid-cols-2">
              {sortedDirect.map((rep) => (
                <li key={rep.id}>
                  <button
                    type="button"
                    onClick={() => onJump(rep.id)}
                    className="flex w-full items-center gap-2.5 rounded-xl border border-line bg-surface px-2.5 py-2 text-left transition hover:border-primary/45 hover:bg-primary-50/35"
                  >
                    <NodeAvatar node={rep} className="size-7 shrink-0 text-[10px] ring-2" />
                    <div className="min-w-0">
                      <p className="truncate text-xs font-bold text-navy">{rep.name}</p>
                      <p className="truncate text-[10.5px] text-muted">{rep.position || rep.department}</p>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-xs text-muted">No direct reports.</p>
          )}
        </div>
      </div>

      {/* Footer Link to Full Profile */}
      <div className="flex items-center justify-end border-t border-line bg-bg/40 px-5 py-3 sm:px-6">
        <Link
          to={`/app/employees/${node.id}`}
          className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white shadow-xs transition hover:bg-primary-600"
        >
          <span>Open employee profile</span>
          <ExternalLink className="size-3.5" />
        </Link>
      </div>
    </>
  )
}
