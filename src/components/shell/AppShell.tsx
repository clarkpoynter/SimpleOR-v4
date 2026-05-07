'use client'
// components/shell/AppShell.tsx
// Orchestrator component. Wraps all authenticated pages.
// Manages the mobile drawer open/close state.
// Receives facilityName and badge counts from the server layout.

import { useState } from 'react'
import { Sidebar } from './Sidebar'
import { TopHeader } from './TopHeader'
import { BottomTabBar, NavDrawer } from './MobileNav'
import type { SessionUser } from '@/lib/auth/session'

type AppShellProps = {
  user:             SessionUser
  facilityName:     string
  pendingApprovals: number
  activeCases:      number
  // Page-specific header props
  pageTitle:        string
  pageSubtitle?:    string
  headerActions?:   React.ReactNode
  children:         React.ReactNode
}

export function AppShell({
  facilityName,
  pendingApprovals,
  activeCases,
  pageTitle,
  pageSubtitle,
  headerActions,
  children,
}: AppShellProps) {
  const [drawerOpen, setDrawerOpen] = useState(false)

  const badgeCounts = { pendingApprovals, activeCases }

  return (
    <div className="flex h-dvh bg-background overflow-hidden">
      {/* Desktop sidebar */}
      <Sidebar
        facilityName={facilityName}
        pendingApprovals={pendingApprovals}
        activeCases={activeCases}
      />

      {/* Mobile drawer */}
      <NavDrawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        facilityName={facilityName}
        badgeCounts={badgeCounts}
      />

      {/* Main content column */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        {/* Top header */}
        <TopHeader
          title={pageTitle}
          subtitle={pageSubtitle}
          facilityName={facilityName}
          onMenuOpen={() => setDrawerOpen(true)}
        >
          {headerActions}
        </TopHeader>

        {/* Page content — scrollable */}
        <main className="flex-1 overflow-y-auto pb-20 lg:pb-6">
          {children}
        </main>
      </div>

      {/* Mobile bottom tab bar */}
      <BottomTabBar badgeCounts={badgeCounts} />
    </div>
  )
}
