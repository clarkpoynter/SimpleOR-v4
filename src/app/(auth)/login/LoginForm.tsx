'use client'
// app/(auth)/login/LoginForm.tsx

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createSupabaseBrowserClient } from '@/lib/supabase/client'
import { Eye, EyeOff, Loader2, AlertCircle } from 'lucide-react'
import { cn } from '@/lib/utils'

type LoginFormProps = {
  next?:  string
  error?: string  // URL param error (e.g. session expired)
}

export function LoginForm({ next, error: urlError }: LoginFormProps) {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(urlError ?? null)

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!email.trim() || !password) return
    setError(null)
    setLoading(true)

    const supabase = createSupabaseBrowserClient()
    const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })

    if (authError) {
      setLoading(false)
      if (authError.message.includes('Invalid login credentials')) {
        setError('Invalid email or password. Check your credentials and try again.')
      } else if (authError.message.includes('Email not confirmed')) {
        setError('Please verify your email address before signing in.')
      } else {
        setError('Sign in failed. Please try again.')
      }
      return
    }

    // router.refresh() re-triggers the server layout to pick up the new session cookie
    router.push(next && next.startsWith('/') ? next : '/dashboard')
    router.refresh()
  }

  const inputBase = cn(
    'w-full rounded-lg px-3.5 py-3 text-sm text-white outline-none transition-all tap-target',
    'placeholder:text-[hsl(220_10%_40%)]',
  )
  const inputStyle = {
    background: 'hsl(220 18% 14%)',
    border: '1px solid hsl(220 15% 22%)',
  }
  const inputFocusStyle = {
    // handled via focus-visible ring in tailwind
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      {/* Error banner */}
      {error && (
        <div className="flex items-start gap-2.5 rounded-lg px-3.5 py-3 text-sm"
             style={{ background: 'hsl(0 60% 15%)', border: '1px solid hsl(0 60% 25%)', color: 'hsl(0 72% 70%)' }}>
          <AlertCircle className="w-4 h-4 mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Email */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: 'hsl(220 10% 65%)' }}>
          Email address
        </label>
        <input
          type="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="you@facility.org"
          required
          autoComplete="email"
          autoFocus
          className={inputBase}
          style={inputStyle}
        />
      </div>

      {/* Password */}
      <div className="space-y-1.5">
        <label className="text-xs font-medium" style={{ color: 'hsl(220 10% 65%)' }}>
          Password
        </label>
        <div className="relative">
          <input
            type={showPassword ? 'text' : 'password'}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
            required
            autoComplete="current-password"
            className={cn(inputBase, 'pr-10')}
            style={inputStyle}
          />
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="absolute right-3 top-1/2 -translate-y-1/2 tap-target flex items-center justify-center"
            style={{ color: 'hsl(220 10% 50%)' }}
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </button>
        </div>
      </div>

      {/* Submit */}
      <button
        type="submit"
        disabled={loading || !email || !password}
        className="w-full rounded-lg py-3 text-sm font-semibold text-white tap-target
                   flex items-center justify-center gap-2
                   transition-opacity duration-100
                   disabled:opacity-50 disabled:cursor-not-allowed"
        style={{ background: 'hsl(var(--primary))' }}
      >
        {loading && <Loader2 className="w-4 h-4 animate-spin" />}
        {loading ? 'Signing in…' : 'Sign in'}
      </button>

      {/* Footer */}
      <p className="text-center text-xs" style={{ color: 'hsl(220 10% 45%)' }}>
        Contact your facility admin if you need access.
      </p>
    </form>
  )
}
