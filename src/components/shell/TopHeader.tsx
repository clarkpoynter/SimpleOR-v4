'use client'
// components/shell/TopHeader.tsx

import { useSession } from '@/components/shared/SessionContext'
import { ROLE_LABELS } from './nav-config'
import { signOut } from '@/actions/auth/signOut'
import { Menu, LogOut } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { cn } from '@/lib/utils'

type TopHeaderProps = {
  title:          string
  subtitle?:      string
  facilityName:   string
  onMenuOpen?:    () => void    // mobile sheet trigger
  children?:      React.ReactNode  // right-side action slot
}

export function TopHeader({ title, subtitle, facilityName, onMenuOpen, children }: TopHeaderProps) {
  const { user } = useSession()

  return (
    <header className="sticky top-0 z-30 flex items-center gap-3 px-4 lg:px-6 h-14 bg-background/95 backdrop-blur-sm"
            style={{ borderBottom: '1px solid hsl(var(--border))' }}>

      {/* Mobile menu button */}
      <Button
        variant="ghost"
        size="icon"
        className="lg:hidden -ml-1 tap-target"
        onClick={onMenuOpen}
        aria-label="Open navigation"
      >
        <Menu className="w-5 h-5" />
      </Button>

      {/* Page title */}
      <div className="min-w-0 flex-1">
        <h1 className="text-base font-semibold truncate leading-tight">{title}</h1>
        {subtitle && (
          <p className="text-xs text-muted-foreground truncate">{subtitle}</p>
        )}
      </div>

      {/* Right side: actions slot + user menu */}
      <div className="flex items-center gap-1.5 shrink-0">
        {/* Passed-in page action buttons */}
        {children}

        {/* User menu */}
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="sm" className="tap-target gap-2 pl-2 pr-2 font-normal">
              <div className="w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-semibold"
                   style={{ background: 'hsl(var(--primary) / 0.10)', color: 'hsl(var(--primary))' }}>
                {initials(user.displayName)}
              </div>
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-52">
            <DropdownMenuLabel className="font-normal">
              <p className="text-sm font-semibold">{user.displayName}</p>
              <p className="text-xs text-muted-foreground">{ROLE_LABELS[user.role]}</p>
              <p className="text-[11px] text-muted-foreground mt-0.5">{facilityName}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
            <DropdownMenuItem
              className="text-destructive focus:text-destructive cursor-pointer"
              onSelect={() => signOut()}
            >
              <LogOut className="w-4 h-4 mr-2" />
              Sign out
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>
    </header>
  )
}

function RoleBadge({ role }: { role: string }) {
  return (
    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium"
          style={{ background: 'hsl(var(--primary) / 0.1)', color: 'hsl(var(--primary))' }}>
      {ROLE_LABELS[role as keyof typeof ROLE_LABELS] ?? role}
    </span>
  )
}

function initials(name: string) {
  return name.split(' ').map((n) => n[0]).slice(0, 2).join('').toUpperCase()
}
