import {
  BadgePercent,
  CalendarRange,
  ChartColumn,
  Clock,
  FileText,
  GraduationCap,
  Gift,
  Landmark,
  LayoutDashboard,
  Megaphone,
  Inbox,
  Settings,
  Ship,
  UserSearch,
  Users,
  type LucideIcon,
} from 'lucide-react'
import type { Permission } from '@/lib/permissions'

export type NavItem = { to: string; label: string; icon: LucideIcon; end?: boolean; permission?: Permission | Permission[] }

/** Viewing or managing trainees opens the page */
export const traineePermissions: Permission[] = ['trainees.view', 'trainees.manage']

export const navGroups: { label: string; items: NavItem[] }[] = [
  { label: 'Overview', items: [{ to: '/app', label: 'Dashboard', icon: LayoutDashboard, end: true }] },
  {
    label: 'People & Time',
    items: [
      { to: '/app/employees', label: 'Employees', icon: Users },
      { to: '/app/attendance', label: 'Attendance & DTR', icon: Clock },
      { to: '/app/fleet', label: 'Fleet & Crew', icon: Ship },
      { to: '/app/requests', label: 'Requests', icon: Inbox },
      { to: '/app/recruitment', label: 'Recruitment', icon: UserSearch },
      { to: '/app/trainees', label: 'Trainees', icon: GraduationCap, permission: traineePermissions },
    ],
  },
  {
    label: 'Payroll',
    items: [
      { to: '/app/periods', label: 'Payroll Periods', icon: CalendarRange },
      { to: '/app/payslips', label: 'Payslips', icon: FileText },
      { to: '/app/adjustments', label: 'Allowances/Deductions', icon: BadgePercent },
      { to: '/app/special-pay', label: '13th Month & Final Pay', icon: Gift },
    ],
  },
  {
    label: 'Compliance',
    items: [
      { to: '/app/government', label: 'Gov’t Deductions', icon: Landmark },
      { to: '/app/reports', label: 'Reports', icon: ChartColumn, permission: 'reports.view' },
    ],
  },
  {
    label: 'Administration',
    items: [
      { to: '/app/announcements', label: 'Announcements', icon: Megaphone },
      { to: '/app/settings', label: 'Settings', icon: Settings, permission: 'settings.manage' },
    ],
  },
]

export const mobileTabs: NavItem[] = [
  { to: '/app', label: 'Home', icon: LayoutDashboard, end: true },
  { to: '/app/periods', label: 'Payroll', icon: CalendarRange },
  { to: '/app/employees', label: 'People', icon: Users },
]
