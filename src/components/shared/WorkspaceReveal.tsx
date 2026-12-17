import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'motion/react'
import { create } from 'zustand'
import { ApayLoader } from '@/components/shared/ApayLoader'
import { MonolithBackdrop } from '@/components/shared/MonolithBackdrop'

type RevealPhase = 'idle' | 'loading' | 'opening'

type WorkspaceRevealState = {
  phase: RevealPhase
  message: string
}

export const useWorkspaceReveal = create<WorkspaceRevealState>(() => ({
  phase: 'idle',
  message: 'Signing you in…',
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
export function startWorkspaceReveal(commitNavigation: () => void) {
  clearRevealTimers()
  void import('@/pages/DashboardPage')
  useWorkspaceReveal.setState({ phase: 'loading', message: 'Signing you in…' })

  const t1 = window.setTimeout(() => {
    useWorkspaceReveal.setState({ message: 'Opening your workspace…' })
  }, 850)

  const t2 = window.setTimeout(() => {
    commitNavigation()
  }, 1550)

  const t3 = window.setTimeout(() => {
    useWorkspaceReveal.setState({ phase: 'opening' })
  }, 1820)

  const t4 = window.setTimeout(() => {
    useWorkspaceReveal.setState({ phase: 'idle' })
  }, 2720)

  revealTimers = [t1, t2, t3, t4]
}

const DIVE_EASE = [0.16, 1, 0.3, 1] as const

export function WorkspaceReveal() {
  const phase = useWorkspaceReveal((s) => s.phase)
  const message = useWorkspaceReveal((s) => s.message)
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
      </motion.div>
    </motion.div>
  )

  return createPortal(overlay, document.body)
}
