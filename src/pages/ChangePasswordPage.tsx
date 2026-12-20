import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, Check, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { api } from '@/services/api'
import { useAuth } from '@/store/auth'
import { meetsPasswordRules, passwordRules } from '@/lib/passwordRules'
import { cn } from '@/lib/cn'

const inputClass = 'h-10.5 rounded-full border-line bg-surface px-4.5 text-sm shadow-none focus:border-primary'

/**
 * Shown instead of the app after signing in with a temporary password (a new staff account, or one HR reset).
 * aznar-api also refuses every other APAY request until this is done.
 */
export function ChangePasswordPage() {
  const session = useAuth((s) => s.session)
  const setSession = useAuth((s) => s.setSession)
  const logout = useAuth((s) => s.logout)
  const navigate = useNavigate()
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [touched, setTouched] = useState(false)

  const change = useMutation({
    mutationFn: () => api.changePassword(current, password),
    onSuccess: (r) => {
      if (!session) return
      setSession({ ...session, token: r.token, mustChangePassword: false })
      navigate('/app', { replace: true })
    },
  })

  if (!session) return <Navigate to="/login" replace />
  if (!session.mustChangePassword) return <Navigate to="/app" replace />

  const missingCurrent = touched && !current ? 'Enter the temporary password from HR' : undefined
  const weak = touched && !meetsPasswordRules(password) ? 'Choose a password that meets every rule below' : undefined
  const same = touched && password && password === current ? 'Choose a password different from the temporary one' : undefined
  const mismatch = touched && confirm !== password ? 'Passwords don’t match' : undefined
  const firstName = session.user.name.split(' ')[0]

  return (
    <>
      <h1 className="text-[clamp(1.45rem,2.8dvh,1.75rem)] font-semibold tracking-tight text-navy">Choose a new password</h1>
      <p className="mt-1.5 text-xs text-muted sm:text-sm">
        Welcome, {firstName}! You signed in with a temporary password. Set your own before using APAY.
      </p>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          setTouched(true)
          if (current && meetsPasswordRules(password) && password !== current && confirm === password) change.mutate()
        }}
        className="mt-[clamp(1rem,2.4dvh,1.5rem)] space-y-3"
      >
        <div>
          <PasswordInput
            hideLeadingIcon
            aria-label="Temporary password"
            autoComplete="current-password"
            autoFocus
            placeholder="Temporary password"
            className={inputClass}
            value={current}
            onChange={(e) => setCurrent(e.target.value)}
          />
          {missingCurrent && <p className="mt-1 pl-4 text-xs font-medium text-danger">{missingCurrent}</p>}
        </div>

        <div>
          <PasswordInput
            hideLeadingIcon
            aria-label="New password"
            autoComplete="new-password"
            placeholder="New password"
            className={inputClass}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {(weak ?? same) && <p className="mt-1 pl-4 text-xs font-medium text-danger">{weak ?? same}</p>}
          <ul className="mt-2 space-y-0.5 pl-3" aria-label="Password requirements">
            {passwordRules.map((r) => {
              const met = r.test(password)
              return (
                <li key={r.label} className={cn('flex items-center gap-1.5 text-[11px] font-medium', met ? 'text-success' : 'text-muted')}>
                  {met ? <Check className="size-3" /> : <span className="inline-block size-3 text-center">•</span>}
                  {r.label}
                </li>
              )
            })}
          </ul>
        </div>

        <div>
          <PasswordInput
            hideLeadingIcon
            aria-label="Confirm new password"
            autoComplete="new-password"
            placeholder="Confirm new password"
            className={inputClass}
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {mismatch && <p className="mt-1 pl-4 text-xs font-medium text-danger">{mismatch}</p>}
        </div>

        {change.isError && (
          <p className="flex gap-2 rounded-2xl bg-danger-50 px-3.5 py-2.5 text-xs font-medium text-danger">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>{change.error.message}</span>
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full rounded-full bg-gradient-to-r from-[#1557e0] via-[#1f6bf5] to-[#0ea5e9] text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(21,87,224,0.58)] hover:brightness-105"
          disabled={change.isPending}
        >
          {change.isPending ? 'Saving…' : 'Save and continue'}
        </Button>
      </form>

      <button
        type="button"
        onClick={() => {
          logout()
          navigate('/login', { replace: true })
        }}
        className="mx-auto mt-4 flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-primary"
      >
        <LogOut className="size-3.5" /> Sign out
      </button>
    </>
  )
}
