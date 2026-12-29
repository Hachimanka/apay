import { describe, expect, it } from 'vitest'
import { departmentsForCompany, nextEmployeeNo, officeDepartments, vesselsByCompany } from './employeeForm'

describe('departmentsForCompany', () => {
  it('returns office departments (including Teller) + company vessels', () => {
    const asc = departmentsForCompany('ASC')
    expect(asc).toEqual([...officeDepartments, ...vesselsByCompany.ASC])
    expect(asc).toContain('Accounting')
    expect(asc).toContain('Teller')
    expect(asc).toContain('Manoling 1')
    expect(asc.some((d) => d.includes('Ticketing Office'))).toBe(false)
    expect(asc).not.toContain('Melrivic 1')
  })
  it('returns office departments + company vessels for EBASCO and TSTI', () => {
    expect(departmentsForCompany('EBASCO')).toEqual([...officeDepartments, ...vesselsByCompany.EBASCO])
    expect(departmentsForCompany('TSTI')).toEqual([...officeDepartments, ...vesselsByCompany.TSTI])
    expect(departmentsForCompany('EBASCO')).toContain('Teller')
    expect(departmentsForCompany('EBASCO')).toContain('Melrivic 1')
    expect(departmentsForCompany('TSTI')).toContain('Manoling 2 (LCT)')
  })
  it('uses the live vessel list once loaded (so deleted vessels disappear)', () => {
    const list = departmentsForCompany('ASC', ['Manoling 1', 'MV Custom Vessel'])
    expect(list).toContain('Manoling 1')
    expect(list).toContain('MV Custom Vessel')
    expect(list).not.toContain('Alexander 1')
  })
})

describe('nextEmployeeNo', () => {
  it('continues the company-wide number and uses the hire year', () => {
    expect(nextEmployeeNo(['AZN-2015-0114', 'AZN-2022-0261', 'AZN-2026-0177'], '2026-10-04')).toBe('AZN-2026-0262')
    expect(nextEmployeeNo(['AZN-2022-0261'], '2027-01-05')).toBe('AZN-2027-0262')
  })
  it('ignores numbers in other formats and starts at 0001 when there are none', () => {
    expect(nextEmployeeNo(['TEMP-1', 'azn-2024-0009 '], '2026-10-04')).toBe('AZN-2026-0010')
    expect(nextEmployeeNo([], '2026-10-04')).toBe('AZN-2026-0001')
  })
  it('keeps growing past 9999', () => {
    expect(nextEmployeeNo(['AZN-2026-9999'], '2026-10-04')).toBe('AZN-2026-10000')
  })
})
