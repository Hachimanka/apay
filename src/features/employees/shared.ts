import { dailyRate } from '@/lib/payroll'
import { downloadCsv } from '@/lib/csv'
import type { Employee, EmploymentStatus } from '@/services/types'

export type SortKey = 'name_asc' | 'name_desc' | 'salary_desc' | 'salary_asc' | 'dept_asc' | 'hire_desc'

export type EmployeeFilters = {
  search: string
  department: string
  status: 'all' | EmploymentStatus
  sort: SortKey
}

export const defaultFilters: EmployeeFilters = {
  search: '',
  department: 'all',
  status: 'all',
  sort: 'name_asc',
}

export function getDepartments(employees: Employee[]): { name: string; count: number }[] {
  const counts = new Map<string, number>()
  for (const e of employees) {
    counts.set(e.department, (counts.get(e.department) ?? 0) + 1)
  }
  return Array.from(counts.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }))
}

export function filterAndSortEmployees(employees: Employee[], filters: EmployeeFilters): Employee[] {
  const q = filters.search.trim().toLowerCase()
  const filtered = employees.filter((e) => {
    if (filters.department !== 'all' && e.department !== filters.department) return false
    if (filters.status !== 'all' && e.status !== filters.status) return false
    if (q) {
      const hay = `${e.fullName} ${e.employeeNo} ${e.position} ${e.department} ${e.email}`.toLowerCase()
      if (!hay.includes(q)) return false
    }
    return true
  })

  return [...filtered].sort((a, b) => {
    switch (filters.sort) {
      case 'name_asc':
        return a.fullName.localeCompare(b.fullName)
      case 'name_desc':
        return b.fullName.localeCompare(a.fullName)
      case 'salary_desc':
        return Number(b.monthlyBasic) - Number(a.monthlyBasic)
      case 'salary_asc':
        return Number(a.monthlyBasic) - Number(b.monthlyBasic)
      case 'dept_asc':
        return a.department.localeCompare(b.department) || a.fullName.localeCompare(b.fullName)
      case 'hire_desc':
        return b.hireDate.localeCompare(a.hireDate)
    }
  })
}

export function getDailyRateStr(monthlyBasic: string) {
  return dailyRate(monthlyBasic).toFixed(2)
}

export function exportEmployeesCsv(employees: Employee[]) {
  downloadCsv(
    'employees.csv',
    employees.map((e) => ({
      'Employee No': e.employeeNo,
      Name: e.fullName,
      Position: e.position,
      Department: e.department,
      Type: e.employmentType,
      Status: e.status,
      'Monthly Basic': e.monthlyBasic,
      'Daily Rate': getDailyRateStr(e.monthlyBasic),
      'Hire Date': e.hireDate,
    })),
  )
}
