/** Companies: dynamic registry, the picker after sign-in, letterhead profile, and employee transfers. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { isMockApi } from './api'
import { request } from './httpApi'
import type { Employee } from './types'
import {
  defaultCompanies,
  getCompanyMeta,
  syncCompanyCatalog,
  type Company,
  type CompanyTheme,
} from '@/lib/companies'
import { useAuth } from '@/store/auth'
import { applyCompanyTheme, useCompany } from '@/store/company'

export type CompanyOption = {
  code: Company
  name: string
  short: string
  theme: CompanyTheme
  active: boolean
  employees: number
}

export type CreateCompanyInput = {
  code: string
  name: string
  short?: string
  theme?: CompanyTheme
}

export type UpdateCompanyInput = {
  code: string
  name?: string
  short?: string
  theme?: CompanyTheme
  active?: boolean
}

export type CompanyProfile = {
  code: Company
  name: string
  address: string
  contact: string
  tin: string
  sss: string
  philhealth: string
  pagibig: string
}

const json = (b: unknown) => JSON.stringify(b)
const demoError = () => Promise.reject(new Error('Connect APAY to aznar-api to use this (demo mode)'))

const mockCompanies = (): CompanyOption[] =>
  defaultCompanies.map((c) => ({ ...c, employees: c.code === 'ASC' ? 12 : 0 }))

export const companiesApi = {
  /** Active companies the signed-in account may open, with headcount (works before a company is chosen) */
  list: async (): Promise<CompanyOption[]> => {
    const list = isMockApi ? mockCompanies() : await request<CompanyOption[]>('/apay/companies')
    syncCompanyCatalog(list)
    return list
  },
  /** All configured companies (including archived), for Settings → Companies management */
  listAll: async (): Promise<CompanyOption[]> => {
    const list = isMockApi ? mockCompanies() : await request<CompanyOption[]>('/apay/companies/all')
    syncCompanyCatalog(list)
    return list
  },
  create: async (input: CreateCompanyInput): Promise<CompanyOption> => {
    if (isMockApi) return demoError()
    const created = await request<CompanyOption>('/apay/companies', { method: 'POST', body: json(input) })
    syncCompanyCatalog([created])
    return created
  },
  update: async ({ code, ...patch }: UpdateCompanyInput): Promise<CompanyOption> => {
    if (isMockApi) return demoError()
    const updated = await request<CompanyOption>(`/apay/companies/${encodeURIComponent(code)}`, { method: 'PUT', body: json(patch) })
    syncCompanyCatalog([updated])
    if (useCompany.getState().company === updated.code) applyCompanyTheme(updated.code)
    return updated
  },
  profile: (): Promise<CompanyProfile> => {
    if (!isMockApi) return request<CompanyProfile>('/apay/company-profile')
    const code = useCompany.getState().company ?? 'ASC'
    return Promise.resolve({ code, name: getCompanyMeta(code).name, address: '', contact: '', tin: '', sss: '', philhealth: '', pagibig: '' })
  },
  saveProfile: (p: Omit<CompanyProfile, 'code'>) =>
    isMockApi ? demoError() : request<CompanyProfile>('/apay/company-profile', { method: 'PUT', body: json(p) }),
  transfer: (id: string, input: { company: Company; effectiveDate?: string; remarks?: string }) =>
    isMockApi ? (demoError() as Promise<Employee>) : request<Employee>(`/apay/employees/${id}/transfer`, { method: 'POST', body: json(input) }),
}

export function useCompanyOptions() {
  const userId = useAuth((s) => s.session?.user.id)
  return useQuery({ queryKey: ['companies', userId], queryFn: companiesApi.list, enabled: !!userId, staleTime: 30_000 })
}

export function useAllCompanies() {
  const userId = useAuth((s) => s.session?.user.id)
  return useQuery({ queryKey: ['companies-all', userId], queryFn: companiesApi.listAll, enabled: !!userId, staleTime: 30_000 })
}

export function useCreateCompany() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: companiesApi.create,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['companies'] })
      void qc.invalidateQueries({ queryKey: ['companies-all'] })
      void qc.invalidateQueries({ queryKey: ['access'] })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export function useUpdateCompany() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: companiesApi.update,
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['companies'] })
      void qc.invalidateQueries({ queryKey: ['companies-all'] })
      void qc.invalidateQueries({ queryKey: ['company-profile'] })
      void qc.invalidateQueries({ queryKey: ['access'] })
      void qc.invalidateQueries({ queryKey: ['audit'] })
    },
  })
}

export const useCompanyProfile = () => {
  const company = useCompany((s) => s.company)
  return useQuery({ queryKey: ['company-profile', company], queryFn: companiesApi.profile, enabled: !!company })
}

export function useSaveCompanyProfile() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: companiesApi.saveProfile,
    onSuccess: (p) => {
      syncCompanyCatalog([{ code: p.code, name: p.name, short: getCompanyMeta(p.code).short, theme: getCompanyMeta(p.code).theme }])
      void qc.invalidateQueries({ queryKey: ['company-profile'] })
      void qc.invalidateQueries({ queryKey: ['companies'] })
      void qc.invalidateQueries({ queryKey: ['companies-all'] })
    },
  })
}

/** Move an employee to another company; they leave this company's lists right away. */
export function useTransferEmployee() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { id: string; company: Company; effectiveDate?: string; remarks?: string }) => companiesApi.transfer(v.id, v),
    onSuccess: () => qc.invalidateQueries(),
  })
}
