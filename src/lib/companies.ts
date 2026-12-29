/**
 * Dynamic company registry & themes. APAY starts with ASC, EBASCO and TSTI and dynamically syncs any
 * additional companies configured by HR from `/apay/companies`.
 */
export type Company = string

export const companyThemes = ['blue', 'emerald', 'orange', 'violet', 'rose', 'teal', 'amber', 'indigo'] as const
export type CompanyTheme = (typeof companyThemes)[number]

export type ThemePreset = {
  id: CompanyTheme
  colorName: string
  color: string
  gradient: string
}

export const themePresets: Record<CompanyTheme, ThemePreset> = {
  blue: { id: 'blue', colorName: 'Blue', color: '#1557e0', gradient: 'linear-gradient(135deg, #1557e0 0%, #0d3a9c 100%)' },
  emerald: { id: 'emerald', colorName: 'Emerald', color: '#059669', gradient: 'linear-gradient(135deg, #059669 0%, #065f46 100%)' },
  orange: { id: 'orange', colorName: 'Orange', color: '#c2410c', gradient: 'linear-gradient(135deg, #ea580c 0%, #9a3412 100%)' },
  violet: { id: 'violet', colorName: 'Violet', color: '#7c3aed', gradient: 'linear-gradient(135deg, #7c3aed 0%, #5b21b6 100%)' },
  rose: { id: 'rose', colorName: 'Rose', color: '#e11d48', gradient: 'linear-gradient(135deg, #e11d48 0%, #9f1239 100%)' },
  teal: { id: 'teal', colorName: 'Teal', color: '#0d9488', gradient: 'linear-gradient(135deg, #0d9488 0%, #115e59 100%)' },
  amber: { id: 'amber', colorName: 'Amber', color: '#b45309', gradient: 'linear-gradient(135deg, #d97706 0%, #92400e 100%)' },
  indigo: { id: 'indigo', colorName: 'Indigo', color: '#4f46e5', gradient: 'linear-gradient(135deg, #4f46e5 0%, #3730a3 100%)' },
}

export type CompanyMeta = {
  code: Company
  /** Legal name, as on the payslip letterhead */
  name: string
  /** Short name for tight spaces */
  short: string
  /** Theme key applied via <html data-company-theme="…"> */
  theme: CompanyTheme
  /** Theme color name, for people */
  colorName: string
  /** Primary color (light mode) */
  color: string
  /** Gradient for picker cards & badges */
  gradient: string
  active?: boolean
}

export const defaultCompanies: { code: string; name: string; short: string; theme: CompanyTheme; active: boolean }[] = [
  { code: 'ASC', name: 'Aznar Shipping Corp.', short: 'Aznar Shipping', theme: 'blue', active: true },
  { code: 'EBASCO', name: 'E.B. Aznar Shipping Corporation', short: 'E.B. Aznar Shipping', theme: 'emerald', active: true },
  { code: 'TSTI', name: 'Tabuelan Sea Transport, Inc.', short: 'Tabuelan Sea Transport', theme: 'orange', active: true },
]

/** Backward-compatible default codes list */
export const companies: string[] = defaultCompanies.map((c) => c.code)

const CATALOG_KEY = 'apay-company-catalog'

function buildMeta(input: { code: string; name: string; short?: string; theme?: CompanyTheme; active?: boolean }): CompanyMeta {
  const code = input.code.trim().toUpperCase()
  const theme: CompanyTheme = input.theme && input.theme in themePresets ? input.theme : 'blue'
  const preset = themePresets[theme]
  return {
    code,
    name: input.name || code,
    short: input.short || input.name || code,
    theme,
    colorName: preset.colorName,
    color: preset.color,
    gradient: preset.gradient,
    active: input.active ?? true,
  }
}

const catalog = new Map<string, CompanyMeta>()

function seedCatalog() {
  for (const d of defaultCompanies) catalog.set(d.code, buildMeta(d))
  try {
    const saved = JSON.parse(localStorage.getItem(CATALOG_KEY) ?? '[]') as Partial<CompanyMeta>[]
    if (Array.isArray(saved)) {
      for (const item of saved) {
        if (item?.code) catalog.set(item.code.toUpperCase(), buildMeta({ code: item.code, name: item.name ?? item.code, short: item.short, theme: item.theme, active: item.active }))
      }
    }
  } catch {
    // Ignore storage read failures
  }
}
seedCatalog()

/** Hydrate the client catalog whenever `/apay/companies` or `/apay/companies/all` loads. */
export function syncCompanyCatalog(list: { code: string; name: string; short?: string; theme?: CompanyTheme; active?: boolean }[]) {
  for (const item of list) {
    catalog.set(item.code.trim().toUpperCase(), buildMeta(item))
  }
  try {
    localStorage.setItem(CATALOG_KEY, JSON.stringify([...catalog.values()]))
  } catch {
    // Ignore storage write failures
  }
}

export function getCompanyMeta(code: string | null | undefined): CompanyMeta {
  if (!code) return buildMeta(defaultCompanies[0])
  const upper = code.trim().toUpperCase()
  return catalog.get(upper) ?? buildMeta({ code: upper, name: upper, short: upper, theme: 'blue' })
}

/** Dynamic proxy so existing `companyMeta[code]` references work for any newly added company. */
export const companyMeta: Record<string, CompanyMeta> = new Proxy(
  {},
  {
    get: (_target, prop) => (typeof prop === 'string' ? getCompanyMeta(prop) : undefined),
  },
)

/** Compact 2–4 character monogram for square company chips */
export function companyBadgeCode(code: string) {
  const upper = code.trim().toUpperCase()
  if (upper === 'EBASCO') return 'EB'
  return upper.length <= 4 ? upper : upper.slice(0, 3)
}

export const isCompany = (v: unknown): v is Company => typeof v === 'string' && /^[A-Z0-9][A-Z0-9_-]{1,15}$/.test(v.trim().toUpperCase())
