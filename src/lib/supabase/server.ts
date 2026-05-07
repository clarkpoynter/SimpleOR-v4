// =============================================================================
// lib/supabase/server.ts
// Server-side Supabase client.
// Uses @supabase/ssr to read/write auth cookies correctly in App Router.
// Call this inside Server Components, Server Actions, and Route Handlers.
// NEVER import this in 'use client' files.
// =============================================================================
import 'server-only'
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'
import type { Database } from '@/types/database'

export function createSupabaseServerClient() {
  const cookieStore = cookies()

  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // setAll called from a Server Component — cookies cannot be set.
            // Middleware handles session refresh instead.
          }
        },
      },
    }
  )
}

// ---------------------------------------------------------------------------
// Service-role client — bypasses RLS.
// Use ONLY in trusted server contexts (migrations, admin jobs).
// Never expose the service role key to the client.
// ---------------------------------------------------------------------------
export function createSupabaseServiceClient() {
  return createServerClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!,
    {
      cookies: { getAll: () => [], setAll: () => {} },
      auth: { persistSession: false },
    }
  )
}
