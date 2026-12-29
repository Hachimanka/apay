import { useNavigate } from 'react-router-dom'
import { UserPlus } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PasswordResetRequests } from '@/components/shared/PasswordResetRequests'
import { EmployeeDirectory } from '@/features/employees/EmployeeDirectory'
import { useEmployees } from '@/services/queries'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'

export function EmployeesPage() {
  const { data, isLoading } = useEmployees()
  const role = useAuth((s) => s.session?.user.role)
  const canManage = can(role, 'employees.manage')
  const navigate = useNavigate()

  return (
    <div className="flex flex-1 flex-col gap-3.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">People</p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Employees</h1>
          <p className="mt-0.5 text-xs text-muted">The employee master used for payroll. Profile changes sync to AZONE.</p>
        </div>

        {canManage && (
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" className="h-9 px-3.5 text-xs sm:text-[13px]" onClick={() => navigate('/app/employees/new')}>
              <UserPlus className="size-3.5" /> Add employee
            </Button>
          </div>
        )}
      </div>

      {canManage && <PasswordResetRequests />}

      <EmployeeDirectory
        employees={data ?? []}
        loading={isLoading}
        onSelectEmployee={(e) => navigate(`/app/employees/${e.id}`)}
      />
    </div>
  )
}
