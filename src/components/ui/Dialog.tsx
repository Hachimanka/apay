import type { ReactNode } from 'react'
import * as RD from '@radix-ui/react-dialog'
import { X } from 'lucide-react'

type DialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  description?: string
  children: ReactNode
  /** Wider modal on desktop */
  wide?: boolean
}

/** Bottom sheet on phones, centered modal on desktop. */
/** The EmployeePicker menu is portaled outside the dialog; interacting with it must not close the dialog */
const inPickerMenu = (e: Event) => {
  if ((e.target as HTMLElement | null)?.closest?.('[data-employee-picker-menu]')) e.preventDefault()
}

export function Dialog({ open, onOpenChange, title, description, children, wide }: DialogProps) {
  return (
    <RD.Root open={open} onOpenChange={onOpenChange}>
      <RD.Portal>
        <RD.Overlay className="fixed inset-0 z-50 bg-navy/40 backdrop-blur-sm dark:bg-black/60" />
        {/* Bottom padding: 1.5rem, or the phone home-bar inset when larger — same as AZONE (a plain safe-area class would set it to 0 on desktop) */}
        <RD.Content
          onPointerDownOutside={inPickerMenu}
          onFocusOutside={inPickerMenu}
          className={`fixed inset-x-0 bottom-0 z-50 max-h-[92dvh] overflow-y-auto rounded-t-3xl bg-surface p-6 pb-[max(1.5rem,env(safe-area-inset-bottom))] shadow-float [scrollbar-width:none] [&::-webkit-scrollbar]:hidden sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-3xl`}
        >
          <div className="mb-5 flex items-start justify-between gap-4">
            <div>
              <RD.Title className="text-lg font-bold text-navy">{title}</RD.Title>
              <RD.Description className={description ? 'mt-1 text-sm text-muted' : 'sr-only'}>{description ?? title}</RD.Description>
            </div>
            <RD.Close className="rounded-full p-1.5 text-muted hover:bg-primary-50 hover:text-primary" aria-label="Close">
              <X className="size-5" />
            </RD.Close>
          </div>
          {children}
        </RD.Content>
      </RD.Portal>
    </RD.Root>
  )
}
