import { useEffect, useState } from 'react'
import { formatDistanceToNowStrict } from 'date-fns'
import { Check, Clock, Copy, KeyRound, Plus, RotateCcw, Save, ShieldCheck, UserCog, UserMinus, UserCheck } from 'lucide-react'
import { Avatar } from '@/components/ui/Avatar'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { Field, Input, Select } from '@/components/ui/Field'
import { Skeleton } from '@/components/ui/Misc'
import { allPermissions, permissionLabel, roleLabels, type Permission } from '@/lib/permissions'
import { useAccess, useAccessMutations, type OtherRole, type RoleMatrix } from '@/services/platform'
import type { Role } from '@/services/types'
import { useAuth } from '@/store/auth'
import { cn } from '@/lib/cn'

const otherRoles: OtherRole[] = ['payroll_admin', 'finance', 'management']
const errorText = (e: unknown) => (e instanceof Error ? e.message : 'Something went wrong')

/** Settings → Access rights (checklist #85): which roles may do what, and who has a staff account. Only HR edits it. */
export function AccessRights() {
  const { data } = useAccess()
  const { saveRoles } = useAccessMutations()
  const isHr = useAuth((s) => s.session?.user.role) === 'hr'
  const [matrix, setMatrix] = useState<RoleMatrix | null>(null)

  useEffect(() => {
    if (data) setMatrix(data.matrix)
  }, [data])

  const permissions = data?.permissions?.length ? data.permissions : allPermissions
  const dirty = !!data && !!matrix && JSON.stringify(data.matrix) !== JSON.stringify(matrix)

  const toggle = (r: OtherRole, p: Permission) =>
    matrix && setMatrix({ ...matrix, [r]: matrix[r].includes(p) ? matrix[r].filter((x) => x !== p) : [...matrix[r], p] })

  const toggleAllForRole = (r: OtherRole) => {
    if (!matrix || !isHr) return
    const allOn = matrix[r].length === permissions.length
    setMatrix({ ...matrix, [r]: allOn ? [] : [...permissions] })
  }

  return (
    <div className="grid gap-5 xl:grid-cols-12">
      {/* Left: Role Permission Matrix */}
      <div className="card overflow-hidden xl:col-span-7">
        <div className="flex flex-col gap-3 border-b border-line px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary">
              <KeyRound className="size-4.5" />
            </span>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[15px] font-extrabold text-navy">Role permissions</h2>
                {dirty && (
                  <span className="rounded-full bg-warning-50 px-2 py-0.5 text-[10px] font-bold text-warning">
                    Unsaved changes
                  </span>
                )}
              </div>
              <p className="text-xs text-muted">
                HR always has full access. Roles with zero rights cannot sign in to APAY.
              </p>
            </div>
          </div>

          {isHr && (
            <div className="flex shrink-0 items-center gap-2">
              {dirty && data && (
                <Button size="sm" variant="ghost" onClick={() => setMatrix(data.matrix)}>
                  <RotateCcw className="size-3.5" /> Reset
                </Button>
              )}
              <Button size="sm" disabled={!dirty || saveRoles.isPending} onClick={() => matrix && saveRoles.mutate(matrix)}>
                {saveRoles.isSuccess && !dirty ? <Check className="size-3.5" /> : <Save className="size-3.5" />}
                {saveRoles.isPending ? 'Saving…' : saveRoles.isSuccess && !dirty ? 'Saved' : 'Save rights'}
              </Button>
            </div>
          )}
        </div>

        {!matrix ? (
          <div className="p-5">
            <Skeleton className="h-72" />
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-line bg-bg/60 text-[10.5px] font-bold tracking-wider text-muted uppercase">
                  <th className="py-3 pr-3 pl-5">Permission</th>
                  <th className="px-2.5 py-3 text-center whitespace-nowrap">
                    <span className="block">HR</span>
                    <span className="mt-0.5 inline-block rounded-full bg-success-50 px-1.5 py-0.25 text-[9.5px] font-bold text-success normal-case">
                      All
                    </span>
                  </th>
                  {otherRoles.map((r) => {
                    const count = matrix[r].length
                    const allOn = count === permissions.length
                    return (
                      <th key={r} className="px-2.5 py-3 text-center whitespace-nowrap">
                        <span className="block">{roleLabels[r]}</span>
                        {isHr ? (
                          <button
                            type="button"
                            onClick={() => toggleAllForRole(r)}
                            title={allOn ? `Clear all for ${roleLabels[r]}` : `Grant all to ${roleLabels[r]}`}
                            className={cn(
                              'mt-0.5 inline-block rounded-full px-1.5 py-0.25 text-[9.5px] font-bold normal-case tabular-nums transition',
                              count > 0
                                ? 'bg-primary-50 text-primary hover:bg-primary-100'
                                : 'bg-surface text-muted hover:bg-primary-50 hover:text-primary',
                            )}
                          >
                            {count}/{permissions.length}
                          </button>
                        ) : (
                          <span className="mt-0.5 inline-block rounded-full bg-surface px-1.5 py-0.25 text-[9.5px] font-bold text-muted normal-case tabular-nums">
                            {count}/{permissions.length}
                          </span>
                        )}
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {permissions.map((p) => {
                  const label = permissionLabel(p, data?.permissionLabels)
                  return (
                  <tr key={p} className="transition hover:bg-primary-50/30">
                    <td className="py-2.5 pr-3 pl-5 font-medium text-ink">{label}</td>
                    <td className="px-2.5 py-2.5 text-center">
                      <span
                        aria-label="Allowed"
                        className="mx-auto inline-flex size-5 items-center justify-center rounded-md bg-success-50 text-success"
                      >
                        <Check className="size-3.5" />
                      </span>
                    </td>
                    {otherRoles.map((r) => {
                      const checked = matrix[r].includes(p)
                      return (
                        <td key={r} className="px-2.5 py-2.5 text-center">
                          <button
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            aria-label={`${roleLabels[r]}: ${label}`}
                            disabled={!isHr}
                            onClick={() => toggle(r, p)}
                            className={cn(
                              'mx-auto inline-flex size-5 items-center justify-center rounded-md border transition',
                              checked
                                ? 'border-primary bg-primary text-white shadow-2xs'
                                : 'border-line bg-surface text-transparent hover:border-primary/50',
                              !isHr && 'cursor-not-allowed opacity-60',
                            )}
                          >
                            <Check className="size-3.5" />
                          </button>
                        </td>
                      )
                    })}
                  </tr>
                  )
                })}
              </tbody>
            </table>
            {saveRoles.isError && <p className="px-5 py-3 text-xs font-medium text-danger">{errorText(saveRoles.error)}</p>}
          </div>
        )}
      </div>

      {/* Right: Staff Accounts Card */}
      <div className="xl:col-span-5">
        <StaffAccounts />
      </div>
    </div>
  )
}

function StaffAccounts() {
  const { data } = useAccess()
  const { updateAccount } = useAccessMutations()
  const me = useAuth((s) => s.session?.user.id)
  const isHr = useAuth((s) => s.session?.user.role) === 'hr'
  const [adding, setAdding] = useState(false)

  const accounts = data?.accounts ?? []
  const activeCount = accounts.filter((a) => a.active).length

  return (
    <div className="card overflow-hidden">
      <div className="flex items-center justify-between gap-3 border-b border-line px-5 py-4">
        <div className="flex items-center gap-2.5">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-violet-50 text-violet-600 dark:bg-violet-950/40 dark:text-violet-300">
            <UserCog className="size-4.5" />
          </span>
          <div>
            <h2 className="text-[15px] font-extrabold text-navy">Staff accounts</h2>
            <p className="text-xs text-muted tabular-nums">
              {activeCount} active of {accounts.length} APAY account{accounts.length === 1 ? '' : 's'}
            </p>
          </div>
        </div>

        {isHr && (
          <Button size="sm" variant="soft" onClick={() => setAdding(true)}>
            <Plus className="size-3.5" /> Add staff
          </Button>
        )}
      </div>

      <ul className="divide-y divide-line">
        {accounts.map((a) => {
          const canEdit = isHr && a.id !== me
          return (
            <li
              key={a.id}
              className={cn('px-5 py-4 transition hover:bg-bg/40', !a.active && 'bg-bg/30 opacity-75')}
            >
              {/* Row 1: Full-width Avatar + Name + Email + Status Badge (never crushes text) */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={a.name} className="size-10 shrink-0 text-xs ring-2" />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <p className="truncate text-[14px] font-bold text-navy">{a.name}</p>
                      {a.id === me && (
                        <span className="shrink-0 rounded-full bg-primary-50 px-2 py-0.25 text-[10px] font-bold text-primary">
                          You
                        </span>
                      )}
                      {!a.active && (
                        <span className="shrink-0 rounded-full bg-danger-50 px-2 py-0.25 text-[10px] font-bold text-danger">
                          Inactive
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-muted">{a.email}</p>
                  </div>
                </div>

                {!canEdit && (
                  <Badge size="sm" tone={a.role === 'hr' ? 'primary' : 'neutral'} className="mt-0.5 shrink-0">
                    <ShieldCheck className="size-3" /> {roleLabels[a.role]}
                  </Badge>
                )}
              </div>

              {/* Last sign-in meta line */}
              <p className="mt-2 flex items-center gap-1.5 pl-13 text-[11px] text-muted">
                <Clock className="size-3 shrink-0 opacity-75" />
                <span>
                  {a.lastLoginAt
                    ? `Last sign-in ${formatDistanceToNowStrict(new Date(a.lastLoginAt), { addSuffix: true })}`
                    : 'Never signed in'}
                </span>
              </p>

              {/* Row 2: Dedicated Full-Width Role & Status Controls (for editable accounts) */}
              {canEdit && (
                <div className="mt-3 flex items-center gap-2 pl-13">
                  <Select
                    aria-label={`Role of ${a.name}`}
                    className="h-8.5 min-w-0 flex-1 py-0 text-xs font-medium"
                    value={a.role}
                    onChange={(e) => updateAccount.mutate({ id: a.id, role: e.target.value as Role | 'employee' })}
                  >
                    {(['hr', ...otherRoles] as Role[]).map((r) => (
                      <option key={r} value={r}>
                        {roleLabels[r]}
                      </option>
                    ))}
                    {a.employeeId && <option value="employee">AZONE only (remove)</option>}
                  </Select>

                  <Button
                    size="sm"
                    variant="outline"
                    className={cn(
                      'h-8.5 shrink-0 px-3 text-xs',
                      a.active
                        ? 'text-ink hover:border-danger/40 hover:bg-danger-50 hover:text-danger'
                        : 'border-success/40 bg-success-50/50 text-success hover:bg-success-50',
                    )}
                    onClick={() => updateAccount.mutate({ id: a.id, active: !a.active })}
                  >
                    {a.active ? (
                      <>
                        <UserMinus className="size-3.5" /> Deactivate
                      </>
                    ) : (
                      <>
                        <UserCheck className="size-3.5" /> Reactivate
                      </>
                    )}
                  </Button>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      {updateAccount.isError && <p className="px-5 py-3 text-xs font-medium text-danger">{errorText(updateAccount.error)}</p>}
      {adding && <AddAccount onClose={() => setAdding(false)} />}
    </div>
  )
}

function AddAccount({ onClose }: { onClose: () => void }) {
  const { addAccount } = useAccessMutations()
  const [v, setV] = useState({ name: '', email: '', title: '', role: 'finance' as Role })
  const [result, setResult] = useState<{ email: string; temporaryPassword: string | null } | null>(null)
  const [copied, setCopied] = useState(false)

  if (result)
    return (
      <Dialog open onOpenChange={(o) => !o && onClose()} title="Account ready">
        {result.temporaryPassword ? (
          <div className="space-y-3 text-sm">
            <p className="text-muted">Give this temporary password to the person. It’s shown only once, and APAY asks them to choose their own the first time they sign in.</p>
            <div className="flex items-center gap-2 rounded-xl border border-line bg-bg px-4 py-3 font-mono text-base text-navy">
              <span className="flex-1">{result.temporaryPassword}</span>
              <button
                aria-label="Copy password"
                className="rounded-lg p-1.5 text-muted hover:text-primary"
                onClick={() => navigator.clipboard.writeText(result.temporaryPassword!).then(() => setCopied(true))}
              >
                {copied ? <Check className="size-4" /> : <Copy className="size-4" />}
              </button>
            </div>
            <p className="text-xs text-muted">They sign in to APAY with {result.email}.</p>
          </div>
        ) : (
          <p className="text-sm text-muted">
            {result.email} already had an AZONE account, so they keep their own password and can now also sign in to APAY.
          </p>
        )}
        <Button className="mt-5 w-full" onClick={onClose}>
          Done
        </Button>
      </Dialog>
    )

  return (
    <Dialog
      open
      onOpenChange={(o) => !o && onClose()}
      title="Add staff account"
      description="An employee’s work email gives their existing AZONE account APAY access too."
    >
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={async (e) => {
          e.preventDefault()
          const r = await addAccount.mutateAsync(v)
          setResult({ email: r.account.email, temporaryPassword: r.temporaryPassword })
        }}
      >
        <Field label="Name">
          <Input required minLength={2} value={v.name} onChange={(e) => setV({ ...v, name: e.target.value })} />
        </Field>
        <Field label="Email">
          <Input required type="email" value={v.email} onChange={(e) => setV({ ...v, email: e.target.value })} />
        </Field>
        <Field label="Job title">
          <Input value={v.title} onChange={(e) => setV({ ...v, title: e.target.value })} />
        </Field>
        <Field label="Role">
          <Select value={v.role} onChange={(e) => setV({ ...v, role: e.target.value as Role })}>
            {(['hr', ...otherRoles] as Role[]).map((r) => (
              <option key={r} value={r}>
                {roleLabels[r]}
              </option>
            ))}
          </Select>
        </Field>
        {addAccount.isError && <p className="col-span-2 text-sm text-danger">{errorText(addAccount.error)}</p>}
        <Button type="submit" className="col-span-2" disabled={addAccount.isPending}>
          {addAccount.isPending ? 'Adding…' : 'Add account'}
        </Button>
      </form>
    </Dialog>
  )
}
