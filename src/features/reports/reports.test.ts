import { describe, expect, it } from 'vitest'
import { buildTree, computeSubtreeStats, getReportingChain, matchOrgSearch } from './OrgChart'
import { formatCell, reportCsv } from './ReportLibrary'
import { upcomingAnniversary } from './TenureView'

describe('org chart', () => {
  it('nests reports under their manager and survives loops', () => {
    const { roots, children } = buildTree([
      { id: 'a', name: 'Ana', department: 'Ops', managerId: null, manager: '' },
      { id: 'b', name: 'Ben', department: 'Ops', managerId: 'a', manager: 'Ana' },
      { id: 'c', name: 'Cy', department: 'Ops', managerId: 'b', manager: 'Ben' },
      { id: 'd', name: 'Di', department: 'HR', managerId: 'zz', manager: 'Someone Else' },
      { id: 'e', name: 'Ed', department: 'HR', managerId: 'e', manager: 'Ed' },
    ])
    expect(roots.map((r) => r.id)).toEqual(['a', 'd', 'e'])
    expect(children.get('a')?.map((x) => x.id)).toEqual(['b'])
    expect(children.get('b')?.map((x) => x.id)).toEqual(['c'])
    expect(children.has('e')).toBe(false)
  })

  it('promotes mutual reporting cycles so no employee is dropped', () => {
    const { roots, nodes } = buildTree([
      { id: 'x', name: 'Xena', department: 'Ops', managerId: 'y', manager: 'Yuri' },
      { id: 'y', name: 'Yuri', department: 'Ops', managerId: 'x', manager: 'Xena' },
    ])
    expect(nodes).toHaveLength(2)
    expect(roots.map((r) => r.id)).toEqual(['x'])
  })

  it('computes subtree counts, depth, reporting chains and search ancestors', () => {
    const { nodes, children } = buildTree([
      { id: 'a', name: 'Ana Cruz', position: 'Director', department: 'Ops', managerId: null, manager: '' },
      { id: 'b', name: 'Ben Tan', position: 'Manager', department: 'Ops', managerId: 'a', manager: 'Ana Cruz' },
      { id: 'c', name: 'Cy Lim', position: 'Analyst', department: 'Ops', managerId: 'b', manager: 'Ben Tan' },
      { id: 'd', name: 'Di Go', position: 'Lead', department: 'HR', managerId: null, manager: '' },
    ])
    const byId = new Map(nodes.map((n) => [n.id, n]))
    const { totalReports, maxDepthBelow } = computeSubtreeStats(nodes, children)

    expect(totalReports.get('a')).toBe(2)
    expect(totalReports.get('b')).toBe(1)
    expect(totalReports.get('c')).toBe(0)
    expect(maxDepthBelow.get('a')).toBe(2)

    expect(getReportingChain('c', byId).map((n) => n.id)).toEqual(['a', 'b'])
    expect(getReportingChain('a', byId)).toEqual([])

    const { matched, visible } = matchOrgSearch(nodes, byId, 'analyst')
    expect([...(matched ?? [])]).toEqual(['c'])
    expect([...(visible ?? [])].sort()).toEqual(['a', 'b', 'c'])
  })
})

describe('report export', () => {
  it('uses the column labels and appends totals', () => {
    const csv = reportCsv({
      key: 'x',
      title: 'X',
      description: '',
      columns: [
        { key: 'name', label: 'Employee' },
        { key: 'cost', label: 'Cost', type: 'money' },
      ],
      rows: [{ name: 'Ana', cost: '100.00' }],
      totals: { name: 'Total', cost: '100.00' },
    })
    expect(csv).toEqual([
      { Employee: 'Ana', Cost: '100.00' },
      { Employee: 'Total', Cost: '100.00' },
    ])
    expect(formatCell(12.5, 'percent')).toBe('12.5%')
    expect(formatCell(null, 'money')).toBe('—')
  })
})

describe('tenure anniversary', () => {
  it('computes days until next work anniversary, milestone flag, and leap-day hires', () => {
    expect(upcomingAnniversary('2021-12-25', '2026-12-15')).toEqual({
      daysUntil: 10,
      turningYears: 5,
      dateIso: '2026-12-25',
      isMilestone: true,
    })
    expect(upcomingAnniversary('2020-01-10', '2026-12-15')).toEqual({
      daysUntil: 26,
      turningYears: 7,
      dateIso: '2027-01-10',
      isMilestone: false,
    })
    expect(upcomingAnniversary('2024-02-29', '2026-02-20')).toEqual({
      daysUntil: 8,
      turningYears: 2,
      dateIso: '2026-02-28',
      isMilestone: false,
    })
  })
})
