// app/(auth)/login/page.tsx
import { redirect } from 'next/navigation'
import { getProfile, getRoleHomeRoute } from '@/lib/auth/session'
import { LoginForm } from './LoginForm'

export const metadata = { title: 'Sign In — SimpleOR' }

export default async function LoginPage({
  searchParams,
}: {
  searchParams: { next?: string; error?: string }
}) {
  const profile = await getProfile()
  if (profile) redirect(getRoleHomeRoute(profile.role))

  return (
    <div className="min-h-screen flex" style={{ background: 'hsl(220 18% 10%)' }}>
      {/* Left panel — branding */}
      <div className="hidden lg:flex flex-col justify-between w-96 shrink-0 p-10"
           style={{ background: 'hsl(220 20% 8%)', borderRight: '1px solid hsl(220 15% 16%)' }}>
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
               style={{ background: 'hsl(var(--primary))' }}>
            <svg className="w-4.5 h-4.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
          </div>
          <span className="text-white font-semibold text-base">SimpleOR</span>
        </div>

        <div>
          <blockquote className="text-sm leading-relaxed" style={{ color: 'hsl(220 10% 55%)' }}>
            "Upstream accountability starts with accurate preparation. SimpleOR makes gaps visible before they reach the OR."
          </blockquote>
          <div className="mt-6 space-y-3">
            {[
              'SPD tray preparation tracking',
              'Case cart verification',
              'In-room workflow accountability',
              'Missing item root-cause tracing',
            ].map((item) => (
              <div key={item} className="flex items-center gap-2.5">
                <div className="w-1.5 h-1.5 rounded-full shrink-0" style={{ background: 'hsl(var(--primary))' }} />
                <span className="text-xs" style={{ color: 'hsl(220 10% 60%)' }}>{item}</span>
              </div>
            ))}
          </div>
        </div>

        <p className="text-[11px]" style={{ color: 'hsl(220 10% 40%)' }}>
          SimpleOR · Surgical workflow accountability
        </p>
      </div>

      {/* Right panel — form */}
      <div className="flex-1 flex flex-col items-center justify-center p-6">
        {/* Mobile logo */}
        <div className="lg:hidden flex items-center gap-2.5 mb-10">
          <div className="w-8 h-8 rounded-lg flex items-center justify-center"
               style={{ background: 'hsl(var(--primary))' }}>
            <svg className="w-4.5 h-4.5 text-white" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
              <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-3 7h3m-3 4h3m-6-4h.01M9 16h.01" />
            </svg>
          </div>
          <span className="text-white font-semibold text-lg">SimpleOR</span>
        </div>

        <div className="w-full max-w-sm">
          <div className="mb-7">
            <h1 className="text-2xl font-semibold text-white">Sign in</h1>
            <p className="mt-1.5 text-sm" style={{ color: 'hsl(220 10% 55%)' }}>
              Enter your credentials to access your facility.
            </p>
          </div>
          <LoginForm next={searchParams.next} error={searchParams.error} />
        </div>
      </div>
    </div>
  )
}
