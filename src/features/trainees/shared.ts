import type { BadgeTone } from '@/components/ui/Badge'
import { readDate, readTime, slashOrder } from '@/lib/timeRecords'
import type { TraineeDay, TraineeDayInput, TraineeDayStatus, TraineeInput, TraineeKind, TraineeStatus } from '@/services/types'

export const kindLabels: Record<TraineeKind, string> = { apprentice: 'Apprentice', ojt: 'Internship / OJT' }

export const traineeStatusMeta: Record<TraineeStatus, { label: string; tone: BadgeTone }> = {
  ongoing: { label: 'Ongoing', tone: 'primary' },
  completed: { label: 'Completed', tone: 'success' },
  withdrawn: { label: 'Withdrawn', tone: 'neutral' },
}

export const dayStatusMeta: Record<TraineeDayStatus, { label: string; tone: BadgeTone }> = {
  present: { label: 'Present', tone: 'success' },
  absent: { label: 'Absent', tone: 'danger' },
  excused: { label: 'Excused', tone: 'warning' },
}

export const blankTrainee = (kind: TraineeKind): TraineeInput => ({
  kind,
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  phone: '',
  department: '',
  supervisor: '',
  startDate: '',
  endDate: null,
  status: 'ongoing',
  trade: '',
  agreementNo: '',
  school: '',
  course: '',
  coordinator: '',
  coordinatorContact: '',
  requiredHours: kind === 'ojt' ? 486 : null,
  remarks: '',
})

export const errorText = (e: unknown) => (e instanceof Error ? e.message : e ? String(e) : '')

export const formatHours = (h: number) => (Number.isInteger(h) ? String(h) : h.toFixed(2).replace(/0$/, ''))

export const dayToInput = ({ id: _id, minutes: _m, ...d }: TraineeDay): TraineeDayInput => d

/* ------------------------------- File import ------------------------------- */

type Cell = string | number | boolean | Date | null | undefined
type Column = 'date' | 'status' | 'timeIn' | 'breakOut' | 'breakIn' | 'timeOut' | 'remarks'

export const traineeTemplateColumns = ['Date', 'Status', 'Time In', 'Break Out', 'Break In', 'Time Out', 'Remarks'] as const

const aliases: Record<string, Column> = {
  date: 'date',
  day: 'date',
  status: 'status',
  timein: 'timeIn',
  in: 'timeIn',
  amin: 'timeIn',
  breakout: 'breakOut',
  lunchout: 'breakOut',
  amout: 'breakOut',
  breakin: 'breakIn',
  lunchin: 'breakIn',
  pmin: 'breakIn',
  timeout: 'timeOut',
  out: 'timeOut',
  pmout: 'timeOut',
  remarks: 'remarks',
  remark: 'remarks',
  notes: 'remarks',
}
const norm = (h: Cell) =>
  String(h ?? '')
    .toLowerCase()
    .replace(/[^a-z]/g, '')

const statusWords: Record<string, TraineeDayStatus> = {
  '': 'present',
  present: 'present',
  p: 'present',
  absent: 'absent',
  a: 'absent',
  excused: 'excused',
  e: 'excused',
  leave: 'excused',
}

/**
 * Read one trainee's days from a CSV/XLSX sheet: Date, Status (Present/Absent/Excused, blank = Present), Time In,
 * Break Out, Break In, Time Out, Remarks. Bad rows are reported and skipped; blank rows are ignored.
 */
export function readTraineeDays(sheet: Cell[][], today: string): { rows: TraineeDayInput[]; errors: string[] } {
  const headerAt = sheet.findIndex((r) => r.some((c) => aliases[norm(c)] === 'date'))
  if (headerAt < 0) return { rows: [], errors: ['No “Date” column found — download the template to see the expected columns.'] }
  const cols = new Map<Column, number>()
  sheet[headerAt].forEach((c, i) => {
    const k = aliases[norm(c)]
    if (k && !cols.has(k)) cols.set(k, i)
  })
  const body = sheet.slice(headerAt + 1)
  const get = (r: Cell[], k: Column) => (cols.has(k) ? r[cols.get(k)!] : null)
  const order = slashOrder(
    body.map((r) => get(r, 'date')),
    today,
    today,
  )
  if ('error' in order) return { rows: [], errors: [order.error] }

  const rows: TraineeDayInput[] = []
  const errors: string[] = []
  const seen = new Set<string>()
  body.forEach((r, i) => {
    const line = headerAt + i + 2
    if (r.every((c) => c == null || String(c).trim() === '')) return
    const date = readDate(get(r, 'date'), order.dayFirst)
    if (!date) return void errors.push(`Row ${line}: the date isn’t valid`)
    if (seen.has(date)) return void errors.push(`Row ${line}: ${date} appears more than once`)
    const status = statusWords[norm(get(r, 'status'))]
    if (!status) return void errors.push(`Row ${line}: status must be Present, Absent or Excused`)
    const times = (['timeIn', 'breakOut', 'breakIn', 'timeOut'] as const).map((k) => [k, readTime(get(r, k))] as const)
    const bad = times.find(([, v]) => v === undefined)
    if (bad) return void errors.push(`Row ${line}: a time isn’t valid (use 08:00 or 8:00 AM)`)
    seen.add(date)
    const t = Object.fromEntries(times) as Record<(typeof times)[number][0], string | null>
    rows.push({ date, status, ...(status === 'present' ? t : { timeIn: null, breakOut: null, breakIn: null, timeOut: null }), remarks: String(get(r, 'remarks') ?? '').trim() })
  })
  return { rows, errors }
}
