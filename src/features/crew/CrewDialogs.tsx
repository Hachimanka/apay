import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { Dialog } from '@/components/ui/Dialog'
import { Button } from '@/components/ui/Button'
import { Field, Input, Select, Textarea } from '@/components/ui/Field'
import { EmployeePicker } from '@/components/shared/EmployeePicker'
import { useCrew, useEmployees, useShippingMutations, useVessels } from '@/services/queries'
import type { Cadet, CadetInput, CrewRotation, CrewStint, DisembarkReason, Vessel, VesselInput, VesselType } from '@/services/types'
import { manilaToday } from '@/lib/timeRecords'
import { formatDate } from '@/lib/format'
import { courseLabels, disembarkReasonLabels, errorText, ranks, vesselStatusMeta, vesselTypeLabels } from './shared'

function RankInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <>
      <Input list="crew-ranks" value={value} onChange={(e) => onChange(e.target.value)} placeholder="e.g. Able Seaman" required minLength={2} />
      <datalist id="crew-ranks">
        {ranks.map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
    </>
  )
}

function Footer({ error, busy, disabled, onCancel, submit }: { error?: unknown; busy: boolean; disabled?: boolean; onCancel: () => void; submit: ReactNode }) {
  return (
    <>
      {error ? <p className="rounded-xl bg-danger-50 px-3 py-2 text-sm font-medium text-danger">{errorText(error)}</p> : null}
      <div className="flex justify-end gap-2 pt-1">
        <Button type="button" variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={busy || disabled}>
          {busy ? 'Saving…' : submit}
        </Button>
      </div>
    </>
  )
}

const useActiveEmployees = () => {
  const { data } = useEmployees()
  return useMemo(() => (data ?? []).filter((e) => e.status !== 'resigned'), [data])
}

const activeVessels = (vs: Vessel[] | undefined, keep?: string) => (vs ?? []).filter((v) => v.status !== 'sold' || v.id === keep)

/* ---------------------------------- Vessel ---------------------------------- */

const blankVessel: VesselInput = {
  name: '',
  imoNo: '',
  type: 'roro',
  flag: 'Philippines',
  grossTonnage: null,
  homePort: '',
  complement: null,
  status: 'active',
  notes: '',
}

export function VesselDialog({ vessel, onClose }: { vessel: Vessel | 'new'; onClose: () => void }) {
  const { saveVessel } = useShippingMutations()
  const [v, setV] = useState<VesselInput>(vessel === 'new' ? blankVessel : { ...vessel })
  const set = <K extends keyof VesselInput>(k: K, val: VesselInput[K]) => setV((s) => ({ ...s, [k]: val }))
  const num = (s: string) => (s.trim() === '' ? null : Number(s))

  function submit(e: FormEvent) {
    e.preventDefault()
    saveVessel.mutate(v, { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={vessel === 'new' ? 'Add vessel' : `Edit ${vessel.name}`} description="Crew complement drives the open-positions count.">
      <form onSubmit={submit} className="space-y-4">
        <Field label="Vessel name">
          <Input value={v.name} onChange={(e) => set('name', e.target.value)} placeholder="MV Aznar Star" required minLength={2} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Type">
            <Select value={v.type} onChange={(e) => set('type', e.target.value as VesselType)}>
              {Object.entries(vesselTypeLabels).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={v.status} onChange={(e) => set('status', e.target.value as Vessel['status'])}>
              {Object.entries(vesselStatusMeta).map(([k, m]) => (
                <option key={k} value={k}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Crew complement">
            <Input type="number" min={0} value={v.complement ?? ''} onChange={(e) => set('complement', num(e.target.value))} placeholder="How many crew it needs" />
          </Field>
          <Field label="Home port">
            <Input value={v.homePort} onChange={(e) => set('homePort', e.target.value)} placeholder="Cebu" />
          </Field>
          <Field label="IMO number">
            <Input value={v.imoNo} onChange={(e) => set('imoNo', e.target.value)} placeholder="7 digits" pattern="\d{7}" />
          </Field>
          <Field label="Gross tonnage">
            <Input type="number" min={0} step="any" value={v.grossTonnage ?? ''} onChange={(e) => set('grossTonnage', num(e.target.value))} />
          </Field>
        </div>
        <Field label="Notes">
          <Textarea value={v.notes} onChange={(e) => set('notes', e.target.value)} className="min-h-16" />
        </Field>
        <Footer error={saveVessel.error} busy={saveVessel.isPending} onCancel={onClose} submit={vessel === 'new' ? 'Add vessel' : 'Save'} />
      </form>
    </Dialog>
  )
}

/* ---------------------------------- Stint ---------------------------------- */

/** Record an embarkation, or correct an existing stint */
export function StintDialog({ stint, vesselId, employeeId, onClose }: { stint?: CrewStint; vesselId?: string; employeeId?: string; onClose: () => void }) {
  const { saveStint } = useShippingMutations()
  const employees = useActiveEmployees()
  const vessels = useVessels()
  const [s, setS] = useState({
    employeeId: stint?.employeeId ?? employeeId ?? '',
    vesselId: stint?.vesselId ?? vesselId ?? '',
    rank: stint?.rank ?? '',
    embarkDate: stint?.embarkDate ?? manilaToday(),
    embarkPort: stint?.embarkPort ?? '',
    disembarkDate: stint?.disembarkDate ?? '',
    disembarkPort: stint?.disembarkPort ?? '',
    disembarkReason: (stint?.disembarkReason ?? '') as DisembarkReason | '',
    remarks: stint?.remarks ?? '',
  })
  const set = <K extends keyof typeof s>(k: K, val: (typeof s)[K]) => setS((x) => ({ ...x, [k]: val }))

  function submit(e: FormEvent) {
    e.preventDefault()
    saveStint.mutate(
      { ...s, id: stint?.id, disembarkDate: s.disembarkDate || null, disembarkReason: s.disembarkReason || null },
      { onSuccess: onClose },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={stint ? 'Edit crew record' : 'Embark crew'} description={stint ? `${stint.employeeName} · ${stint.vesselName}` : 'Record a seafarer boarding a vessel.'}>
      <form onSubmit={submit} className="space-y-4">
        {!stint && (
          <Field label="Seafarer">
            <EmployeePicker employees={employees} value={s.employeeId} onChange={(id) => set('employeeId', id)} />
          </Field>
        )}
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vessel">
            <Select value={s.vesselId} onChange={(e) => set('vesselId', e.target.value)} required>
              <option value="">Choose…</option>
              {activeVessels(vessels.data, s.vesselId).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Rank">
            <RankInput value={s.rank} onChange={(v) => set('rank', v)} />
          </Field>
          <Field label="Embarked on">
            <Input type="date" value={s.embarkDate} onChange={(e) => set('embarkDate', e.target.value)} required />
          </Field>
          <Field label="Port">
            <Input value={s.embarkPort} onChange={(e) => set('embarkPort', e.target.value)} placeholder="Cebu" />
          </Field>
          {stint && !stint.aboard && (
            <>
              <Field label="Disembarked on">
                <Input type="date" value={s.disembarkDate} onChange={(e) => set('disembarkDate', e.target.value)} required />
              </Field>
              <Field label="Reason">
                <Select value={s.disembarkReason} onChange={(e) => set('disembarkReason', e.target.value as DisembarkReason)} required>
                  {Object.entries(disembarkReasonLabels).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </Select>
              </Field>
            </>
          )}
        </div>
        <Field label="Remarks">
          <Textarea value={s.remarks} onChange={(e) => set('remarks', e.target.value)} className="min-h-16" />
        </Field>
        <Footer error={saveStint.error} busy={saveStint.isPending} disabled={!s.employeeId} onCancel={onClose} submit={stint ? 'Save' : 'Embark'} />
      </form>
    </Dialog>
  )
}

/* -------------------------------- Disembark -------------------------------- */

export function DisembarkDialog({ stint, onClose }: { stint: CrewStint; onClose: () => void }) {
  const { disembark } = useShippingMutations()
  const vessels = useVessels()
  const [date, setDate] = useState(manilaToday())
  const [port, setPort] = useState('')
  const [reason, setReason] = useState<DisembarkReason>('end_of_contract')
  const [remarks, setRemarks] = useState(stint.remarks)
  const [transferTo, setTransferTo] = useState('')
  const [rank, setRank] = useState(stint.rank)

  function submit(e: FormEvent) {
    e.preventDefault()
    disembark.mutate(
      { id: stint.id, input: { date, port, reason: transferTo ? 'transfer' : reason, remarks, transferTo: transferTo ? { vesselId: transferTo, rank } : undefined } },
      { onSuccess: onClose },
    )
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Disembark / transfer" description={`${stint.employeeName} · ${stint.rank} on ${stint.vesselName}, aboard since ${formatDate(stint.embarkDate)}`}>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Date">
            <Input type="date" value={date} min={stint.embarkDate} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Port">
            <Input value={port} onChange={(e) => setPort(e.target.value)} placeholder="Cebu" />
          </Field>
          <Field label="Transfer to another vessel?">
            <Select value={transferTo} onChange={(e) => setTransferTo(e.target.value)}>
              <option value="">No — disembark only</option>
              {activeVessels(vessels.data)
                .filter((v) => v.id !== stint.vesselId)
                .map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))}
            </Select>
          </Field>
          {transferTo ? (
            <Field label="Rank on the new vessel">
              <RankInput value={rank} onChange={setRank} />
            </Field>
          ) : (
            <Field label="Reason">
              <Select value={reason} onChange={(e) => setReason(e.target.value as DisembarkReason)}>
                {Object.entries(disembarkReasonLabels)
                  .filter(([k]) => k !== 'transfer')
                  .map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
              </Select>
            </Field>
          )}
        </div>
        <Field label="Remarks">
          <Textarea value={remarks} onChange={(e) => setRemarks(e.target.value)} className="min-h-16" />
        </Field>
        <Footer error={disembark.error} busy={disembark.isPending} onCancel={onClose} submit={transferTo ? 'Transfer' : 'Disembark'} />
      </form>
    </Dialog>
  )
}

/* ------------------------------- Crew change ------------------------------- */

/** Plan a crew change: who is relieved (optional), who joins (optional = open slot), when and where */
export function RotationDialog({ rotation, relieve, onClose }: { rotation?: CrewRotation; relieve?: CrewStint; onClose: () => void }) {
  const { saveRotation } = useShippingMutations()
  const employees = useActiveEmployees()
  const vessels = useVessels()
  const aboard = useCrew({ aboard: true })
  const [r, setR] = useState({
    vesselId: rotation?.vesselId ?? relieve?.vesselId ?? '',
    rank: rotation?.rank ?? relieve?.rank ?? '',
    plannedDate: rotation?.plannedDate ?? manilaToday(),
    port: rotation?.port ?? '',
    joiningEmployeeId: rotation?.joiningEmployeeId ?? '',
    relievesId: rotation?.relievesId ?? relieve?.id ?? '',
    remarks: rotation?.remarks ?? '',
  })
  const set = <K extends keyof typeof r>(k: K, val: (typeof r)[K]) => setR((x) => ({ ...x, [k]: val }))
  const onVessel = (aboard.data ?? []).filter((c) => c.vesselId === r.vesselId)
  const joinerChoices = employees.filter((e) => e.id !== onVessel.find((c) => c.id === r.relievesId)?.employeeId)

  function submit(e: FormEvent) {
    e.preventDefault()
    saveRotation.mutate(
      { ...r, id: rotation?.id, joiningEmployeeId: r.joiningEmployeeId || null, relievesId: r.relievesId || null },
      { onSuccess: onClose },
    )
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title={rotation ? 'Edit crew change' : 'Plan crew change'}
      description="Leave “Joining” empty to keep it as an open slot until someone is lined up."
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Vessel">
            <Select
              value={r.vesselId}
              onChange={(e) => setR((x) => ({ ...x, vesselId: e.target.value, relievesId: '' }))}
              required
              disabled={!!relieve}
            >
              <option value="">Choose…</option>
              {activeVessels(vessels.data, r.vesselId).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Crew change date">
            <Input type="date" value={r.plannedDate} onChange={(e) => set('plannedDate', e.target.value)} required />
          </Field>
          <Field label="Relieving">
            <Select
              value={r.relievesId}
              onChange={(e) => {
                const s = onVessel.find((c) => c.id === e.target.value)
                setR((x) => ({ ...x, relievesId: e.target.value, rank: s?.rank ?? x.rank }))
              }}
              disabled={!r.vesselId || !!relieve}
            >
              <option value="">Nobody — additional crew</option>
              {onVessel.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.employeeName} · {c.rank} · {c.days}d aboard
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Rank">
            <RankInput value={r.rank} onChange={(v) => set('rank', v)} />
          </Field>
          <Field label="Port">
            <Input value={r.port} onChange={(e) => set('port', e.target.value)} placeholder="Cebu" />
          </Field>
        </div>
        <Field label="Joining (optional)">
          <div className="flex gap-2">
            <div className="min-w-0 flex-1">
              <EmployeePicker employees={joinerChoices} value={r.joiningEmployeeId} onChange={(id) => set('joiningEmployeeId', id)} placeholder="Open slot — search to line someone up…" />
            </div>
            {r.joiningEmployeeId && (
              <Button type="button" variant="ghost" size="sm" className="h-auto" onClick={() => set('joiningEmployeeId', '')}>
                Clear
              </Button>
            )}
          </div>
        </Field>
        <Field label="Remarks">
          <Textarea value={r.remarks} onChange={(e) => set('remarks', e.target.value)} className="min-h-16" />
        </Field>
        <Footer error={saveRotation.error} busy={saveRotation.isPending} onCancel={onClose} submit={rotation ? 'Save' : 'Plan crew change'} />
      </form>
    </Dialog>
  )
}

export function CompleteRotationDialog({ rotation, onClose }: { rotation: CrewRotation; onClose: () => void }) {
  const { completeRotation } = useShippingMutations()
  const today = manilaToday()
  const [date, setDate] = useState(rotation.plannedDate <= today ? rotation.plannedDate : today)
  const [port, setPort] = useState(rotation.port)

  function submit(e: FormEvent) {
    e.preventDefault()
    completeRotation.mutate({ id: rotation.id, input: { date, port } }, { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title="Complete crew change" description={`${rotation.vesselName} · ${rotation.rank}`}>
      <form onSubmit={submit} className="space-y-4">
        <ul className="space-y-1.5 rounded-2xl bg-bg p-4 text-sm">
          {rotation.relievesName && (
            <li>
              <span className="font-semibold text-navy">{rotation.relievesName}</span> <span className="text-muted">disembarks (end of contract)</span>
            </li>
          )}
          <li>
            <span className="font-semibold text-navy">{rotation.joiningName}</span> <span className="text-muted">embarks as {rotation.rank}</span>
          </li>
          <li className="text-xs text-muted">If they’re aboard another vessel now, that stint is closed as a transfer.</li>
        </ul>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Actual date">
            <Input type="date" value={date} max={today} onChange={(e) => setDate(e.target.value)} required />
          </Field>
          <Field label="Port">
            <Input value={port} onChange={(e) => setPort(e.target.value)} />
          </Field>
        </div>
        <Footer error={completeRotation.error} busy={completeRotation.isPending} onCancel={onClose} submit="Complete" />
      </form>
    </Dialog>
  )
}

/* ---------------------------------- Cadet ---------------------------------- */

const blankCadet: CadetInput = {
  firstName: '',
  middleName: '',
  lastName: '',
  email: '',
  phone: '',
  birthday: null,
  school: '',
  course: 'bsmt',
  batch: '',
  vesselId: null,
  embarkDate: null,
  disembarkDate: null,
  requiredSeaDays: 365,
  evaluation: '',
  employeeId: null,
  remarks: '',
}

export function CadetDialog({ cadet, onClose }: { cadet: Cadet | 'new'; onClose: () => void }) {
  const { saveCadet } = useShippingMutations()
  const vessels = useVessels()
  const employees = useActiveEmployees()
  const [c, setC] = useState<CadetInput>(() => {
    if (cadet === 'new') return blankCadet
    const { stage: _s, stageHistory: _h, vesselName: _v, seaDays: _d, seaProgress: _p, ...rest } = cadet
    return rest
  })
  const set = <K extends keyof CadetInput>(k: K, val: CadetInput[K]) => setC((x) => ({ ...x, [k]: val }))

  function submit(e: FormEvent) {
    e.preventDefault()
    saveCadet.mutate(c, { onSuccess: onClose })
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()} title={cadet === 'new' ? 'Add cadet' : `${c.firstName} ${c.lastName}`} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="First name">
            <Input value={c.firstName} onChange={(e) => set('firstName', e.target.value)} required />
          </Field>
          <Field label="Middle name">
            <Input value={c.middleName} onChange={(e) => set('middleName', e.target.value)} />
          </Field>
          <Field label="Last name">
            <Input value={c.lastName} onChange={(e) => set('lastName', e.target.value)} required />
          </Field>
          <Field label="Email">
            <Input type="email" value={c.email} onChange={(e) => set('email', e.target.value)} />
          </Field>
          <Field label="Phone">
            <Input value={c.phone} onChange={(e) => set('phone', e.target.value)} />
          </Field>
          <Field label="Birthday">
            <Input type="date" value={c.birthday ?? ''} onChange={(e) => set('birthday', e.target.value || null)} />
          </Field>
          <Field label="School">
            <Input value={c.school} onChange={(e) => set('school', e.target.value)} />
          </Field>
          <Field label="Course">
            <Select value={c.course} onChange={(e) => set('course', e.target.value as CadetInput['course'])}>
              {Object.entries(courseLabels).map(([k, l]) => (
                <option key={k} value={k}>
                  {l}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Batch">
            <Input value={c.batch} onChange={(e) => set('batch', e.target.value)} />
          </Field>
          <Field label="Training vessel">
            <Select value={c.vesselId ?? ''} onChange={(e) => set('vesselId', e.target.value || null)}>
              <option value="">—</option>
              {activeVessels(vessels.data, c.vesselId ?? undefined).map((v) => (
                <option key={v.id} value={v.id}>
                  {v.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Embarked">
            <Input type="date" value={c.embarkDate ?? ''} onChange={(e) => set('embarkDate', e.target.value || null)} />
          </Field>
          <Field label="Disembarked">
            <Input type="date" value={c.disembarkDate ?? ''} onChange={(e) => set('disembarkDate', e.target.value || null)} />
          </Field>
          <Field label="Required sea days">
            <Input type="number" min={1} value={c.requiredSeaDays} onChange={(e) => set('requiredSeaDays', Number(e.target.value) || 365)} />
          </Field>
        </div>
        <Field label="Linked employee (once hired)">
          <EmployeePicker employees={employees} value={c.employeeId ?? ''} onChange={(id) => set('employeeId', id || null)} placeholder="Add them in Employees first, then link here…" />
        </Field>
        <Field label="Onboard evaluation">
          <Textarea value={c.evaluation} onChange={(e) => set('evaluation', e.target.value)} className="min-h-16" />
        </Field>
        <Field label="Remarks">
          <Textarea value={c.remarks} onChange={(e) => set('remarks', e.target.value)} className="min-h-16" />
        </Field>
        <Footer error={saveCadet.error} busy={saveCadet.isPending} onCancel={onClose} submit={cadet === 'new' ? 'Add cadet' : 'Save'} />
      </form>
    </Dialog>
  )
}
