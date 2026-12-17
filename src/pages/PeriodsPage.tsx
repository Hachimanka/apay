import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { usePeriods } from '@/services/queries'
import { PeriodCards } from '@/features/periods/PeriodCards'
import type { PeriodStatus } from '@/services/types'

export function PeriodsPage() {
  const { data, isLoading } = usePeriods()
  const navigate = useNavigate()
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<PeriodStatus | 'all'>('all')
  const [year, setYear] = useState('all')

  const all = data ?? []
  const years = useMemo(() => [...new Set(all.map((p) => p.payDate.slice(0, 4)))].sort((a, b) => b.localeCompare(a)), [all])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all
      .filter((p) => {
        if (status !== 'all' && p.status !== status) return false
        if (year !== 'all' && !p.payDate.startsWith(year)) return false
        if (q && !`${p.label} ${p.payDate} ${p.status}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => b.start.localeCompare(a.start))
  }, [all, search, status, year])

  return (
    <div className="space-y-3.5">
      <div>
        <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">Payroll</p>
        <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Payroll Periods</h1>
        <p className="mt-0.5 text-xs text-muted">Semi-monthly cut-offs. Open a period to compute, review, approve and release payslips to AZONE.</p>
      </div>

      <PeriodCards
        all={all}
        shown={shown}
        loading={isLoading}
        search={search}
        setSearch={setSearch}
        status={status}
        setStatus={setStatus}
        year={year}
        setYear={setYear}
        years={years}
        onOpen={(p) => navigate(`/app/periods/${p.id}`)}
      />
    </div>
  )
}
