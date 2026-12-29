import type { Company } from '@/lib/companies'
import { useVessels } from '@/services/queries'
import { officeDepartments, vesselsForCompany } from './employeeForm'

type Props = {
  /** Active company. Vessels are scoped per company (or across all companies when `allCompanies` is true). */
  company?: Company | null
  allCompanies?: boolean
  /** Current record value — kept selectable even if it is not in the standard list. */
  current?: string | null
  /** Optional headcounts per department (shown as `Name (N)` when > 0, e.g. in Announcements). */
  counts?: ReadonlyMap<string, number>
}

/** Grouped `<optgroup>` / `<option>` items for office departments and company vessels. */
export function DepartmentOptions({ company, allCompanies, current, counts }: Props) {
  const { data: liveVessels } = useVessels()
  const activeLiveNames = liveVessels !== undefined ? liveVessels.filter((v) => v.status !== 'sold').map((v) => v.name) : undefined
  const vesselOptions = vesselsForCompany(company, activeLiveNames, allCompanies)

  const standard = new Set<string>([...officeDepartments, ...vesselOptions])

  const extras: string[] = []
  if (current && !standard.has(current)) extras.push(current)
  if (counts) {
    for (const name of counts.keys()) {
      if (name && !standard.has(name) && !extras.includes(name)) extras.push(name)
    }
  }
  extras.sort((a, b) => a.localeCompare(b))

  const label = (name: string) => {
    const n = counts?.get(name) ?? 0
    return n > 0 ? `${name} (${n})` : name
  }

  return (
    <>
      <optgroup label="Departments">
        {officeDepartments.map((d) => (
          <option key={d} value={d}>
            {label(d)}
          </option>
        ))}
      </optgroup>
      {vesselOptions.length > 0 && (
        <optgroup label={company && !allCompanies ? `Vessels (${company})` : 'Vessels'}>
          {vesselOptions.map((v) => (
            <option key={v} value={v}>
              {label(v)}
            </option>
          ))}
        </optgroup>
      )}
      {extras.length > 0 && (
        <optgroup label="Other">
          {extras.map((d) => (
            <option key={d} value={d}>
              {label(d)}
            </option>
          ))}
        </optgroup>
      )}
    </>
  )
}
