'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { motion, AnimatePresence } from 'framer-motion'
import {
  LayoutDashboard,
  User,
  MessageSquare,
  FileText,
  Settings,
  ChevronLeft,
  ChevronRight,
  BookmarkCheck,
  Layers,
  LogOut,
  CreditCard,
} from 'lucide-react'
import { BrandLogo } from '@/components/brand-logo'
import { cn } from '@/lib/utils'
import { useState } from 'react'
import { signOut } from 'next-auth/react'

const navItems = [
  {
    label: 'Dashboard',
    href: '/dashboard',
    icon: LayoutDashboard,
  },
  {
    label: 'Profile',
    href: '/profile',
    icon: User,
  },
  {
    label: 'AI Chat',
    href: '/chat',
    icon: MessageSquare,
  },
  {
    label: 'Resumes',
    href: '/resumes',
    icon: FileText,
  },
  {
    label: 'Templates',
    href: '/templates',
    icon: Layers,
  },
  {
    label: 'Saved JDs',
    href: '/saved-jds',
    icon: BookmarkCheck,
  },
  {
    label: 'Billing & Plans',
    href: '/pricing',
    icon: CreditCard,
  },
]

export function AppSidebar() {
  const pathname = usePathname()
  const [collapsed, setCollapsed] = useState(false)

  return (
    <div className="relative flex h-full shrink-0">
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 64 : 236 }}
        transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
        className="relative flex flex-col h-full bg-sidebar border-r border-sidebar-border shrink-0 overflow-hidden"
      >
        {/* Logo Area */}
        <Link
          href="/dashboard"
          className={cn(
            'flex items-center h-16 shrink-0 border-b border-sidebar-border group',
            collapsed ? 'justify-center px-2' : 'px-3'
          )}
          aria-label="Padi CV by Aumra Corp"
        >
          <BrandLogo
            iconOnly={collapsed}
            className={cn(
              'transition-transform group-hover:scale-[1.02]',
              collapsed ? 'h-9 w-9' : 'h-10 w-auto'
            )}
          />
        </Link>

        {/* Navigation */}
        <nav className="flex-1 overflow-y-auto py-4 px-2.5 space-y-1">
          {navItems.map((item) => {
            const isActive =
              pathname === item.href || pathname.startsWith(item.href + '/')
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  'relative group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-150',
                  'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                  isActive
                    ? 'bg-sidebar-accent text-sidebar-accent-foreground'
                    : 'text-sidebar-foreground'
                )}
                title={collapsed ? item.label : undefined}
              >
                <item.icon
                  size={17}
                  className={cn(
                    'shrink-0 transition-colors',
                    isActive
                      ? 'text-primary'
                      : 'text-muted-foreground group-hover:text-sidebar-accent-foreground'
                  )}
                />
                <AnimatePresence>
                  {!collapsed && (
                    <motion.span
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      transition={{ duration: 0.12 }}
                      className="flex-1 whitespace-nowrap truncate"
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>
                {isActive && (
                  <motion.div
                    layoutId="sidebar-indicator"
                    className="absolute left-0 w-0.5 h-5 bg-primary rounded-r-full"
                  />
                )}
              </Link>
            )
          })}
        </nav>

        {/* Bottom section */}
        <div className="shrink-0 border-t border-sidebar-border px-2.5 py-3 space-y-1">
          <Link
            href="/settings"
            className={cn(
              'relative group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all',
              'text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
              pathname.startsWith('/settings') && 'bg-sidebar-accent text-sidebar-accent-foreground'
            )}
            title={collapsed ? 'Settings' : undefined}
          >
            <Settings size={17} className="shrink-0 text-muted-foreground group-hover:text-foreground" />
            {!collapsed && <span>Settings</span>}
          </Link>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            className="w-full group flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all cursor-pointer text-muted-foreground hover:text-destructive hover:bg-destructive/10"
            title={collapsed ? 'Sign out' : undefined}
          >
            <LogOut size={17} className="shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </motion.aside>

      {/* Collapse button outside overflow-hidden aside */}
      <button
        type="button"
        onClick={() => setCollapsed(!collapsed)}
        className={cn(
          'absolute -right-3 top-20 z-20 flex h-6 w-6 items-center justify-center cursor-pointer',
          'rounded-full bg-background border border-border shadow-sm',
          'text-muted-foreground hover:text-foreground transition-colors'
        )}
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {collapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </button>
    </div>
  )
}
