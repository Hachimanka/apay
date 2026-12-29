import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import type { Session } from '@/services/types'
import { useCompany } from './company'

type AuthState = {
  session: Session | null
  setSession: (session: Session) => void
  /** Access rights can change while signed in (HR edits them in Settings) */
  setPermissions: (permissions: NonNullable<Session['user']['permissions']>, companies?: NonNullable<Session['user']['companies']>) => void
  logout: () => void
}

export const useAuth = create<AuthState>()(
  persist(
    (set) => ({
      session: null,
      // A new sign-in always starts at the company picker
      setSession: (session) => {
        useCompany.getState().clear()
        set({ session })
      },
      setPermissions: (permissions, companies) =>
        set((s) => (s.session ? { session: { ...s.session, user: { ...s.session.user, permissions, ...(companies ? { companies } : {}) } } } : s)),
      logout: () => {
        useCompany.getState().clear()
        set({ session: null })
      },
    }),
    {
      name: 'apay-auth',
      // Non-HR sessions saved before access rights existed carry no permission list; drop them so they sign in again
      merge: (persisted, current) => {
        const saved = (persisted as Partial<AuthState> | undefined)?.session
        return { ...current, session: saved && (saved.user.role === 'hr' || Array.isArray(saved.user.permissions)) ? saved : null }
      },
    },
  ),
)
