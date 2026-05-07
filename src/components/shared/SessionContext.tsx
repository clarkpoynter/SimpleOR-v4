// =============================================================================
// components/shared/SessionContext.tsx
// Provides the session user (role, facilityId, displayName) to all client
// components via React Context.
//
// The context is populated ONCE from the server in the root (app) layout
// and passed down as a prop. Client components call useSession() to read it.
//
// This avoids client-side Supabase calls just to get the current role —
// which would add a waterfall and flicker.
// =============================================================================
'use client'

import { createContext, useContext, type ReactNode } from 'react'
import type { SessionUser } from '@/lib/auth/session'
import { hasPermission, hasAnyPermission, type Permission } from '@/types/roles'

type SessionContextValue = {
  user: SessionUser
  can: (permission: Permission) => boolean
  canAny: (permissions: Permission[]) => boolean
}

const SessionContext = createContext<SessionContextValue | null>(null)

export function SessionProvider({
  user,
  children,
}: {
  user: SessionUser
  children: ReactNode
}) {
  const value: SessionContextValue = {
    user,
    can: (permission) => hasPermission(user.role, permission),
    canAny: (permissions) => hasAnyPermission(user.role, permissions),
  }

  return (
    <SessionContext.Provider value={value}>
      {children}
    </SessionContext.Provider>
  )
}

// ---------------------------------------------------------------------------
// useSession — consume session in any client component
// ---------------------------------------------------------------------------
export function useSession(): SessionContextValue {
  const ctx = useContext(SessionContext)
  if (!ctx) {
    throw new Error('useSession must be used inside <SessionProvider>')
  }
  return ctx
}
