import { describe, expect, it } from 'vitest'
import { renderedMinutes } from '@/lib/timeRecords'
import { readTraineeDays } from './shared'

describe('readTraineeDays', () => {
  it('reads days, defaults status to present and blanks absent times', () => {
    const { rows, errors } = readTraineeDays(
      [
        ['Date', 'Status', 'Time In', 'Break Out', 'Break In', 'Time Out', 'Remarks'],
        ['2026-12-14', '', '8:00 AM', '12:00', '13:00', '5:00 PM', ''],
        ['2026-12-15', 'Absent', '08:00', '', '', '', 'Sick'],
        ['', '', '', '', '', '', ''],
      ],
      '2026-12-20',
    )
    expect(errors).toEqual([])
    expect(rows).toEqual([
      { date: '2026-12-14', status: 'present', timeIn: '08:00', breakOut: '12:00', breakIn: '13:00', timeOut: '17:00', remarks: '' },
      { date: '2026-12-15', status: 'absent', timeIn: null, breakOut: null, breakIn: null, timeOut: null, remarks: 'Sick' },
    ])
  })

  it('reports bad rows and a missing Date column', () => {
    expect(readTraineeDays([['Name']], '2026-12-20').errors[0]).toMatch(/Date/)
    const { rows, errors } = readTraineeDays(
      [
        ['Date', 'Status', 'Time In'],
        ['nope', '', '08:00'],
        ['2026-12-14', 'maybe', '08:00'],
        ['2026-12-15', '', '25:00'],
        ['2026-12-16', '', '08:00'],
        ['2026-12-16', '', '08:00'],
      ],
      '2026-12-20',
    )
    expect(rows).toHaveLength(1)
    expect(errors).toHaveLength(4)
  })
})

describe('renderedMinutes', () => {
  it('subtracts the break and handles night shifts', () => {
    expect(renderedMinutes({ timeIn: '08:00', breakOut: '12:00', breakIn: '13:00', timeOut: '17:00' })).toBe(480)
    expect(renderedMinutes({ timeIn: '22:00', breakOut: null, breakIn: null, timeOut: '06:00' })).toBe(480)
    expect(renderedMinutes({ timeIn: '08:00', breakOut: null, breakIn: null, timeOut: null })).toBe(0)
  })
})
