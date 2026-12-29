/**
 * Clean animated Monolith canvas: soft drifting aurora light orbs + continuously
 * gliding architectural dot-matrix grid. Shared by AuthLayout and ApayLoader.
 */
export function MonolithBackdrop({ className }: { className?: string }) {
  return (
    <div aria-hidden className={className ?? 'pointer-events-none fixed inset-0 overflow-hidden select-none'}>
      {/* Soft drifting aurora light orbs */}
      <div
        className="absolute -top-[18vh] -left-[12vw] size-[56vmax] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-primary)_22%,transparent)_0%,color-mix(in_srgb,var(--color-primary)_6%,transparent)_45%,transparent_72%)] blur-3xl will-change-transform dark:bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-primary)_30%,transparent)_0%,color-mix(in_srgb,var(--color-primary)_8%,transparent)_46%,transparent_72%)]"
        style={{ animation: 'auth-orb-a 18s ease-in-out infinite' }}
      />
      <div
        className="absolute -right-[14vw] -bottom-[20vh] size-[52vmax] rounded-full bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-primary-400)_22%,transparent)_0%,color-mix(in_srgb,var(--color-primary)_5%,transparent)_48%,transparent_72%)] blur-3xl will-change-transform dark:bg-[radial-gradient(circle,color-mix(in_srgb,var(--color-primary-400)_22%,transparent)_0%,color-mix(in_srgb,var(--color-primary)_6%,transparent)_48%,transparent_72%)]"
        style={{ animation: 'auth-orb-b 22s ease-in-out infinite' }}
      />
      <div
        className="absolute bottom-[6vh] -left-[8vw] size-[38vmax] rounded-full bg-[radial-gradient(circle,rgba(99,102,241,0.16)_0%,transparent_70%)] blur-3xl will-change-transform dark:bg-[radial-gradient(circle,rgba(129,140,248,0.18)_0%,transparent_70%)]"
        style={{ animation: 'auth-orb-c 25s ease-in-out infinite' }}
      />

      {/* Continuously drifting architectural dot-matrix */}
      <div
        className="absolute inset-0"
        style={{
          maskImage: 'radial-gradient(ellipse 82% 76% at 50% 50%, #000 35%, transparent 100%)',
          WebkitMaskImage: 'radial-gradient(ellipse 82% 76% at 50% 50%, #000 35%, transparent 100%)',
        }}
      >
        <div
          className="auth-dot-grid absolute -inset-8 will-change-transform"
          style={{ animation: 'auth-grid-drift 5.5s linear infinite' }}
        />
      </div>
    </div>
  )
}
