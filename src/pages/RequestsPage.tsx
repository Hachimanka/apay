import { useMemo, useState } from 'react'
import { Check, UserPlus, X } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import {
  useDecideLeave,
  useDecideOvertime,
  useDecideRequest,
  useDecideRequests,
  useEmployees,
  useLeaves,
  useOvertime,
  useRequests,
} from '@/services/queries'
import { FileRequestDialog } from '@/features/requests/FileRequestDialog'
import { overtimeReady } from '@/features/requests/filings'
import {
  ApproveOvertimeDialog,
  ConfirmDecisionDialog,
  RequestDialog,
  buildRequestRows,
  otKindLabel,
  type RequestRow,
  type Source,
} from '@/features/requests/shared'
import { RequestCards } from '@/features/requests/RequestCards'
import type { ApprovalStatus, AzoneRequest } from '@/services/types'
import { useAuth } from '@/store/auth'
import { can } from '@/lib/permissions'
import { dailyRate, sum } from '@/lib/payroll'

export { otKindLabel }

/** One inbox for everything employees send from AZONE: leaves, overtime, time filings and other requests. */
export function RequestsPage() {
  const leaves = useLeaves()
  const ot = useOvertime()
  const requests = useRequests()
  const employees = useEmployees()
  const decideLeave = useDecideLeave()
  const decideOt = useDecideOvertime()
  const decideRequest = useDecideRequest()
  const decideMany = useDecideRequests()
  const role = useAuth((s) => s.session?.user.role)
  const canDecide = can(role, 'overtime.decide')
  const canFile = can(role, 'attendance.manage')

  const [source, setSource] = useState<Source | 'all'>('all')
  const [status, setStatus] = useState<ApprovalStatus | 'all'>('pending')
  const [search, setSearch] = useState('')
  const [picked, setPicked] = useState<string[]>([])
  const [open, setOpen] = useState<RequestRow | null>(null)
  const [confirming, setConfirming] = useState<{ rows: RequestRow[]; action: 'approved' | 'rejected'; bulk?: boolean } | null>(null)
  const [approvingOt, setApprovingOt] = useState<AzoneRequest | null>(null)
  const [filing, setFiling] = useState(false)
  const [ticked, setTicked] = useState<Set<string>>(new Set())
  const [bulkNote, setBulkNote] = useState<string | null>(null)

  const all = useMemo(
    () => buildRequestRows(leaves.data, ot.data, requests.data, employees.data),
    [leaves.data, ot.data, requests.data, employees.data],
  )

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return all.filter((r) => {
      if (source !== 'all' && r.source !== source) return false
      if (status !== 'all' && r.status !== status) return false
      if (picked.length > 0 && !picked.includes(r.employeeId)) return false
      if (q) {
        const hay = `${r.employeeName} ${r.department} ${r.type} ${r.summary}`.toLowerCase()
        if (!hay.includes(q)) return false
      }
      return true
    })
  }, [all, source, status, picked, search])

  const pending = useMemo(() => all.filter((r) => r.status === 'pending'), [all])

  const stats = useMemo(() => {
    const approvedUnpaid = all.filter((r) => r.leave && r.status === 'approved' && !r.leave.paid)
    const unpaidTotal = sum(
      approvedUnpaid.map((r) => {
        const b = employees.data?.find((e) => e.id === r.employeeId)?.monthlyBasic
        return b ? dailyRate(b).times(r.leave!.days).toFixed(2) : '0'
      }),
    )
    const approvedOtHours = all
      .filter((r) => r.status === 'approved' && r.impact?.tone === 'success')
      .reduce((s, r) => s + (r.overtime?.hours ?? r.request?.overtime?.hours ?? 0), 0)

    return { waiting: pending.length, unpaidTotal, approvedOtHours }
  }, [all, pending.length, employees.data])

  const employeeOptions = useMemo(
    () =>
      (employees.data ?? [])
        .filter((e) => e.status !== 'resigned')
        .map((e) => ({ id: e.id, name: e.fullName, department: e.department })),
    [employees.data],
  )

  const busy = decideLeave.isPending || decideOt.isPending || decideRequest.isPending || decideMany.isPending
  const error = decideLeave.error ?? decideOt.error ?? decideRequest.error ?? decideMany.error
  const loading = leaves.isLoading || ot.isLoading || requests.isLoading || employees.isLoading

  function requestDecision(row: RequestRow, to: 'approved' | 'rejected') {
    if (row.request?.kind === 'overtime' && to === 'approved' && !overtimeReady(row.request)) {
      setOpen(null)
      return setApprovingOt(row.request)
    }
    setOpen(null)
    setConfirming({ rows: [row], action: to })
  }

  function executeSingleDecision(row: RequestRow, to: 'approved' | 'rejected') {
    const done = () => {
      setConfirming(null)
      setOpen(null)
    }
    if (row.leave) decideLeave.mutate({ id: row.id, status: to }, { onSuccess: done })
    else if (row.overtime) decideOt.mutate({ id: row.id, status: to }, { onSuccess: done })
    else decideRequest.mutate({ id: row.id, status: to }, { onSuccess: done })
  }

  const tickable = useMemo(() => shown.filter((r) => r.status === 'pending'), [shown])
  const tickedRows = useMemo(() => tickable.filter((r) => ticked.has(r.key)), [tickable, ticked])

  const toggleTick = (key: string) =>
    setTicked((t) => {
      const n = new Set(t)
      if (n.has(key)) n.delete(key)
      else n.add(key)
      return n
    })

  const toggleAllTicks = (checked: boolean) => setTicked(checked ? new Set(tickable.map((r) => r.key)) : new Set())

  async function decideTicked(to: 'approved' | 'rejected') {
    setBulkNote(null)
    const failed: string[] = []
    const reqs = tickedRows.filter((r) => r.request)
    if (reqs.length) {
      const { results } = await decideMany.mutateAsync({ ids: reqs.map((r) => r.id), status: to })
      for (const res of results.filter((x) => !x.ok)) {
        const row = reqs.find((r) => r.id === res.id)
        failed.push(`${row?.employeeName} · ${row?.type}: ${res.error}`)
      }
    }
    for (const r of tickedRows.filter((x) => !x.request)) {
      try {
        if (r.leave) await decideLeave.mutateAsync({ id: r.id, status: to })
        else await decideOt.mutateAsync({ id: r.id, status: to })
      } catch (e) {
        failed.push(`${r.employeeName} · ${r.type}: ${e instanceof Error ? e.message : 'Failed'}`)
      }
    }
    setTicked(new Set())
    setConfirming(null)
    const ok = tickedRows.length - failed.length
    setBulkNote(`${ok} ${to}.${failed.length ? ` ${failed.length} not done — ${failed.join('; ')}` : ''}`)
  }

  return (
    <div className="space-y-3.5">
      {/* Compact responsive header */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-end sm:justify-between">
        <div className="min-w-0">
          <p className="text-[10.5px] font-bold tracking-wider text-muted uppercase">People & Time</p>
          <h1 className="mt-0.5 text-xl font-bold tracking-tight text-navy sm:text-[22px] lg:text-2xl">Requests</h1>
          <p className="mt-0.5 text-xs text-muted">
            Leaves, overtime, time filings and employee requests from AZONE. Decisions sync automatically to payroll & DTR.
          </p>
        </div>

        {canFile && (
          <div className="flex shrink-0 items-center gap-2">
            <Button size="sm" className="h-9 px-3.5 text-xs sm:text-[13px]" onClick={() => setFiling(true)}>
              <UserPlus className="size-3.5" /> File for employee
            </Button>
          </div>
        )}
      </div>

      {error && <p className="rounded-xl bg-danger-50 px-4 py-2.5 text-xs font-medium text-danger">{error.message}</p>}
      {bulkNote && <p className="rounded-xl bg-primary-50 px-4 py-2.5 text-xs font-medium text-primary">{bulkNote}</p>}

      {/* Bulk selection bar */}
      {tickedRows.length > 0 && (
        <div className="card flex flex-wrap items-center gap-2 border-primary/30 bg-primary-50/40 px-4 py-2.5">
          <span className="mr-auto text-xs font-bold text-navy sm:text-[13px]">{tickedRows.length} selected</span>
          <Button size="sm" variant="ghost" className="h-8 text-xs" onClick={() => setTicked(new Set())}>
            Clear
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-8 border-danger/30 text-xs text-danger hover:border-danger hover:bg-danger-50"
            disabled={busy}
            onClick={() => setConfirming({ rows: tickedRows, action: 'rejected', bulk: true })}
          >
            <X className="size-3.5" /> Reject selected
          </Button>
          <Button
            size="sm"
            className="h-8 text-xs"
            disabled={busy}
            onClick={() => setConfirming({ rows: tickedRows, action: 'approved', bulk: true })}
          >
            <Check className="size-3.5" /> Approve selected
          </Button>
        </div>
      )}

      <RequestCards
        all={all}
        shown={shown}
        pending={pending}
        stats={stats}
        loading={loading}
        canDecide={canDecide}
        busy={busy}
        source={source}
        setSource={setSource}
        status={status}
        setStatus={setStatus}
        search={search}
        setSearch={setSearch}
        picked={picked}
        setPicked={setPicked}
        employeeOptions={employeeOptions}
        ticked={ticked}
        tickable={tickable}
        toggleTick={toggleTick}
        toggleAllTicks={toggleAllTicks}
        onOpenRow={setOpen}
        onDecide={requestDecision}
      />

      {open && (
        <RequestDialog
          row={open}
          canDecide={canDecide}
          busy={busy}
          onDecide={(to) => requestDecision(open, to)}
          onClose={() => setOpen(null)}
        />
      )}
      {confirming && (
        <ConfirmDecisionDialog
          rows={confirming.rows}
          action={confirming.action}
          busy={busy}
          error={error?.message}
          onConfirm={() => {
            if (confirming.bulk) void decideTicked(confirming.action)
            else executeSingleDecision(confirming.rows[0], confirming.action)
          }}
          onClose={() => setConfirming(null)}
        />
      )}
      {filing && <FileRequestDialog onClose={() => setFiling(false)} />}
      {approvingOt && (
        <ApproveOvertimeDialog
          request={approvingOt}
          busy={decideRequest.isPending}
          error={decideRequest.error?.message}
          onApprove={(o) =>
            decideRequest.mutate(
              { id: approvingOt.id, status: 'approved', overtime: o },
              {
                onSuccess: () => {
                  setApprovingOt(null)
                  setOpen(null)
                },
              },
            )
          }
          onClose={() => setApprovingOt(null)}
        />
      )}
    </div>
  )
}
