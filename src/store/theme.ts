import { flushSync } from 'react-dom'
import { create } from 'zustand'
import { persist } from 'zustand/middleware'

export type Theme = 'light' | 'dark'

export const THEME_COLOR: Record<Theme, string> = { light: '#0F1B3D', dark: '#0a1124' }

type ThemeState = {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggle: () => void
}

const prefersDark = () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches

/** Starts from the OS preference; once the user flips the toggle, their choice is remembered. */
export const useTheme = create<ThemeState>()(
  persist(
    (set) => ({
      theme: prefersDark() ? 'dark' : 'light',
      setTheme: (theme) => set({ theme }),
      toggle: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
    }),
    { name: 'apay-theme' },
  ),
)

/** Put `html.dark` on or off and sync the mobile browser theme-color bar. */
export function applyTheme(theme: Theme, enabled = true) {
  const root = document.documentElement
  const dark = enabled && theme === 'dark'
  root.classList.toggle('dark', dark)
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? THEME_COLOR.dark : THEME_COLOR.light)
}

interface ViewTransitionLike {
  ready: Promise<void>
  finished: Promise<void>
}

type DocumentWithViewTransition = Document & {
  startViewTransition?: (updateCallback: () => void) => ViewTransitionLike
}

/**
 * Switches light/dark mode with a circular reveal expanding from `originEl`
 * (matching FleetWatch). Falls back to an instant switch when View Transitions
 * aren't supported or prefers-reduced-motion is enabled.
 */
export function toggleThemeFromElement(originEl: HTMLElement | null) {
  const { theme, setTheme } = useTheme.getState()
  const next: Theme = theme === 'dark' ? 'light' : 'dark'
  const doc = document as DocumentWithViewTransition
  const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

  if (!doc.startViewTransition || reduceMotion || !originEl) {
    applyTheme(next, true)
    setTheme(next)
    return
  }

  const rect = originEl.getBoundingClientRect()
  const x = rect.left + rect.width / 2
  const y = rect.top + rect.height / 2
  const maxRadius = Math.hypot(Math.max(x, window.innerWidth - x), Math.max(y, window.innerHeight - y))

  const transition = doc.startViewTransition(() => {
    applyTheme(next, true)
    flushSync(() => setTheme(next))
  })

  transition.ready
    .then(() => {
      document.documentElement.animate(
        {
          clipPath: [`circle(0px at ${x}px ${y}px)`, `circle(${maxRadius}px at ${x}px ${y}px)`],
        },
        {
          duration: 520,
          easing: 'cubic-bezier(0.22, 1, 0.36, 1)',
          pseudoElement: '::view-transition-new(root)',
        },
      )
    })
    .catch(() => {
      /* transition skipped or interrupted */
    })
}
