// components/shell/nav-config.ts
// Single source of truth for navigation structure.
// Every nav item declares which roles can see it and which permission
// governs access. The sidebar reads this — no role logic scattered in JSX.

import type { Role, Permission } from '@/types/roles'
import {
  LayoutDashboard,
  FlaskConical,
  ShoppingCart,
  Stethoscope,
  ClipboardCheck,
  BarChart3,
  ScrollText,
  CheckSquare,
  Settings,
  type LucideIcon,
} from 'lucide-react'

export type NavItem = {
  label:        string
  href:         string
  icon:         LucideIcon
  // roles that can see this nav item (undefined = all authenticated roles)
  allowedRoles?: Role[]
  // permission check (if both allowedRoles and permission set, either match grants access)
  permission?:  Permission
  // badge source key — maps to a server-fetched count (e.g. pendingApprovals)
  badgeKey?:   'pendingApprovals' | 'openMissingReports' | 'activeCases'
  // sub-items are rendered as a collapsible section
  children?: Omit<NavItem, 'children' | 'icon'>[]
}

export const NAV_ITEMS: NavItem[] = [
  {
    label: 'Dashboard',
    href:  '/dashboard',
    icon:  LayoutDashboard,
    // All roles see the dashboard — content is role-scoped server-side
  },
  {
    label:        'SPD / Tray Prep',
    href:         '/spd',
    icon:         FlaskConical,
    allowedRoles: ['system_admin', 'facility_admin', 'spd_lead', 'spd_staff'],
  },
  {
    label:        'Case Cart',
    href:         '/case-cart',
    icon:         ShoppingCart,
    allowedRoles: ['system_admin', 'facility_admin', 'or_lead', 'case_cart_staff'],
  },
  {
    label:        'Cases',
    href:         '/cases',
    icon:         Stethoscope,
    allowedRoles: ['system_admin', 'facility_admin', 'or_lead', 'scrub_tech', 'circulating_nurse'],
    badgeKey:     'activeCases',
  },
  {
    label:        'Approval Queue',
    href:         '/approvals',
    icon:         CheckSquare,
    allowedRoles: ['system_admin', 'facility_admin', 'or_lead', 'spd_lead'],
    badgeKey:     'pendingApprovals',
  },
  {
    label:        'Admin',
    href:         '/admin',
    icon:         ClipboardCheck,
    allowedRoles: ['system_admin', 'facility_admin'],
    children: [
      { label: 'Templates',       href: '/admin/templates',       allowedRoles: ['system_admin', 'facility_admin'] },
      { label: 'Suggested Items', href: '/admin/suggested-items', allowedRoles: ['system_admin', 'facility_admin'] },
      { label: 'Approval Queue',  href: '/admin/approval-queue',  allowedRoles: ['system_admin', 'facility_admin'] },
    ],
  },
  {
    label:        'Reports',
    href:         '/reports',
    icon:         BarChart3,
    allowedRoles: ['system_admin', 'facility_admin', 'or_lead', 'spd_lead', 'executive_viewer'],
  },
  {
    label:        'Audit Log',
    href:         '/audit-log',
    icon:         ScrollText,
    allowedRoles: ['system_admin', 'facility_admin'],
  },
]

export const BOTTOM_NAV_ITEMS: NavItem[] = [
  {
    label: 'Settings',
    href:  '/settings',
    icon:  Settings,
  },
]

// Filter nav items for a given role
export function getNavItemsForRole(role: Role): NavItem[] {
  return NAV_ITEMS.filter((item) =>
    !item.allowedRoles || item.allowedRoles.includes(role)
  )
}

export function getBottomNavItemsForRole(role: Role): NavItem[] {
  return BOTTOM_NAV_ITEMS.filter((item) =>
    !item.allowedRoles || item.allowedRoles.includes(role)
  )
}

// Human-readable role labels for the header/profile display
export const ROLE_LABELS: Record<Role, string> = {
  system_admin:       'System Admin',
  facility_admin:     'Facility Admin',
  spd_lead:           'SPD Lead',
  or_lead:            'OR Lead',
  spd_staff:          'SPD Staff',
  case_cart_staff:    'Case Cart',
  scrub_tech:         'Scrub Tech',
  circulating_nurse:  'Circulating Nurse',
  executive_viewer:   'Executive Viewer',
}

// Terse role labels for compact UI (mobile header, badges)
export const ROLE_SHORT: Record<Role, string> = {
  system_admin:       'SysAdmin',
  facility_admin:     'Admin',
  spd_lead:           'SPD Lead',
  or_lead:            'OR Lead',
  spd_staff:          'SPD',
  case_cart_staff:    'Cart',
  scrub_tech:         'Scrub',
  circulating_nurse:  'Circulator',
  executive_viewer:   'Viewer',
}
