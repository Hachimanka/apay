import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useMutation } from '@tanstack/react-query'
import { MailCheck } from 'lucide-react'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { api } from '@/services/api'

const RESEND_COOLDOWN_S = 60
const validEmail = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s)

/** Step 1 of "Forgot password?": email a one-time reset link. Reads the same whether or not the account exists. */
export function ForgotPasswordPage() {
  const initial = (useLocation().state as { email?: string } | null)?.email ?? ''
  const [email, setEmail] = useState(initial)
  const [error, setError] = useState<string | null>(null)
  const [sentTo, setSentTo] = useState<string | null>(null)
  const [cooldown, setCooldown] = useState(0)

  useEffect(() => {
    if (cooldown <= 0) return
    const t = window.setTimeout(() => setCooldown((s) => s - 1), 1000)
    return () => window.clearTimeout(t)
  }, [cooldown])

  const send = useMutation({
    mutationFn: (target: string) => api.requestPasswordReset(target),
    onSuccess: (_, target) => {
      setSentTo(target)
      setCooldown(RESEND_COOLDOWN_S)
    },
  })

  if (sentTo) {
    return (
      <>
        <h1 className="text-[clamp(1.65rem,3.2dvh,2.05rem)] font-semibold tracking-tight text-navy">Check your email</h1>
        <p className="mt-1.5 text-xs text-muted sm:text-sm">Use the link we sent to choose a new password.</p>

        <div className="mt-[clamp(1.25rem,3dvh,1.75rem)]">
          <div className="flex gap-3 rounded-2xl bg-success-50 p-4">
            <MailCheck className="mt-0.5 size-5 shrink-0 text-success" />
            <p className="text-xs leading-relaxed text-ink sm:text-sm">
              If <b className="break-all text-navy">{sentTo}</b> belongs to an APAY account, a reset link is on its way. It works once and expires in
              30 minutes.
            </p>
          </div>
          <p className="mt-3.5 text-xs text-muted">Nothing after a few minutes? Check your spam folder, or resend it.</p>
          {send.isError && <p className="mt-3 text-xs font-medium text-danger">{send.error.message}</p>}
          <Button
            className="mt-5 h-12 w-full rounded-full"
            size="lg"
            variant="outline"
            disabled={send.isPending || cooldown > 0}
            onClick={() => send.mutate(sentTo)}
          >
            {send.isPending ? 'Sending…' : cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend link'}
          </Button>
        </div>
      </>
    )
  }

  return (
    <>
      <h1 className="text-[clamp(1.45rem,2.8dvh,1.75rem)] font-semibold tracking-tight text-navy">Reset password</h1>
      <p className="mt-1.5 text-xs text-muted sm:text-sm">Enter your work email and we’ll send you a link to choose a new password.</p>

      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          const target = email.trim()
          if (!validEmail(target)) return setError('Enter your work email, like name@aznar.com.')
          setError(null)
          send.mutate(target)
        }}
        className="mt-[clamp(1.25rem,3dvh,1.75rem)] space-y-3.5"
      >
        <div>
          <Input
            type="email"
            aria-label="Work email"
            autoComplete="username"
            autoFocus
            placeholder="Work email"
            className="h-11 rounded-full border-line bg-surface px-4.5 text-sm shadow-none focus:border-primary"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
          {error && <p className="mt-1.5 pl-4 text-xs font-medium text-danger">{error}</p>}
        </div>

        {send.isError && <p className="pl-3 text-xs font-medium text-danger">{send.error.message}</p>}

        <Button
          type="submit"
          size="lg"
          className="h-11 w-full rounded-full bg-gradient-to-r from-[#1557e0] via-[#1f6bf5] to-[#0ea5e9] text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(21,87,224,0.58)] hover:brightness-105"
          disabled={send.isPending}
        >
          {send.isPending ? 'Sending…' : 'Send reset link'}
        </Button>
      </form>
    </>
  )
}
