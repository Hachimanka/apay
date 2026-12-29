import { ChevronLeft, ChevronRight } from 'lucide-react'
import { cn } from '@/lib/cn'

type Props = {
  /** Zero-indexed active page */
  page: number
  /** Items per page (e.g. 20) */
  pageSize: number
  /** Total filtered item count */
  totalItems: number
  onPageChange: (nextPage: number) => void
  className?: string
}

/**
 * Minimal centered pagination matching the Employees directory:
 * Prev + numbered page pills (active blue glow) + Next, with "Showing X–Y of Z" centered underneath.
 */
export function Pagination({ page, pageSize, totalItems, onPageChange, className }: Props) {
  const totalPages = Math.max(1, Math.ceil(totalItems / pageSize))
  if (totalItems === 0 || totalPages <= 1) return null

  const safePage = Math.min(Math.max(0, page), totalPages - 1)
  const start = safePage * pageSize + 1
  const end = Math.min((safePage + 1) * pageSize, totalItems)

  return (
    <nav aria-label="Pagination" className={cn('mt-auto flex flex-col items-center gap-2 pt-4', className)}>
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          onClick={() => onPageChange(Math.max(0, safePage - 1))}
          disabled={safePage === 0}
          className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy shadow-2xs transition hover:border-primary-200 hover:bg-primary-50 hover:text-primary disabled:pointer-events-none disabled:opacity-40"
          aria-label="Previous page"
        >
          <ChevronLeft className="size-3.5" />
          <span>Prev</span>
        </button>

        <div className="flex items-center gap-1">
          {getPageNumbers(safePage, totalPages).map((item, idx) =>
            item === 'ellipsis' ? (
              <span key={`e-${idx}`} className="px-1 text-xs text-muted">
                …
              </span>
            ) : (
              <button
                key={item}
                type="button"
                onClick={() => onPageChange(item)}
                aria-current={item === safePage ? 'page' : undefined}
                className={cn(
                  'inline-flex size-8.5 items-center justify-center rounded-xl text-xs font-semibold tabular-nums transition',
                  item === safePage
                    ? 'bg-primary text-white shadow-[0_6px_14px_-6px_color-mix(in_srgb,var(--color-primary)_65%,transparent)]'
                    : 'border border-transparent text-ink hover:border-primary-200 hover:bg-surface hover:text-primary',
                )}
              >
                {item + 1}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          onClick={() => onPageChange(Math.min(totalPages - 1, safePage + 1))}
          disabled={safePage >= totalPages - 1}
          className="inline-flex h-8.5 items-center gap-1 rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy shadow-2xs transition hover:border-primary-200 hover:bg-primary-50 hover:text-primary disabled:pointer-events-none disabled:opacity-40"
          aria-label="Next page"
        >
          <span>Next</span>
          <ChevronRight className="size-3.5" />
        </button>
      </div>

      <p className="text-[11.5px] text-muted tabular-nums">
        Showing{' '}
        <strong className="font-semibold text-navy">
          {start}–{end}
        </strong>{' '}
        of <strong className="font-semibold text-navy">{totalItems}</strong>
      </p>
    </nav>
  )
}

function getPageNumbers(current: number, total: number): (number | 'ellipsis')[] {
  if (total <= 5) return Array.from({ length: total }, (_, i) => i)
  const pages: (number | 'ellipsis')[] = [0]
  const start = Math.max(1, current - 1)
  const end = Math.min(total - 2, current + 1)
  if (start > 1) pages.push('ellipsis')
  for (let i = start; i <= end; i++) pages.push(i)
  if (end < total - 2) pages.push('ellipsis')
  pages.push(total - 1)
  return pages
}
