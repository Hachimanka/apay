import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, Search, UserRound, X } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import type { Employee } from '@/services/types'
import { cn } from '@/lib/cn'

/**
 * Searchable employee selector portaled to document.body so it never clips inside modals.
 * Note: Any Radix Dialog hosting this component should ignore `onPointerDownOutside` / `onFocusOutside`
 * when target matches `[data-employee-picker-menu]`.
 */
export function EmployeePicker({
  employees,
  value,
  onChange,
  placeholder = 'Search and select an employee…',
}: {
  employees: Employee[]
  value: string
  onChange: (id: string) => void
  placeholder?: string
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [coords, setCoords] = useState<{ top: number; left: number; width: number; maxListHeight: number } | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const listRef = useRef<HTMLUListElement>(null)

  /*
   * The menu is portaled outside any open dialog, and Radix's scroll lock cancels wheel/touch scrolling outside the
   * dialog — so the list always scrolls itself (default cancelled so it never double-scrolls outside a dialog).
   */
  useEffect(() => {
    const ul = listRef.current
    if (!open || !ul) return
    let lastY = 0
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      ul.scrollTop += e.deltaMode === 1 ? e.deltaY * 16 : e.deltaMode === 2 ? e.deltaY * ul.clientHeight : e.deltaY
    }
    const onTouchStart = (e: TouchEvent) => {
      lastY = e.touches[0]?.clientY ?? 0
    }
    const onTouchMove = (e: TouchEvent) => {
      e.preventDefault()
      const y = e.touches[0]?.clientY ?? lastY
      ul.scrollTop += lastY - y
      lastY = y
    }
    ul.addEventListener('wheel', onWheel, { passive: false })
    ul.addEventListener('touchstart', onTouchStart, { passive: true })
    ul.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => {
      ul.removeEventListener('wheel', onWheel)
      ul.removeEventListener('touchstart', onTouchStart)
      ul.removeEventListener('touchmove', onTouchMove)
    }
  }, [open, coords !== null])

  const selected = useMemo(() => employees.find((e) => e.id === value) ?? null, [employees, value])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return employees
    return employees.filter((e) => `${e.fullName} ${e.employeeNo} ${e.department} ${e.position}`.toLowerCase().includes(q))
  }, [employees, query])

  const updateCoords = () => {
    const el = rootRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const spaceBelow = window.innerHeight - rect.bottom - 16
    // Reserve ~84px for search header + footer inside the popover so the bottom edge is never clipped
    const maxListHeight = Math.max(140, Math.min(260, spaceBelow - 84))
    setCoords({ top: rect.bottom + 6, left: rect.left, width: rect.width, maxListHeight })
  }

  useLayoutEffect(() => {
    if (!open) return
    updateCoords()
  }, [open])

  useEffect(() => {
    if (!open) return
    const frame = requestAnimationFrame(() => inputRef.current?.focus())
    const onPointerDown = (e: MouseEvent) => {
      const target = e.target as Node
      if (rootRef.current?.contains(target) || menuRef.current?.contains(target)) return
      setOpen(false)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation()
        setOpen(false)
      }
    }
    window.addEventListener('resize', updateCoords)
    window.addEventListener('scroll', updateCoords, true)
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('resize', updateCoords)
      window.removeEventListener('scroll', updateCoords, true)
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div ref={rootRef} className="relative">
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex w-full items-center justify-between gap-3 rounded-xl border bg-surface px-3 py-2 text-left transition focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100',
          open ? 'border-primary ring-4 ring-primary-100' : 'border-line hover:border-primary-200',
        )}
      >
        {selected ? (
          <span className="flex min-w-0 items-center gap-2.5">
            <Avatar name={selected.fullName} className="size-8 shrink-0 text-[11px]" />
            <span className="min-w-0">
              <span className="block truncate text-[13px] font-bold text-navy">{selected.fullName}</span>
              <span className="block truncate text-[11px] text-muted">
                {selected.position} · {selected.department} · {selected.employeeNo}
              </span>
            </span>
          </span>
        ) : (
          <span className="flex items-center gap-2.5 py-1 text-sm text-muted/80">
            <span className="flex size-7 items-center justify-center rounded-lg bg-bg text-muted">
              <UserRound className="size-3.5" />
            </span>
            <span>{placeholder}</span>
          </span>
        )}

        <span className="flex shrink-0 items-center gap-1">
          {selected && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Clear employee"
              onClick={(e) => {
                e.stopPropagation()
                onChange('')
                setQuery('')
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.stopPropagation()
                  e.preventDefault()
                  onChange('')
                  setQuery('')
                }
              }}
              className="rounded-lg p-1 text-muted hover:bg-bg hover:text-navy"
            >
              <X className="size-3.5" />
            </span>
          )}
          <ChevronDown className={cn('size-4 text-muted transition-transform duration-200', open && 'rotate-180 text-primary')} />
        </span>
      </button>

      {open &&
        coords &&
        createPortal(
          <div
            ref={menuRef}
            data-employee-picker-menu
            role="listbox"
            style={{ top: coords.top, left: coords.left, width: coords.width }}
            className="pointer-events-auto fixed z-[80] overflow-hidden rounded-2xl border border-line bg-surface shadow-float"
          >
            {/* Sticky search bar inside dropdown */}
            <div className="border-b border-line p-2">
              <div className="relative">
                <Search className="pointer-events-none absolute top-1/2 left-2.5 size-3.5 -translate-y-1/2 text-muted" />
                <input
                  ref={inputRef}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search by name, ID, role or department…"
                  className="h-8.5 w-full rounded-xl border border-line bg-bg pr-7 pl-8 text-xs text-navy placeholder:text-muted/70 focus:border-primary focus:bg-surface focus:outline-none"
                />
                {query && (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="Clear search"
                    className="absolute top-1/2 right-1.5 -translate-y-1/2 rounded-md p-1 text-muted hover:text-navy"
                  >
                    <X className="size-3" />
                  </button>
                )}
              </div>
            </div>

            {/* Scrollable rich employee options */}
            <ul
              ref={listRef}
              style={{ maxHeight: coords.maxListHeight }}
              className="overflow-y-auto p-1.5 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]"
            >
              {filtered.length === 0 ? (
                <li className="px-3 py-6 text-center text-xs text-muted">No employees match “{query}”.</li>
              ) : (
                filtered.map((e) => {
                  const isSelected = e.id === value
                  return (
                    <li key={e.id}>
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => {
                          onChange(e.id)
                          setOpen(false)
                          setQuery('')
                        }}
                        className={cn(
                          'flex w-full items-center justify-between gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors',
                          isSelected ? 'bg-primary-50 text-primary' : 'text-ink hover:bg-primary-50/60',
                        )}
                      >
                        <span className="flex min-w-0 items-center gap-2.5">
                          <Avatar name={e.fullName} className="size-8 shrink-0 text-[11px]" />
                          <span className="min-w-0">
                            <span className={cn('block truncate text-xs font-bold', isSelected ? 'text-primary' : 'text-navy')}>
                              {e.fullName}
                            </span>
                            <span className="block truncate text-[11px] text-muted">
                              {e.position} · {e.department}
                            </span>
                          </span>
                        </span>

                        <span className="flex shrink-0 items-center gap-2">
                          <span className="rounded-md bg-bg px-1.5 py-0.5 text-[10px] font-semibold text-muted tabular-nums">
                            {e.employeeNo}
                          </span>
                          <Check className={cn('size-3.5 text-primary', isSelected ? 'opacity-100' : 'opacity-0')} />
                        </span>
                      </button>
                    </li>
                  )
                })
              )}
            </ul>

            {/* Clean bottom edge footer */}
            <div className="flex items-center justify-between border-t border-line bg-bg/70 px-3 py-1.5 text-[11px] text-muted">
              <span>
                {filtered.length} {filtered.length === 1 ? 'employee' : 'employees'}
              </span>
              <span>Esc to close</span>
            </div>
          </div>,
          document.body,
        )}
    </div>
  )
}
