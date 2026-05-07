'use client'
// components/shell/Sidebar.tsx
// Desktop sidebar. Hidden on mobile (mobile uses BottomNav + sheet drawer).
// Reads role from session context — no server calls needed here.

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { cn } from '@/lib/utils'
import { useSession } from '@/components/shared/SessionContext'
import { getNavItemsForRole, getBottomNavItemsForRole, ROLE_LABELS, type NavItem } from './nav-config'
import { ChevronRight, Activity } from 'lucide-react'
import { useState } from 'react'

type SidebarProps = {
  facilityName:     string
  pendingApprovals: number
  activeCases:      number
}

export function Sidebar({ facilityName, pendingApprovals, activeCases }: SidebarProps) {
  const { user } = useSession()
  const pathname = usePathname()
  const mainItems = getNavItemsForRole(user.role)
  const bottomItems = getBottomNavItemsForRole(user.role)

  const badgeCounts: Record<string, number> = {
    pendingApprovals,
    activeCases,
  }

  return (
    <aside
      className="hidden lg:flex flex-col w-60 shrink-0 h-screen sticky top-0"
      style={{ background: 'hsl(var(--sidebar-bg))', borderRight: '1px solid hsl(var(--sidebar-border))' }}
    >
      {/* Logo / App identity */}
      <div className="px-4 py-4 flex items-center gap-2.5">
        <div className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0"
             style={{ background: 'hsl(var(--sidebar-accent))' }}>
          <Activity className="w-4 h-4 text-white" />
        </div>
        <span className="text-sm font-semibold tracking-tight" style={{ color: 'hsl(var(--sidebar-text-active))' }}>
          SimpleOR
        </span>
      </div>

      {/* Facility context — compact, below logo */}
      <div className="px-4 pb-3">
        <p className="text-[10px] uppercase tracking-widest mb-0.5" style={{ color: 'hsl(var(--sidebar-text))' }}>
          {facilityName}
        </p>
      </div>

      <div className="mx-3 mb-2" style={{ height: '1px', background: 'hsl(var(--sidebar-border))' }} />

      {/* Main nav */}
      <nav className="flex-1 overflow-y-auto px-2 py-3 space-y-0.5">
        {mainItems.map((item) => (
          <NavEntry
            key={item.href}
            item={item}
            pathname={pathname}
            badgeCounts={badgeCounts}
          />
        ))}
      </nav>

      {/* Bottom: settings + user */}
      <div className="px-2 pt-2 pb-3 space-y-0.5" style={{ borderTop: '1px solid hsl(var(--sidebar-border))' }}>
        {bottomItems.map((item) => (
          <NavEntry key={item.href} item={item} pathname={pathname} badgeCounts={badgeCounts} />
        ))}
        {/* User identity — minimal */}
        <div className="flex items-center gap-2.5 px-3 py-2.5 mt-1">
          <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold shrink-0"
               style={{ background: 'hsl(173 52% 42% / 0.18)', color: 'hsl(var(--sidebar-accent))' }}>
            {initials(user.displayName)}
          </div>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-medium truncate" style={{ color: 'hsl(var(--sidebar-text-active))' }}>
              {user.displayName}
            </p>
          </div>
        </div>
      </div>
    </aside>
  )
}

// Single nav entry — handles both flat items and collapsible parent items
function NavEntry({
  item,
  pathname,
  badgeCounts,
}: {
  item: NavItem
  pathname: string
  badgeCounts: Record<string, number>
}) {
  const isActive = item.children
    ? pathname.startsWith(item.href)
    : pathname === item.href || (item.href !== '/dashboard' && pathname.startsWith(item.href))

  const [open, setOpen] = useState(isActive)
  const badge = item.badgeKey ? badgeCounts[item.badgeKey] : undefined

  if (item.children) {
    return (
      <div>
        <button
          onClick={() => setOpen((v) => !v)}
          className={cn('sidebar-item w-full tap-target', isActive && 'active')}
        >
          <item.icon className="sidebar-icon w-4 h-4 shrink-0" />
          <span className="flex-1 text-left">{item.label}</span>
          <ChevronRight className={cn('w-3.5 h-3.5 transition-transform shrink-0', open && 'rotate-90')} />
        </button>
        {open && (
          <div className="ml-4 mt-0.5 space-y-0.5 pl-3" style={{ borderLeft: '1px solid hsl(var(--sidebar-border))' }}>
            {item.children.map((child) => (
              <Link
                key={child.href}
                href={child.href}
                className={cn(
                  'flex items-center gap-2 rounded-md px-3 py-2 text-xs transition-colors tap-target',
                  pathname === child.href
                    ? 'font-semibold'
                    : 'font-normal hover:bg-white/5',
                )}
                style={{ color: pathname === child.href ? 'hsl(var(--sidebar-text-active))' : 'hsl(var(--sidebar-text))' }}
              >
                {child.label}
              </Link>
            ))}
          </div>
        )}
      </div>
    )
  }

  return (
    <Link href={item.href} className={cn('sidebar-item tap-target', isActive && 'active')}>
      <item.icon className="sidebar-icon w-4 h-4 shrink-0" />
      <span className="flex-1">{item.label}</span>
      {badge !== undefined && badge > 0 && (
        <span className="ml-auto min-w-[20px] h-5 rounded-full flex items-center justify-center text-[10px] font-semibold px-1.5"
              style={{ background: 'hsl(var(--sidebar-accent))', color: 'white' }}>
          {badge > 99 ? '99+' : badge}
        </span>
      )}
    </Link>
  )
}

function initials(name: string) {
  return name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
}
