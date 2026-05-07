// =============================================================================
// lib/supabase/client.ts
// Browser-side Supabase client — safe to import in 'use client' files.
// Creates a singleton so we don't instantiate multiple GoTrueClient instances.
// =============================================================================
import { createBrowserClient } from '@supabase/ssr'
import type { Database } from '@/types/database'

let client: ReturnType<typeof createBrowserClient<Database>> | null = null

export function createSupabaseBrowserClient() {
  if (!client) {
    client = createBrowserClient<Database>(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
    )
  }
  return client
}
