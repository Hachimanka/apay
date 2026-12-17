import { useId } from 'react'
import { createPortal } from 'react-dom'
import { motion, useReducedMotion } from 'motion/react'
import { MonolithBackdrop } from '@/components/shared/MonolithBackdrop'
import { cn } from '@/lib/cn'

type ApayLoaderProps = {
  /** Accessible label for screen readers (not displayed visually). */
  message?: string
  /** Kept for compatibility; loader always covers the full viewport cleanly. */
  fullscreen?: boolean
  /** Visual scale of the animated brand mark. */
  size?: 'sm' | 'md' | 'lg'
  /** Play one complete draw + fill sequence and hold at full color (ideal for timed sign-in / sign-out / boot transitions). */
  once?: boolean
  /** Override animation duration in seconds (defaults to 1.2s when `once` is true, 1.75s when looping). */
  duration?: number
  /** Start fully opaque on frame 1 (prevents underlying page flash on boot/refresh). */
  immediate?: boolean
  /** Omit the built-in MonolithBackdrop when hosted inside an outer Monolith surface (e.g. WorkspaceReveal). */
  hideBackdrop?: boolean
  className?: string
}

const SIZE_MAP = {
  sm: { width: 118, height: 49 },
  md: { width: 148, height: 62 },
  lg: { width: 174, height: 73 },
}

// Precisely balanced inside viewBox="0 0 172 72": emblem x=[6..62], "Pay" x=[70..166] -> exact visual center x=86
const LETTERS = [
  { char: 'P', x: 70, delay: 0.08 },
  { char: 'a', x: 103, delay: 0.16 },
  { char: 'y', x: 135, delay: 0.24 },
] as const

const ONCE_DURATION = 1.2
const LOOP_DURATION = 1.75

/**
 * Branded APAY loading overlay:
 * - Default (in-app): covers ONLY the main content pane (keeps sidebar & topbar visible).
 * - fullscreen={true}: covers the entire viewport via portal (for sign-in / sign-out / app boot).
 * No text displayed; dead-center Aznar emblem + "Pay" in exact logo brand color.
 */
export function ApayLoader({
  message = 'Loading APAY',
  fullscreen = false,
  size = fullscreen ? 'lg' : 'md',
  once = false,
  duration: durationProp,
  immediate = false,
  hideBackdrop = false,
  className,
}: ApayLoaderProps) {
  const uid = useId().replace(/:/g, '')
  const reduce = useReducedMotion()
  const dims = SIZE_MAP[size]

  const ringGradId = `apay-ring-${uid}`
  const markClipId = `apay-mark-clip-${uid}`
  const waveClipId = `apay-wave-clip-${uid}`
  const fillClipId = `apay-fill-clip-${uid}`

  const duration = durationProp ?? (once ? ONCE_DURATION : LOOP_DURATION)
  const scale = once ? duration / ONCE_DURATION : 1
  const repeat = once ? 0 : Infinity

  const overlay = (
    <motion.div
      role="status"
      aria-live="polite"
      aria-label={message}
      initial={immediate ? false : { opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.3, ease: 'easeOut' }}
      className={cn(
        'flex items-center justify-center overflow-hidden select-none',
        fullscreen ? 'fixed inset-0 z-[100] bg-bg' : 'absolute inset-0 z-30 bg-bg',
        className,
      )}
    >
      {!hideBackdrop && <MonolithBackdrop className="pointer-events-none absolute inset-0 overflow-hidden select-none" />}
      <div className="relative z-10 flex items-center justify-center">
        {/* Subtle ambient glow in exact logo brand color */}
        <motion.div
          aria-hidden
          animate={reduce ? undefined : once ? { opacity: [0.14, 0.34] } : { opacity: [0.14, 0.34, 0.14], scale: [0.95, 1.05, 0.95] }}
          transition={{ duration, repeat, ease: 'easeInOut' }}
          className="pointer-events-none absolute -inset-6 rounded-full bg-brand/15 blur-2xl"
        />

        <svg
          width={dims.width}
          height={dims.height}
          viewBox="0 0 172 72"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className="relative block overflow-visible"
          aria-hidden
        >
          <defs>
            {/* Matches the Aznar logo palette (#024c8d upper circle & #2678c4 lower waves) */}
            <linearGradient id={ringGradId} x1="0%" y1="100%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="var(--color-brand)" />
              <stop offset="65%" stopColor="var(--color-brand)" />
              <stop offset="100%" stopColor="#2678c4" />
            </linearGradient>

            {/* Circular clip for the Aznar "A" emblem */}
            <clipPath id={markClipId}>
              <circle cx="34" cy="36" r="24.5" />
            </clipPath>

            {/* Rising wave reveal clip inside the emblem */}
            <clipPath id={waveClipId}>
              {reduce ? (
                <rect x="9.5" y="11.5" width="49" height="49" />
              ) : (
                <motion.rect
                  x="9.5"
                  width="49"
                  height="49"
                  initial={{ y: 60.5 }}
                  animate={once ? { y: 11.5 } : { y: [60.5, 11.5, 11.5, 60.5] }}
                  transition={{
                    duration: once ? 0.65 * scale : duration,
                    times: once ? undefined : [0, 0.36, 0.86, 1],
                    repeat,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              )}
            </clipPath>

            {/* Left-to-right fill sweep for the "Pay" wordmark */}
            <clipPath id={fillClipId}>
              {reduce ? (
                <rect x="64" y="0" width="112" height="72" />
              ) : (
                <motion.rect
                  x="64"
                  y="0"
                  height="72"
                  initial={{ width: 0 }}
                  animate={once ? { width: [0, 0, 112] } : { width: [0, 0, 112, 112, 0] }}
                  transition={{
                    duration: once ? 1.08 * scale : duration,
                    times: once ? [0, 0.4, 1] : [0, 0.32, 0.64, 0.88, 1],
                    repeat,
                    ease: [0.22, 1, 0.36, 1],
                  }}
                />
              )}
            </clipPath>
          </defs>

          {/* Subtle ghost base of the emblem */}
          <g clipPath={`url(#${markClipId})`} opacity="0.16">
            <image href="/apay-mark.png" x="9.5" y="11.5" width="49" height="49" preserveAspectRatio="xMidYMid slice" />
          </g>

          {/* Rising full-color Aznar emblem */}
          <g clipPath={`url(#${markClipId})`}>
            <g clipPath={`url(#${waveClipId})`}>
              <image href="/apay-mark.png" x="9.5" y="11.5" width="49" height="49" preserveAspectRatio="xMidYMid slice" />
            </g>
          </g>

          {/* Animated stroke ring tracing around the emblem */}
          <motion.circle
            cx="34"
            cy="36"
            r="27.5"
            stroke={`url(#${ringGradId})`}
            strokeWidth="2.4"
            strokeLinecap="round"
            transform="rotate(-90 34 36)"
            initial={{ pathLength: reduce ? 1 : 0, opacity: reduce ? 1 : 0.45 }}
            animate={
              reduce
                ? undefined
                : once
                  ? { pathLength: 1, opacity: 1 }
                  : { pathLength: [0, 1, 1, 0], opacity: [0.45, 1, 1, 0.3] }
            }
            transition={{
              duration: once ? 0.72 * scale : duration,
              times: once ? undefined : [0, 0.4, 0.86, 1],
              repeat,
              ease: [0.22, 1, 0.36, 1],
            }}
          />

          {/* Layer 1: Staggered SVG outline draw for "P", "a", "y" in exact logo brand color */}
          {LETTERS.map(({ char, x, delay }) => (
            <motion.text
              key={`stroke-${char}`}
              x={x}
              y="52"
              fontFamily="var(--font-sans)"
              fontWeight="800"
              fontSize="48"
              letterSpacing="-1.5"
              fill="none"
              stroke="var(--color-brand)"
              strokeWidth="1.9"
              strokeLinejoin="round"
              strokeDasharray="240"
              initial={{ strokeDashoffset: reduce ? 0 : 240, opacity: reduce ? 0.25 : 1 }}
              animate={
                reduce
                  ? undefined
                  : once
                    ? { strokeDashoffset: 0, opacity: 1 }
                    : { strokeDashoffset: [240, 0, 0, 240], opacity: [0.3, 1, 0.9, 0.2] }
              }
              transition={{
                duration: once ? 0.65 * scale : duration,
                delay: delay * scale,
                times: once ? undefined : [0, 0.34, 0.84, 1],
                repeat,
                ease: [0.22, 1, 0.36, 1],
              }}
            >
              {char}
            </motion.text>
          ))}

          {/* Layer 2: Smooth left-to-right fill sweep in exact logo brand color */}
          <g clipPath={`url(#${fillClipId})`}>
            {LETTERS.map(({ char, x }) => (
              <text
                key={`fill-${char}`}
                x={x}
                y="52"
                fontFamily="var(--font-sans)"
                fontWeight="800"
                fontSize="48"
                letterSpacing="-1.5"
                fill="var(--color-brand)"
              >
                {char}
              </text>
            ))}
          </g>
        </svg>
      </div>
    </motion.div>
  )

  if (fullscreen && typeof document !== 'undefined') {
    return createPortal(overlay, document.body)
  }
  return overlay
}
