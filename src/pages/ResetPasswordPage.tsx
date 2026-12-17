import { useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { AlertTriangle, Check } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { api } from '@/services/api'
import { meetsPasswordRules, passwordRules } from '@/lib/passwordRules'
import { cn } from '@/lib/cn'

/** Step 2: opened from the emailed link (?token=…) to choose the new password. */
export function ResetPasswordPage() {
  const token = useSearchParams()[0].get('token') ?? ''
  const navigate = useNavigate()
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [touched, setTouched] = useState(false)

  const reset = useMutation({
    mutationFn: () => api.resetPassword(token, password),
    onSuccess: () => navigate('/login', { replace: true, state: { passwordReset: true } }),
  })

  if (!token) {
    return (
      <>
        <h1 className="text-[clamp(1.65rem,3.2dvh,2.05rem)] font-semibold tracking-tight text-navy">Link not valid</h1>
        <p className="mt-1.5 text-xs text-muted sm:text-sm">This page needs the link from your reset email.</p>
        <div className="mt-6">
          <Link to="/forgot-password" className="text-sm font-semibold text-primary hover:underline">
            Request a new reset link
          </Link>
        </div>
      </>
    )
  }

  const mismatch = touched && confirm !== password ? 'Passwords don’t match' : undefined
  const weak = touched && !meetsPasswordRules(password) ? 'Choose a password that meets every rule below' : undefined
  const expired = reset.isError && /invalid or has expired/i.test(reset.error.message)

  return (
    <>
      <h1 className="text-[clamp(1.45rem,2.8dvh,1.75rem)] font-semibold tracking-tight text-navy">New password</h1>
      <p className="mt-1.5 text-xs text-muted sm:text-sm">You’ll use it the next time you sign in to APAY.</p>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          setTouched(true)
          if (meetsPasswordRules(password) && confirm === password) reset.mutate()
        }}
        className="mt-[clamp(1rem,2.4dvh,1.5rem)] space-y-3"
      >
        <div>
          <PasswordInput
            hideLeadingIcon
            aria-label="New password"
            autoComplete="new-password"
            autoFocus
            placeholder="New password"
            className="h-10.5 rounded-full border-line bg-surface px-4.5 text-sm shadow-none focus:border-primary"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {weak && <p className="mt-1 pl-4 text-xs font-medium text-danger">{weak}</p>}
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
            className="h-10.5 rounded-full border-line bg-surface px-4.5 text-sm shadow-none focus:border-primary"
            value={confirm}
            onChange={(e) => setConfirm(e.target.value)}
          />
          {mismatch && <p className="mt-1 pl-4 text-xs font-medium text-danger">{mismatch}</p>}
        </div>

        {reset.isError && (
          <p className="flex gap-2 rounded-2xl bg-danger-50 px-3.5 py-2.5 text-xs font-medium text-danger">
            <AlertTriangle className="mt-0.5 size-4 shrink-0" />
            <span>
              {reset.error.message}{' '}
              {expired && (
                <Link to="/forgot-password" className="underline">
                  Send a new link
                </Link>
              )}
            </span>
          </p>
        )}

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full rounded-full bg-gradient-to-r from-[#1557e0] via-[#1f6bf5] to-[#0ea5e9] text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(21,87,224,0.58)] hover:brightness-105"
          disabled={reset.isPending}
        >
          {reset.isPending ? 'Saving…' : 'Save new password'}
        </Button>
      </form>
    </>
  )
}
