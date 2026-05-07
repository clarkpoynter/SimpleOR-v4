'use client'
// components/shell/MobileNav.tsx
// Two parts:
//   1. BottomTabBar   — 4–5 primary tabs pinned to bottom (< md screens)
//   2. NavDrawer      — full nav sheet opened from hamburger, same items as sidebar

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useSession } from '@/components/shared/SessionContext'
import { getNavItemsForRole, getBottomNavItemsForRole, ROLE_LABELS, ROLE_SHORT } from './nav-config'
import { signOut } from '@/actions/auth/signOut'
import { cn } from '@/lib/utils'
import { X, Activity, LogOut, ChevronRight } from 'lucide-react'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { useState } from 'react'

// ---------------------------------------------------------------------------
// Mobile Bottom Tab Bar
// Shows 3–5 highest-priority nav items for the current role.
// ---------------------------------------------------------------------------
export function BottomTabBar({ badgeCounts }: { badgeCounts: Record<string, number> }) {
  const { user } = useSession()
  const pathname = usePathname()
  const items = getNavItemsForRole(user.role).slice(0, 5)

  return (
    <nav
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 flex items-stretch"
      style={{
        background: 'hsl(var(--background))',
        borderTop: '1px solid hsl(var(--border))',
        paddingBottom: 'env(safe-area-inset-bottom)',
      }}
    >
      {items.map((item) => {
        const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
        const badge = item.badgeKey ? badgeCounts[item.badgeKey] : undefined

        return (
          <Link
            key={item.href}
            href={item.href}
            className={cn(
              'flex-1 flex flex-col items-center justify-center gap-1 pt-2 pb-1 tap-target relative',
              'transition-colors duration-100',
              isActive ? 'text-primary' : 'text-muted-foreground',
            )}
          >
            <div className="relative">
              <item.icon className="w-5 h-5" />
              {badge !== undefined && badge > 0 && (
                <span className="absolute -top-1.5 -right-2 min-w-[16px] h-4 rounded-full text-[9px] font-bold flex items-center justify-center px-1"
                      style={{ background: 'hsl(var(--primary))', color: 'white' }}>
                  {badge > 9 ? '9+' : badge}
                </span>
              )}
            </div>
            <span className="text-[10px] font-medium leading-none">{item.label.split(' ')[0]}</span>
            {isActive && (
              <span className="absolute top-0 left-1/2 -translate-x-1/2 w-6 h-0.5 rounded-full"
                    style={{ background: 'hsl(var(--primary))' }} />
            )}
          </Link>
        )
      })}
    </nav>
  )
}

// ---------------------------------------------------------------------------
// Nav Drawer — full sidebar in a Sheet for mobile
// ---------------------------------------------------------------------------
type NavDrawerProps = {
  open:         boolean
  onClose:      () => void
  facilityName: string
  badgeCounts:  Record<string, number>
}

export function NavDrawer({ open, onClose, facilityName, badgeCounts }: NavDrawerProps) {
  const { user } = useSession()
  const pathname = usePathname()
  const mainItems = getNavItemsForRole(user.role)
  const bottomItems = getBottomNavItemsForRole(user.role)

  return (
    <Sheet open={open} onOpenChange={(v) => !v && onClose()}>
      <SheetContent side="left" className="p-0 w-72"
                    style={{ background: 'hsl(var(--sidebar-bg))', border: 'none' }}>
        {/* Header */}
        <div className="flex items-center justify-between px-4 py-4"
             style={{ borderBottom: '1px solid hsl(var(--sidebar-border))' }}>
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-md flex items-center justify-center"
                 style={{ background: 'hsl(var(--sidebar-accent))' }}>
              <Activity className="w-4 h-4 text-white" />
            </div>
            <span className="text-sm font-semibold" style={{ color: 'hsl(var(--sidebar-text-active))' }}>
              SimpleOR
            </span>
          </div>
          <button onClick={onClose} className="tap-target flex items-center justify-center"
                  style={{ color: 'hsl(var(--sidebar-text))' }}>
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Facility */}
        <div className="px-4 py-3" style={{ borderBottom: '1px solid hsl(var(--sidebar-border))' }}>
          <p className="text-[10px] uppercase tracking-widest mb-0.5" style={{ color: 'hsl(var(--sidebar-text))' }}>Facility</p>
          <p className="text-xs font-medium" style={{ color: 'hsl(var(--sidebar-text-active))' }}>{facilityName}</p>
        </div>

        {/* Nav items */}
        <nav className="flex-1 px-2 py-3 space-y-0.5 overflow-y-auto" style={{ maxHeight: 'calc(100dvh - 200px)' }}>
          {mainItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))
            const badge = item.badgeKey ? badgeCounts[item.badgeKey] : undefined

            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onClose}
                className={cn('sidebar-item tap-target', isActive && 'active')}
              >
                <item.icon className="sidebar-icon w-4 h-4 shrink-0" />
                <span className="flex-1">{item.label}</span>
                {badge !== undefined && badge > 0 && (
                  <span className="min-w-[20px] h-5 rounded-full flex items-center justify-center text-[10px] font-semibold px-1.5"
                        style={{ background: 'hsl(var(--sidebar-accent))', color: 'white' }}>
                    {badge > 99 ? '99+' : badge}
                  </span>
                )}
              </Link>
            )
          })}
        </nav>

        {/* Bottom: settings + user */}
        <div className="px-2 py-3" style={{ borderTop: '1px solid hsl(var(--sidebar-border))' }}>
          {bottomItems.map((item) => (
            <Link key={item.href} href={item.href} onClick={onClose}
                  className={cn('sidebar-item tap-target', pathname.startsWith(item.href) && 'active')}>
              <item.icon className="sidebar-icon w-4 h-4 shrink-0" />
              <span>{item.label}</span>
            </Link>
          ))}

          {/* User identity + sign out */}
          <div className="flex items-center gap-2.5 px-3 py-2.5 mt-1">
            <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0"
                 style={{ background: 'hsl(173 58% 39% / 0.2)', color: 'hsl(var(--sidebar-accent))' }}>
              {user.displayName.split(' ').map(n => n[0]).slice(0,2).join('')}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium truncate" style={{ color: 'hsl(var(--sidebar-text-active))' }}>
                {user.displayName}
              </p>
              <p className="text-[10px]" style={{ color: 'hsl(var(--sidebar-text))' }}>
                {ROLE_LABELS[user.role]}
              </p>
            </div>
            <button onClick={() => signOut()} className="tap-target flex items-center justify-center"
                    style={{ color: 'hsl(var(--sidebar-text))' }}>
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </SheetContent>
    </Sheet>
  )
}
