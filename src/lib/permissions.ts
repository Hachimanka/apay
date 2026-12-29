import { getCompanyMeta } from '@/lib/companies'
import type { Role } from '@/services/types'
import { useAuth } from '@/store/auth'

export type BasePermission =
  | 'employees.manage'
  | 'attendance.manage'
  | 'payroll.process'
  | 'payroll.approve'
  | 'payroll.release'
  | 'adjustments.manage'
  | 'overtime.decide'
  | 'reports.view'
  | 'announcements.manage'
  | 'trainees.view'
  | 'trainees.manage'
  | 'settings.manage'

export type CompanyPermission = `company.${string}`
export type Permission = BasePermission | CompanyPermission

export const allPermissions: Permission[] = [
  'employees.manage',
  'attendance.manage',
  'payroll.process',
  'payroll.approve',
  'payroll.release',
  'adjustments.manage',
  'overtime.decide',
  'reports.view',
  'announcements.manage',
  'trainees.view',
  'trainees.manage',
  'settings.manage',
  'company.asc',
  'company.ebasco',
  'company.tsti',
]

export const permissionLabels: Record<string, string> = {
  'employees.manage': 'Manage employees & applicants',
  'attendance.manage': 'Manage attendance',
  'payroll.process': 'Compute payroll',
  'payroll.approve': 'Approve payroll',
  'payroll.release': 'Release payroll',
  'adjustments.manage': 'Manage allowances & deductions',
  'overtime.decide': 'Approve overtime & filings',
  'reports.view': 'View reports',
  'announcements.manage': 'Post announcements',
  'trainees.view': 'View trainees & their attendance',
  'trainees.manage': 'Manage trainees & their attendance',
  'settings.manage': 'Change settings',
  'company.asc': 'Open Aznar Shipping Corp. (ASC)',
  'company.ebasco': 'Open E.B. Aznar Shipping Corp. (EBASCO)',
  'company.tsti': 'Open Tabuelan Sea Transport, Inc. (TSTI)',
}

/** Label for any permission, including dynamically added companies (`company.<code>`). */
export function permissionLabel(p: Permission, serverLabels?: Record<string, string>): string {
  if (serverLabels?.[p]) return serverLabels[p]
  if (permissionLabels[p]) return permissionLabels[p]
  if (p.startsWith('company.')) {
    const code = p.slice('company.'.length).toUpperCase()
    const meta = getCompanyMeta(code)
    return `Open ${meta.name} (${meta.code})`
  }
  return p
}

/** HR has every permission; kept for screens that list what HR can do. */
export const rolePermissions: Record<'hr', Permission[]> = { hr: allPermissions }

export const roleLabels: Record<Role, string> = {
  hr: 'HR',
  payroll_admin: 'Payroll Admin',
  finance: 'Finance',
  management: 'Management',
}

/**
 * Mirrors aznar-api/src/lib/permissions.ts — the API is the authority, the UI only hides buttons.
 * HR can do everything; other roles follow the permissions the API sent for the signed-in account.
 */
/** True when the role has any of the permissions (a single permission works too). */
export function canAny(role: Role | undefined, permission: Permission | Permission[]) {
  return (Array.isArray(permission) ? permission : [permission]).some((p) => can(role, p))
}

export function can(role: Role | undefined, permission: Permission) {
  if (!role) return false
  if (role === 'hr') return true
  const user = useAuth.getState().session?.user
  return user?.role === role && !!user.permissions?.includes(permission)
}
