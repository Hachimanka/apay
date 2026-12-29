import { useNavigate } from 'react-router-dom'
import { useQueryClient } from '@tanstack/react-query'
import { startCompanyReveal } from '@/components/shared/WorkspaceReveal'
import type { Company } from '@/lib/companies'
import { useAuth } from '@/store/auth'
import { rememberLastCompany, useCompany } from '@/store/company'

/**
 * Open a company (from the picker) or switch to another one (from the sidebar): plays the company loading screen,
 * drops every cached screen of the previous company, then lands on the new company's dashboard.
 */
export function useOpenCompany() {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const userId = useAuth((s) => s.session?.user.id)

  return (company: Company, mode: 'open' | 'switch') =>
    startCompanyReveal(company, mode, () => {
      useCompany.getState().setCompany(company)
      queryClient.clear()
      if (userId) rememberLastCompany(userId, company)
      navigate('/app', { replace: true })
    })
}
