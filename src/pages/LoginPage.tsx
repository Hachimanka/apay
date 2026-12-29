import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { useMutation } from '@tanstack/react-query'
import { CheckCircle2, LogIn } from 'lucide-react'
import { startWorkspaceReveal } from '@/components/shared/WorkspaceReveal'
import { Button } from '@/components/ui/Button'
import { Input } from '@/components/ui/Field'
import { PasswordInput } from '@/components/ui/PasswordInput'
import { api, isMockApi } from '@/services/api'
import { useAuth } from '@/store/auth'

const schema = z.object({
  email: z.email('Enter your work email'),
  password: z.string().min(6, 'At least 6 characters'),
})

type FormValues = z.infer<typeof schema>

type LoginState = { passwordReset?: boolean } | null

export function LoginPage() {
  const session = useAuth((s) => s.session)
  const setSession = useAuth((s) => s.setSession)
  const navigate = useNavigate()
  const state = useLocation().state as LoginState

  const login = useMutation({
    mutationFn: (v: FormValues) => api.login(v.email, v.password),
    onSuccess: (s) => {
      // Signing in always continues to the company picker
      startWorkspaceReveal(
        () => {
          setSession(s)
          navigate('/select-company', { replace: true })
        },
        { messages: ['Signing you in…', 'Loading your companies…'], preload: () => import('@/pages/SelectCompanyPage') },
      )
    },
  })

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm<FormValues>({
    resolver: zodResolver(schema),
    defaultValues: isMockApi ? { email: 'hr@aznar.com', password: 'demo1234' } : undefined,
  })
  const email = watch('email')

  if (session) return <Navigate to="/select-company" replace />

  return (
    <>
      <h1 className="text-[clamp(1.45rem,2.8dvh,1.75rem)] font-semibold tracking-tight text-navy">Sign In</h1>

      <div className="mt-[clamp(1rem,2.4dvh,1.5rem)]">
        {state?.passwordReset && (
          <p className="mb-4 flex items-center gap-2 rounded-2xl bg-success-50 px-4 py-2.5 text-xs font-medium text-success">
            <CheckCircle2 className="size-4 shrink-0" /> Your password was changed. Sign in with the new one.
          </p>
        )}

        <form onSubmit={handleSubmit((v) => login.mutate(v))} className="space-y-3">
          <div>
            <Input
              type="email"
              aria-label="Work email"
              autoComplete="username"
              autoFocus
              placeholder="Work email"
              className="h-11 rounded-full border-line bg-surface px-4.5 text-sm shadow-none focus:border-primary"
              {...register('email')}
            />
            {errors.email && <p className="mt-1 pl-4 text-xs font-medium text-danger">{errors.email.message}</p>}
          </div>

          <div>
            <PasswordInput
              hideLeadingIcon
              aria-label="Password"
              autoComplete="current-password"
              placeholder="Password"
              className="h-11 rounded-full border-line bg-surface px-4.5 text-sm shadow-none focus:border-primary"
              {...register('password')}
            />
            {errors.password && <p className="mt-1 pl-4 text-xs font-medium text-danger">{errors.password.message}</p>}
          </div>

          <div className="pt-0.5 pl-3">
            <Link to="/forgot-password" state={{ email }} className="text-xs font-semibold text-primary transition-colors hover:underline">
              Forgot password?
            </Link>
          </div>

          {login.isError && <p className="pl-3 text-xs font-medium text-danger">{login.error.message}</p>}

          <Button
            type="submit"
            size="lg"
            disabled={login.isPending}
            className="mt-1.5 h-11 w-full rounded-full bg-gradient-to-r from-[#1557e0] via-[#1f6bf5] to-[#0ea5e9] text-sm font-semibold text-white shadow-[0_14px_30px_-10px_rgba(21,87,224,0.58)] hover:brightness-105"
          >
            <LogIn className="size-4" aria-hidden />
            <span>{login.isPending ? 'Signing in…' : 'Sign In'}</span>
          </Button>
        </form>

        {isMockApi && (
          <p className="mt-5 rounded-2xl bg-primary-50 px-3.5 py-2.5 text-center text-[11px] text-primary">
            Demo mode: any email and password works.
          </p>
        )}
      </div>
    </>
  )
}
