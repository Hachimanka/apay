import { useEffect, useState } from 'react'
import { Link, useLocation, useOutlet } from 'react-router-dom'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { ArrowLeft, Moon, Sun } from 'lucide-react'
import { LogoMark } from '@/components/brand/Logo'
import { MonolithBackdrop } from '@/components/shared/MonolithBackdrop'
import { applyTheme, toggleThemeFromElement, useTheme } from '@/store/theme'

const SLIDE_TRANSITION = { duration: 0.62, ease: [0.22, 1, 0.36, 1] as const }
const OPEN_TRANSITION = { duration: 0.78, ease: [0.16, 1, 0.3, 1] as const }

function useIsDesktop() {
  const [desktop, setDesktop] = useState(() => (typeof window !== 'undefined' ? window.matchMedia('(min-width: 1024px)').matches : true))
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 1024px)')
    const onChange = (e: MediaQueryListEvent) => setDesktop(e.matches)
    setDesktop(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return desktop
}

/**
 * Persistent floating two-panel auth shell shared by /login, /forgot-password and /reset-password.
 * Because this layout stays mounted across auth routes, switching between Sign In and
 * Forgot/Reset Password smoothly slides the white form panel from right → left while
 * the dark showcase panel glides from left → right (and reverses when going back).
 */
export function AuthShell({ ready = true }: { ready?: boolean }) {
  const theme = useTheme((s) => s.theme)
  const dark = theme === 'dark'
  const reduce = useReducedMotion()
  const isDesktop = useIsDesktop()
  const { pathname } = useLocation()
  const outlet = useOutlet()

  const isRecovery = pathname === '/forgot-password' || pathname === '/reset-password'

  useEffect(() => {
    applyTheme(theme, true)
  }, [theme])

  const openClip = isDesktop ? 'inset(0% 0% 0% 0% round 28px)' : 'inset(0% 0% 0% 0% round 24px)'
  const closedClip = isDesktop ? 'inset(8% 50% 8% 50% round 28px)' : 'inset(8% 50% 8% 50% round 24px)'

  return (
    <div className="relative flex h-dvh w-full items-center justify-center overflow-hidden bg-bg p-3 text-ink transition-colors duration-200 sm:p-6 lg:p-8">
      <MonolithBackdrop />

      {/* Centered frame: shadow blooms outward from the middle in sync with the card opening */}
      <div className="relative z-10 h-full max-h-[540px] w-full max-w-[390px] lg:max-w-[860px]">
        <motion.div
          aria-hidden
          initial={reduce ? false : { scaleX: 0.04, scaleY: 0.88, opacity: 0 }}
          animate={ready ? { scaleX: 1, scaleY: 1, opacity: 1 } : { scaleX: 0.04, scaleY: 0.88, opacity: 0 }}
          transition={reduce ? { duration: 0 } : OPEN_TRANSITION}
          className="pointer-events-none absolute inset-0 origin-center rounded-[24px] shadow-[0_32px_90px_-24px_rgb(15_27_61/0.28),0_4px_16px_-4px_rgb(15_27_61/0.08)] lg:rounded-[28px] dark:shadow-[0_36px_96px_-20px_rgb(0_0_0/0.8)]"
        />

        {/* Persistent floating rounded two-panel shell — opens from the vertical center line & expands */}
        <motion.div
          initial={reduce ? false : { clipPath: closedClip, scale: 0.94, opacity: 0.25 }}
          animate={ready ? { clipPath: openClip, scale: 1, opacity: 1 } : { clipPath: closedClip, scale: 0.94, opacity: 0.25 }}
          transition={reduce ? { duration: 0 } : OPEN_TRANSITION}
          className="relative h-full w-full overflow-hidden rounded-[24px] bg-[#0d1322] ring-1 ring-black/6 will-change-transform lg:rounded-[28px] dark:bg-[#070c18] dark:ring-white/10"
        >
        {/* Sliding dark showcase panel (desktop): Left on /login, slides to Right on /forgot-password & /reset-password */}
        <motion.div
          initial={false}
          animate={{ x: isRecovery ? '100%' : '0%' }}
          transition={reduce ? { duration: 0 } : SLIDE_TRANSITION}
          className="absolute inset-y-0 left-0 hidden w-1/2 will-change-transform lg:flex"
        >
          <ShowcasePanel isRecovery={isRecovery} />
        </motion.div>

        {/* Sliding rounded white/surface form panel: Right on /login, slides to Left on /forgot-password & /reset-password */}
        <motion.div
          initial={false}
          animate={{ x: isDesktop ? (isRecovery ? '0%' : '100%') : '0%' }}
          transition={reduce ? { duration: 0 } : SLIDE_TRANSITION}
          className="relative z-10 flex h-full min-h-0 w-full flex-col justify-between rounded-[24px] bg-surface px-6 py-5 will-change-transform sm:px-8 sm:py-6 lg:absolute lg:inset-y-0 lg:left-0 lg:w-1/2 lg:rounded-[26px] lg:px-10 lg:py-6"
        >
          {/* Top bar: APAY logo left, Back to sign in (when recovering) + Theme toggle right */}
          <header className="flex items-center justify-between gap-3">
            <div className="inline-flex items-center gap-2">
              <LogoMark animate className="size-7 sm:size-8" />
              <span className="text-lg font-extrabold tracking-tight text-brand sm:text-xl">Pay</span>
            </div>

            <div className="flex items-center gap-2.5">
              {isRecovery && (
                <Link
                  to="/login"
                  className="group inline-flex items-center gap-1.5 text-xs font-semibold text-muted transition-colors hover:text-primary"
                >
                  <ArrowLeft className="size-3.5 transition-transform duration-200 group-hover:-translate-x-0.5" />
                  Back to sign in
                </Link>
              )}
              <button
                type="button"
                onClick={(e) => toggleThemeFromElement(e.currentTarget)}
                aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
                className="inline-flex items-center gap-1.5 rounded-full px-2.5 py-1.5 text-xs font-medium text-muted transition-colors hover:bg-bg hover:text-navy focus:outline-none focus-visible:ring-4 focus-visible:ring-primary-100"
              >
                {dark ? <Sun className="size-3.5 text-amber-400" aria-hidden /> : <Moon className="size-3.5" aria-hidden />}
                <span>{dark ? 'Light' : 'Dark'}</span>
              </button>
            </div>
          </header>

          {/* Animated inner form route slot */}
          <main className="mx-auto my-auto w-full max-w-[300px] py-2">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={pathname}
                initial={reduce ? false : { opacity: 0, x: isRecovery ? -16 : 16 }}
                animate={{ opacity: 1, x: 0 }}
                exit={reduce ? undefined : { opacity: 0, x: isRecovery ? 16 : -16 }}
                transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              >
                {outlet}
              </motion.div>
            </AnimatePresence>
          </main>

          {/* Quiet minimalist footer */}
          <footer className="flex items-center justify-between text-[11px] text-muted/80">
            <span>© {new Date().getFullYear()} Aznar Inc.</span>
            <div className="flex items-center gap-4">
              <span>HR Portal</span>
              <span>PH Statutory</span>
            </div>
          </footer>
        </motion.div>
        </motion.div>
      </div>
    </div>
  )
}

/** Left/Right dark showcase panel: adapts copy smoothly between Sign In and Password Recovery. */
function ShowcasePanel({ isRecovery }: { isRecovery: boolean }) {
  const bars = [
    { d: 'Mon', h: 38, hi: false },
    { d: 'Tue', h: 56, hi: true },
    { d: 'Wed', h: 48, hi: false },
    { d: 'Thu', h: 74, hi: true },
    { d: 'Fri', h: 86, hi: true },
    { d: 'Sat', h: 62, hi: false },
    { d: 'Sun', h: 44, hi: false },
  ]

  return (
    <div className="relative flex h-full w-full flex-col items-center justify-between overflow-hidden px-8 pt-6 pb-0 text-white select-none">
      {/* Whisper-quiet ambient top vignette */}
      <div
        aria-hidden
        className="pointer-events-none absolute -top-24 left-1/2 size-96 -translate-x-1/2 rounded-full bg-[radial-gradient(circle,rgba(21,87,224,0.22)_0%,transparent_70%)] blur-2xl"
      />

      {/* Minimal top caption */}
      <p className="relative z-10 text-center text-[11.5px] font-normal tracking-wide text-white/45">
        {isRecovery ? 'Secure account recovery — one-time encrypted link.' : 'Payroll made simple — built for every Aznar cut-off.'}
      </p>

      {/* Clean bold 2-line display heading */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={isRecovery ? 'recovery' : 'signin'}
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -8 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="relative z-10 mt-4 text-center"
        >
          <h2 className="text-[clamp(1.75rem,3.6dvh,2.25rem)] leading-[1.08] font-semibold tracking-[-0.03em] text-white">
            {isRecovery ? (
              <>
                Recover
                <br />
                your access
              </>
            ) : (
              <>
                Manage
                <br />
                your payroll
              </>
            )}
          </h2>
        </motion.div>
      </AnimatePresence>

      {/* Sleek rising angled device preview cropped cleanly at bottom edge */}
      <motion.div
        animate={{ rotate: isRecovery ? 9 : -9 }}
        transition={SLIDE_TRANSITION}
        className="relative z-10 mt-4 w-[204px] translate-y-4 transition-transform duration-500 hover:translate-y-2"
      >
        <div className="rounded-[28px] border-[4px] border-[#1f2940] bg-[#0b101d] p-2.5 shadow-[0_30px_70px_-10px_rgba(0,0,0,0.85)]">
          {/* Dynamic island pill */}
          <div className="mx-auto mb-2 h-3 w-14 rounded-full bg-[#04070e]" />

          {/* Light summary card inside phone */}
          <div className="rounded-[17px] bg-white px-3 pt-2.5 pb-2.5 text-[#0f1b3d]">
            <div className="flex items-center justify-between text-[8.5px] font-medium text-[#6b7a99]">
              <span>Cut-off · Dec 11–25</span>
              <span className="font-bold text-[#16a34a]">● Ready</span>
            </div>
            <div className="mt-0.5 text-[18px] leading-tight font-bold tracking-tight">₱492,815</div>

            {/* Minimal bar chart */}
            <div className="mt-2.5 flex h-[50px] items-end justify-between gap-1">
              {bars.map((b) => (
                <div key={b.d} className="flex flex-1 flex-col items-center gap-0.5">
                  <div className="flex h-[40px] w-full items-end rounded-[4px] bg-[#eef3fd] p-[1.5px]">
                    <div
                      className={
                        b.hi
                          ? 'w-full rounded-[4px] bg-gradient-to-t from-[#1557e0] to-[#38bdf8]'
                          : 'w-full rounded-[4px] bg-[#bcd0f7]'
                      }
                      style={{ height: `${b.h}%` }}
                    />
                  </div>
                  <span className="text-[7px] font-semibold text-[#8b97b5]">{b.d}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Dark lower statutory mini-tiles */}
          <div className="mt-2.5 px-1 pb-2">
            <p className="text-[9px] font-medium text-white/45">Statutory</p>
            <div className="mt-2 grid grid-cols-3 gap-1.5">
              {[
                ['SSS', '₱24.8k'],
                ['PhilH', '₱18.2k'],
                ['BIR', '₱41.6k'],
              ].map(([label, val]) => (
                <div key={label} className="rounded-xl border border-white/8 bg-white/[0.04] px-2 py-2.5">
                  <div className="text-[8px] text-white/45">{label}</div>
                  <div className="mt-1 text-[10px] font-semibold text-white/90">{val}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      </motion.div>

      {/* Subtle corner emblem */}
      <div className={`pointer-events-none absolute bottom-5 z-10 opacity-45 ${isRecovery ? 'left-5' : 'right-5'}`}>
        <LogoMark className="size-5" />
      </div>
    </div>
  )
}
