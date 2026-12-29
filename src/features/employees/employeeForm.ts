import { z } from 'zod'
import type { Company } from '@/lib/companies'
import { manilaToday } from '@/lib/timeRecords'

/** Office departments (ASC, EBASCO & TSTI). */
export const officeDepartments = [
  'Accounting',
  'Audit',
  'Marketing',
  'HR',
  'Purchasing',
  'Treasury',
  'IT',
  'Inventory',
  'Teller',
] as const

/** Registered vessels per legal owner — mirrors FleetWatch's VESSEL_OWNERS. */
export const vesselsByCompany: Record<Company, readonly string[]> = {
  ASC: ['Alexander 1', 'Manoling 1', 'Manoling 3 (LCT)', 'Manoling 5', 'Manoling 6', 'Manoling 7'],
  EBASCO: ['Melrivic 1', 'Melrivic 2', 'Melrivic 7', 'Water Taxi'],
  TSTI: ['Manoling 2 (LCT)'],
}

export const allVessels: string[] = [
  ...vesselsByCompany.ASC,
  ...vesselsByCompany.EBASCO,
  ...vesselsByCompany.TSTI,
].sort((a, b) => a.localeCompare(b))

/**
 * Vessels for a company. When `liveVessels` has loaded from Fleet & Crew, use that authoritative list
 * (so newly added, renamed, sold, or deleted vessels stay in sync). Falls back to FleetWatch defaults before load
 * or when listing vessels across all companies (`includeAll`).
 */
export function vesselsForCompany(company?: Company | null, liveVessels?: readonly string[], includeAll?: boolean): string[] {
  if (includeAll || !company) {
    return [...new Set([...allVessels, ...(liveVessels ?? [])])].sort((a, b) => a.localeCompare(b))
  }
  const source = liveVessels !== undefined ? liveVessels : (vesselsByCompany[company] ?? [])
  return [...new Set(source)].sort((a, b) => a.localeCompare(b))
}

/** Departments available for a company (office departments + company vessels). */
export function departmentsForCompany(company?: Company | null, liveVessels?: readonly string[]): string[] {
  return [...officeDepartments, ...vesselsForCompany(company, liveVessels)]
}

/** Shared by the Add employee page and the Edit employee dialog. */
export const departments: string[] = [...officeDepartments, ...allVessels]
export const employmentTypes = ['Regular', 'Probationary', 'Contractual'] as const
export const taxStatuses = ['S', 'ME', 'S1', 'ME1', 'ME2'] as const
export type TaxStatus = (typeof taxStatuses)[number]

/** Plain-language names. Under the TRAIN law withholding tax no longer depends on status or dependents, so new
 * employees just pick Single or Married; the dependent codes only remain on older records. */
export const taxStatusLabels: Record<TaxStatus, string> = {
  S: 'Single',
  ME: 'Married',
  S1: 'Single, 1 dependent',
  ME1: 'Married, 1 dependent',
  ME2: 'Married, 2 dependents',
}

/** Options for a dropdown: Single and Married, plus the record's current value if it is an older dependent code. */
export const taxStatusOptions = (current?: TaxStatus): TaxStatus[] =>
  current && current !== 'S' && current !== 'ME' ? ['S', 'ME', current] : ['S', 'ME']

export const employeeSchema = z.object({
  employeeNo: z.string().trim().min(1, 'Required').max(30, 'Too long'),
  firstName: z.string().trim().min(1, 'Required'),
  lastName: z.string().trim().min(1, 'Required'),
  email: z.email('Enter a valid work email'),
  position: z.string().trim().min(2, 'Required'),
  department: z.string().min(1),
  employmentType: z.enum(employmentTypes),
  status: z.enum(['active', 'on_leave', 'resigned']),
  monthlyBasic: z.string().regex(/^\d+(\.\d{1,2})?$/, 'Amount like 25000 or 25000.50'),
  hireDate: z.string().min(1, 'Required'),
  taxStatus: z.enum(taxStatuses),
})

export type EmployeeFormValues = z.infer<typeof employeeSchema>

/** Edit employee: the core fields plus the HRIS profile (skills typed as a comma-separated list). */
export const employeeEditSchema = employeeSchema.extend({
  middleName: z.string().trim().max(60),
  level: z.string().trim().max(60),
  payBasis: z.enum(['monthly', 'daily']),
  gender: z.enum(['', 'male', 'female']),
  civilStatus: z.enum(['', 'single', 'married', 'widowed', 'separated', 'annulled']),
  birthday: z.string(),
  address: z.string().trim().max(300, 'Too long'),
  permanentAddress: z.string().trim().max(300, 'Too long'),
  spouseName: z.string().trim().max(120),
  skills: z.string().max(2000),
  /** '' = company default shift */
  shiftId: z.string(),
})

export type EmployeeEditValues = z.infer<typeof employeeEditSchema>

/** "Excel, forklift,  Excel" → ['Excel', 'forklift'] (trimmed, no blanks or duplicates). */
export const parseSkills = (text: string) => [...new Set(text.split(',').map((s) => s.trim()).filter(Boolean))]

export const newEmployeeDefaults = (): Partial<EmployeeFormValues> => ({
  employeeNo: '', // filled with the next number in sequence once the employee list loads
  department: officeDepartments[0],
  employmentType: 'Probationary',
  status: 'active',
  taxStatus: 'S',
  hireDate: manilaToday(),
})

const employeeNoPattern = /^AZN-(\d{4})-(\d+)$/i

/**
 * Next Employee No. in Aznar's sequence: AZN-<hire year>-<number>, where the number counts up company-wide
 * (AZN-2026-0262 follows AZN-2022-0261). HR can still type a different one; the API refuses duplicates.
 */
export function nextEmployeeNo(existing: string[], hireDate: string) {
  const highest = existing.reduce((max, no) => {
    const m = no.trim().match(employeeNoPattern)
    return m ? Math.max(max, Number(m[2])) : max
  }, 0)
  const year = /^\d{4}/.test(hireDate) ? hireDate.slice(0, 4) : String(new Date().getFullYear())
  return `AZN-${year}-${String(highest + 1).padStart(4, '0')}`
}
