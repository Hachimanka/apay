import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import { getCompanyMeta, isCompany, type Company } from '@/lib/companies'

type CompanyState = {
  /** The company APAY is working in; null until one is picked after sign-in */
  company: Company | null
  setCompany: (company: Company) => void
  clear: () => void
}

/**
 * The active company. Kept across page reloads, but cleared on every sign-in and sign-out so the company picker
 * always comes first after logging in. Every API call sends it (X-Company) and the server checks access.
 */
export const useCompany = create<CompanyState>()(
  persist(
    (set) => ({
      company: null,
      setCompany: (company) => set({ company }),
      clear: () => set({ company: null }),
    }),
    {
      name: 'apay-company',
      merge: (persisted, current) => {
        const saved = (persisted as Partial<CompanyState> | undefined)?.company
        return { ...current, company: isCompany(saved) ? saved : null }
      },
    },
  ),
)

/** The last company each person opened (pre-selected on the picker, never opened automatically) */
const LAST_KEY = 'apay-last-company'
export function rememberLastCompany(userId: string, company: Company) {
  try {
    const all = JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') as Record<string, string>
    localStorage.setItem(LAST_KEY, JSON.stringify({ ...all, [userId]: company }))
  } catch {
    // Storage unavailable: nothing to remember
  }
}
export function lastCompanyOf(userId: string | undefined): Company | null {
  if (!userId) return null
  try {
    const v = (JSON.parse(localStorage.getItem(LAST_KEY) ?? '{}') as Record<string, string>)[userId]
    return isCompany(v) ? v : null
  } catch {
    return null
  }
}

/** Put the company theme on <html> (index.css swaps the primary/brand colors); no company = default APAY blue. */
export function applyCompanyTheme(company: Company | null) {
  const root = document.documentElement
  if (company) {
    const meta = getCompanyMeta(company)
    root.dataset.company = meta.code
    root.dataset.companyTheme = meta.theme
  } else {
    delete root.dataset.company
    delete root.dataset.companyTheme
  }
}
