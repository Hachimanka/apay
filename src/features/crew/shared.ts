import type { BadgeTone } from '@/components/ui/Badge'
import type { CadetStage, CrewRotationStatus, DisembarkReason, Vessel, VesselType } from '@/services/types'
import { manilaToday } from '@/lib/timeRecords'

/** Common shipboard ranks, offered as suggestions (any rank can be typed) */
export const ranks = [
  'Master',
  'Chief Mate',
  'Second Mate',
  'Third Mate',
  'Chief Engineer',
  'Second Engineer',
  'Third Engineer',
  'Fourth Engineer',
  'Electrician',
  'Bosun',
  'Able Seaman',
  'Ordinary Seaman',
  'Fitter',
  'Oiler',
  'Wiper',
  'Chief Cook',
  'Messman',
  'Purser',
  'Deck Cadet',
  'Engine Cadet',
]

export const vesselTypeLabels: Record<VesselType, string> = {
  roro: 'RoRo',
  passenger: 'Passenger',
  cargo: 'General cargo',
  container: 'Container',
  tanker: 'Tanker',
  bulk: 'Bulk carrier',
  tug: 'Tug',
  other: 'Other',
}

export const vesselStatusMeta: Record<Vessel['status'], { label: string; tone: BadgeTone }> = {
  active: { label: 'Active', tone: 'success' },
  drydock: { label: 'Drydock', tone: 'warning' },
  laid_up: { label: 'Laid up', tone: 'neutral' },
  sold: { label: 'Sold', tone: 'neutral' },
}

export const disembarkReasonLabels: Record<DisembarkReason, string> = {
  end_of_contract: 'End of contract',
  transfer: 'Transfer',
  vacation: 'Vacation',
  medical: 'Medical',
  emergency: 'Emergency',
  termination: 'Termination',
  other: 'Other',
}

export const rotationStatusMeta: Record<CrewRotationStatus, { label: string; tone: BadgeTone }> = {
  planned: { label: 'Planned', tone: 'primary' },
  completed: { label: 'Completed', tone: 'success' },
  cancelled: { label: 'Cancelled', tone: 'neutral' },
}

export const cadetStageMeta: Record<CadetStage, { label: string; tone: BadgeTone }> = {
  applicant: { label: 'Applicant', tone: 'neutral' },
  screening: { label: 'Screening', tone: 'primary' },
  accepted: { label: 'Accepted', tone: 'violet' },
  onboard: { label: 'Onboard', tone: 'warning' },
  completed: { label: 'Completed', tone: 'success' },
  hired: { label: 'Hired', tone: 'success' },
  dropped: { label: 'Dropped', tone: 'danger' },
}

/** Allowed next stages (mirrors the API) */
export const nextCadetStages: Record<CadetStage, CadetStage[]> = {
  applicant: ['screening', 'dropped'],
  screening: ['accepted', 'dropped'],
  accepted: ['onboard', 'dropped'],
  onboard: ['completed', 'dropped'],
  completed: ['hired', 'dropped'],
  hired: [],
  dropped: ['applicant'],
}

export const courseLabels = { bsmt: 'BSMT (deck)', bsmare: 'BSMarE (engine)', other: 'Other' } as const

/** Whole days from today to `iso` (negative = past) */
export function daysFromToday(iso: string) {
  return Math.round((Date.parse(iso) - Date.parse(manilaToday())) / 864e5)
}

export function whenLabel(iso: string) {
  const d = daysFromToday(iso)
  if (d === 0) return 'Today'
  if (d === 1) return 'Tomorrow'
  if (d === -1) return 'Yesterday'
  return d > 0 ? `In ${d} days` : `${-d} days ago`
}

export const errorText = (e: unknown) => (e instanceof Error ? e.message : e ? String(e) : '')
