import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { format } from 'date-fns'
import { ArrowLeft, ChevronLeft, ChevronRight, UserRound } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button, buttonVariants } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { EmployeeMonthlyDtr, shiftMonth } from '@/features/attendance/EmployeeMonthlyDtr'
import { useEmployeeMonthlyAttendance, useEmployees } from '@/services/queries'
import { useDetailCrumb } from '@/store/breadcrumb'
import { manilaToday } from '@/lib/timeRecords'
import { cn } from '@/lib/cn'

const ISO_MONTH = /^\d{4}-(0[1-9]|1[0-2])$/

function monthLabel(month: string) {
  const [y, m] = month.split('-').map(Number)
  return format(new Date(y, m - 1, 1), 'MMMM yyyy')
}

/** Standalone single-employee 1-month Attendance & DTR page (`/app/attendance/employee/:id`). */
export function EmployeeAttendancePage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const currentMonth = manilaToday().slice(0, 7)
  const rawMonth = params.get('month') ?? ''
  const month = ISO_MONTH.test(rawMonth) && rawMonth <= currentMonth ? rawMonth : currentMonth

  const { data: employees } = useEmployees()
  const { data } = useEmployeeMonthlyAttendance(id, month)
  useDetailCrumb(data?.employee.fullName ? `${data.employee.fullName} · DTR` : 'Employee DTR')

  const setMonth = (next: string) => {
    setParams(next === currentMonth ? {} : { month: next }, { replace: true })
  }

  const activeEmployees = (employees ?? []).filter((e) => e.status !== 'resigned')

  return (
    <div className="space-y-4">
      {/* Top Back + Page Heading */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Link to="/app/attendance" className={cn(buttonVariants({ variant: 'outline', size: 'sm' }), 'h-8.5 px-2.5 text-xs')}>
            <ArrowLeft className="size-3.5" /> Attendance &amp; DTR
          </Link>
          {id && (
            <Link to={`/app/employees/${id}`} className={cn(buttonVariants({ variant: 'ghost', size: 'sm' }), 'h-8.5 px-2.5 text-xs')}>
              <UserRound className="size-3.5" /> 201 Profile
            </Link>
          )}
        </div>
      </div>

      {/* Employee Context Hero + Switcher + Month Stepper */}
      <Card className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex min-w-0 items-center gap-3.5">
          <Avatar name={data?.employee.fullName ?? '…'} className="size-12 shrink-0 text-sm ring-3" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="truncate text-lg font-extrabold tracking-tight text-navy sm:text-xl">
                {data?.employee.fullName ?? 'Loading employee…'}
              </h1>
              {data?.employee.employeeNo && (
                <Badge size="sm" tone="primary">
                  {data.employee.employeeNo}
                </Badge>
              )}
              {data?.shift && (
                <Badge size="sm" tone="neutral">
                  {data.shift.regular.timeIn}–{data.shift.regular.timeOut}
                </Badge>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-muted">
              {data
                ? `${data.employee.position} · ${data.employee.department} · ${data.employee.employmentType}`
                : '1-month attendance calendar & daily time records'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Employee Switcher */}
          {activeEmployees.length > 0 && (
            <select
              aria-label="Switch employee"
              value={id}
              onChange={(e) => {
                const target = e.target.value
                if (target) navigate(`/app/attendance/employee/${target}${month !== currentMonth ? `?month=${month}` : ''}`)
              }}
              className="h-9 max-w-[230px] truncate rounded-xl border border-line bg-surface px-3 text-xs font-semibold text-navy focus:border-primary focus:ring-3 focus:ring-primary-100 focus:outline-none"
            >
              {activeEmployees.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.fullName} ({e.employeeNo})
                </option>
              ))}
            </select>
          )}

          {/* Month Stepper */}
          <div className="inline-flex h-9 items-center rounded-xl border border-line bg-bg p-0.5">
            <button
              type="button"
              aria-label="Previous month"
              onClick={() => setMonth(shiftMonth(month, -1))}
              className="flex size-8 items-center justify-center rounded-lg text-navy transition hover:bg-surface hover:text-primary"
            >
              <ChevronLeft className="size-4" />
            </button>
            <span className="min-w-32 px-2 text-center text-xs font-bold text-navy">{monthLabel(month)}</span>
            <button
              type="button"
              aria-label="Next month"
              disabled={month >= currentMonth}
              onClick={() => setMonth(shiftMonth(month, 1))}
              className="flex size-8 items-center justify-center rounded-lg text-navy transition hover:bg-surface hover:text-primary disabled:opacity-35"
            >
              <ChevronRight className="size-4" />
            </button>
          </div>

          {month !== currentMonth && (
            <Button variant="soft" size="sm" className="h-9 px-3 text-xs" onClick={() => setMonth(currentMonth)}>
              This month
            </Button>
          )}
        </div>
      </Card>

      {/* Main Look 2 Monthly Calendar & DTR Log */}
      <EmployeeMonthlyDtr employeeId={id} month={month} onMonthChange={setMonth} />
    </div>
  )
}
