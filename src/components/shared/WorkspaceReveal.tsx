import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'motion/react'
import { create } from 'zustand'
import { ApayLoader } from '@/components/shared/ApayLoader'
import { MonolithBackdrop } from '@/components/shared/MonolithBackdrop'
import { companyMeta, type Company } from '@/lib/companies'
import { applyCompanyTheme } from '@/store/company'

type RevealPhase = 'idle' | 'loading' | 'opening'

type WorkspaceRevealState = {
  phase: RevealPhase
  message: string
  /** Opening or switching to a company: its name is shown under the logo, in its color */
  company: Company | null
}

export const useWorkspaceReveal = create<WorkspaceRevealState>(() => ({
  phase: 'idle',
  message: 'Signing you in…',
  company: null,
}))

let revealTimers: number[] = []

function clearRevealTimers() {
  revealTimers.forEach(clearTimeout)
  revealTimers = []
}

/**
 * Orchestrates the 3D Spatial Dive sign-in transition across /login -> /app:
 * 1. Covers viewport with the continuous APAY Monolith loading screen while preloading Dashboard.
 * 2. Commits session & navigates to /app underneath while covered.
 * 3. Zooms the loader and APAY logo forward past the camera with soft depth blur as the
 *    live Dashboard glides forward into focus.
 */
export function startWorkspaceReveal(
  commitNavigation: () => void,
  opts: { messages?: [string, string]; preload?: () => unknown; company?: Company | null } = {},
) {
  clearRevealTimers()
  const [first, second] = opts.messages ?? ['Signing you in…', 'Opening your workspace…']
  void (opts.preload ?? (() => import('@/pages/DashboardPage')))()
  useWorkspaceReveal.setState({ phase: 'loading', message: first, company: opts.company ?? null })

  const t1 = window.setTimeout(() => {
    useWorkspaceReveal.setState({ message: second })
  }, 850)

  const t2 = window.setTimeout(() => {
    commitNavigation()
  }, 1550)

  const t3 = window.setTimeout(() => {
    useWorkspaceReveal.setState({ phase: 'opening' })
  }, 1820)

  const t4 = window.setTimeout(() => {
    useWorkspaceReveal.setState({ phase: 'idle', company: null })
  }, 2720)

  revealTimers = [t1, t2, t3, t4]
}

/**
 * The company loading screen: after choosing a company on the picker, and whenever HR switches company. The screen
 * takes the new company's color right away (under the cover), clears the previous company's cached data, then opens
 * that company's dashboard.
 */
export function startCompanyReveal(company: Company, mode: 'open' | 'switch', commit: () => void) {
  const { name } = companyMeta[company]
  startWorkspaceReveal(commit, {
    company,
    messages: mode === 'open' ? [`Opening ${name}…`, 'Loading your employees and payroll…'] : [`Switching to ${name}…`, 'Loading its employees and payroll…'],
  })
  // Recolor once the cover is up (it fades in over ~0.2s), so the old screen never flashes in the new color
  revealTimers.push(window.setTimeout(() => applyCompanyTheme(company), 200))
}

const DIVE_EASE = [0.16, 1, 0.3, 1] as const

export function WorkspaceReveal() {
  const phase = useWorkspaceReveal((s) => s.phase)
  const message = useWorkspaceReveal((s) => s.message)
  const company = useWorkspaceReveal((s) => s.company)
  const reduce = useReducedMotion()

  if (phase === 'idle' || typeof document === 'undefined') return null

  const opening = phase === 'opening'

  const overlay = (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={message}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.22, ease: 'easeOut' }}
      className={opening ? 'pointer-events-none fixed inset-0 z-[110] overflow-hidden select-none' : 'fixed inset-0 z-[110] overflow-hidden select-none'}
    >
      {/* 3D Spatial Dive plane: zooms forward past the camera with silky depth blur */}
      <motion.div
        initial={{ scale: 1, opacity: 1, filter: 'blur(0px)' }}
        animate={
          opening
            ? reduce
              ? { opacity: 0 }
              : { scale: 1.42, opacity: 0, filter: 'blur(18px)' }
            : { scale: 1, opacity: 1, filter: 'blur(0px)' }
        }
        transition={reduce ? { duration: 0.18 } : { duration: 0.85, ease: DIVE_EASE }}
        className="relative flex h-full w-full items-center justify-center overflow-hidden bg-bg will-change-transform"
      >
        <MonolithBackdrop className="pointer-events-none absolute inset-0 overflow-hidden select-none" />

        {/* APAY logo accelerates slightly further forward for parallax depth */}
        <motion.div
          initial={{ scale: 1, opacity: 1 }}
          animate={opening ? (reduce ? { opacity: 0 } : { scale: 1.55, opacity: 0 }) : { scale: 1, opacity: 1 }}
          transition={reduce ? { duration: 0.15 } : { duration: 0.68, ease: DIVE_EASE }}
          className="relative z-10 flex items-center justify-center will-change-transform"
        >
          <ApayLoader size="lg" message={message} className="!static !bg-transparent" hideBackdrop />
        </motion.div>

        {company && (
          <motion.div
            initial={{ opacity: 0, y: 8 }}
            animate={opening ? { opacity: 0, y: -6 } : { opacity: 1, y: 0 }}
            transition={{ duration: opening ? 0.3 : 0.45, delay: opening ? 0 : 0.15, ease: DIVE_EASE }}
            className="absolute inset-x-0 top-1/2 z-10 mt-20 flex flex-col items-center gap-2 px-6 text-center"
          >
            <span className="inline-flex items-center gap-2 rounded-full bg-primary-50 px-3 py-1 text-[11px] font-bold tracking-wider text-primary uppercase ring-1 ring-primary-100">
              <span className="size-1.5 rounded-full bg-primary" />
              {company}
            </span>
            <p className="text-base font-semibold text-navy sm:text-lg">{companyMeta[company].name}</p>
            <p className="text-xs text-muted" aria-hidden>
              {message}
            </p>
          </motion.div>
        )}
      </motion.div>
    </motion.div>
  )

  return createPortal(overlay, document.body)
}
