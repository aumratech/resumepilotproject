'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  ChevronUp,
  LogOut,
  Plus,
  Search,
  Settings,
  User,
  HelpCircle,
} from 'lucide-react'
import { signOut } from 'next-auth/react'
import { BrandLogo } from '@/components/brand-logo'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import {
  NAV_ITEMS,
  getSidebarCareerItems,
  getSidebarWorkspaceItems,
  isRouteActive,
} from '@/lib/navigation'
import { useNavigation } from './navigation-provider'
import { cn } from '@/lib/utils'

export function AppSidebar() {
  const pathname = usePathname()
  const {
    sidebarCollapsed: collapsed,
    toggleSidebarCollapsed,
    setCommandOpen,
    recentIds,
  } = useNavigation()

  const [workspaceOpen, setWorkspaceOpen] = useState(true)
  const [careerOpen, setCareerOpen] = useState(true)
  const [recentOpen, setRecentOpen] = useState(true)

  const workspaceItems = getSidebarWorkspaceItems()
  const careerItems = getSidebarCareerItems()
  const recentItems = recentIds
    .map((id) => NAV_ITEMS.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i))
    .slice(0, 4)

  return (
    <div className="relative flex h-full shrink-0">
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 68 : 252 }}
        transition={{ duration: 0.2, ease: [0.4, 0, 0.2, 1] }}
        aria-label="Primary navigation"
        className="relative flex flex-col h-full bg-sidebar border-r border-sidebar-border shrink-0 overflow-hidden"
      >
        {/* Top Logo */}
        <Link
          href="/dashboard"
          className={cn(
            'flex items-center h-16 shrink-0 border-b border-sidebar-border group',
            collapsed ? 'justify-center px-2' : 'px-3.5'
          )}
          aria-label="PadiCV by Aumra Corp"
          title={collapsed ? 'PadiCV Home' : undefined}
        >
          <BrandLogo
            iconOnly={collapsed}
            className={cn(
              'transition-transform group-hover:scale-[1.02]',
              collapsed ? 'h-9 w-9' : 'h-10 w-auto'
            )}
          />
        </Link>

        {/* Quick Actions: + New Chat & Search */}
        <div className="shrink-0 px-2.5 pt-3 pb-2 space-y-1.5 border-b border-sidebar-border/60">
          <Link
            href="/chat"
            title={collapsed ? 'New AI Chat' : undefined}
            className={cn(
              'flex items-center gap-2.5 rounded-lg bg-primary text-primary-foreground font-semibold text-xs transition-opacity hover:opacity-90 min-h-[38px]',
              collapsed ? 'justify-center px-2' : 'px-3'
            )}
          >
            <Plus size={16} className="shrink-0" />
            {!collapsed && <span className="truncate">New Chat</span>}
          </Link>

          <button
            type="button"
            onClick={() => setCommandOpen(true)}
            title={collapsed ? 'Search (Ctrl/Cmd + K)' : undefined}
            className={cn(
              'w-full flex items-center gap-2.5 rounded-lg border border-sidebar-border bg-background/60 text-muted-foreground hover:text-foreground hover:bg-sidebar-accent text-xs transition-colors cursor-pointer min-h-[36px]',
              collapsed ? 'justify-center px-2' : 'px-3'
            )}
          >
            <Search size={14} className="shrink-0" />
            {!collapsed && (
              <>
                <span className="flex-1 text-left truncate">Search features...</span>
                <kbd className="font-mono text-[10px] rounded border border-border px-1 py-0.5 bg-card">
                  ⌘K
                </kbd>
              </>
            )}
          </button>
        </div>

        {/* Scrollable Navigation Groups */}
        <nav className="flex-1 overflow-y-auto py-3 px-2.5 space-y-4">
          {/* WORKSPACE */}
          <div className="space-y-1">
            {!collapsed && (
              <button
                type="button"
                onClick={() => setWorkspaceOpen((p) => !p)}
                className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span>Workspace</span>
                {workspaceOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            )}
            {(collapsed || workspaceOpen) &&
              workspaceItems.map((item) => {
                const isActive = isRouteActive(pathname, item)
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    className={cn(
                      'relative group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-h-[40px]',
                      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                      collapsed && 'justify-center px-2',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                        : 'text-sidebar-foreground'
                    )}
                  >
                    <item.icon
                      size={17}
                      className={cn(
                        'shrink-0',
                        isActive
                          ? 'text-primary'
                          : 'text-muted-foreground group-hover:text-sidebar-accent-foreground'
                      )}
                    />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {isActive && (
                      <motion.div
                        layoutId="sidebar-indicator"
                        className="absolute left-0 w-0.5 h-5 bg-primary rounded-r-full"
                      />
                    )}
                  </Link>
                )
              })}
          </div>

          {/* CAREER DEVELOPMENT */}
          <div className="space-y-1">
            {!collapsed && (
              <button
                type="button"
                onClick={() => setCareerOpen((p) => !p)}
                className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span>Career Development</span>
                {careerOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
            )}
            {(collapsed || careerOpen) &&
              careerItems.map((item) => {
                const isActive = isRouteActive(pathname, item)
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    title={collapsed ? item.label : undefined}
                    aria-label={item.label}
                    className={cn(
                      'relative group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors min-h-[40px]',
                      'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground',
                      collapsed && 'justify-center px-2',
                      isActive
                        ? 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
                        : 'text-sidebar-foreground'
                    )}
                  >
                    <item.icon
                      size={17}
                      className={cn(
                        'shrink-0',
                        isActive
                          ? 'text-primary'
                          : 'text-muted-foreground group-hover:text-sidebar-accent-foreground'
                      )}
                    />
                    {!collapsed && <span className="flex-1 truncate">{item.label}</span>}
                    {isActive && (
                      <motion.div
                        layoutId="sidebar-indicator"
                        className="absolute left-0 w-0.5 h-5 bg-primary rounded-r-full"
                      />
                    )}
                  </Link>
                )
              })}
          </div>

          {/* RECENT ACTIVITY */}
          {!collapsed && recentItems.length > 0 && (
            <div className="space-y-1 border-t border-sidebar-border/60 pt-3">
              <button
                type="button"
                onClick={() => setRecentOpen((p) => !p)}
                className="w-full flex items-center justify-between px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground hover:text-foreground cursor-pointer"
              >
                <span>Recent</span>
                {recentOpen ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
              </button>
              {recentOpen &&
                recentItems.map((item) => (
                  <Link
                    key={item.id}
                    href={item.href}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-xs text-muted-foreground hover:text-foreground hover:bg-sidebar-accent transition-colors"
                  >
                    <item.icon size={13} className="shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </Link>
                ))}
            </div>
          )}
        </nav>

        {/* Bottom Section: Profile, Settings, Theme, Help, Logout */}
        <div className="shrink-0 border-t border-sidebar-border px-2.5 py-2.5 space-y-1">
          <Link
            href="/profile"
            title={collapsed ? 'Profile' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
              collapsed && 'justify-center px-2',
              pathname.startsWith('/profile') && 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
            )}
          >
            <User size={16} className="shrink-0" />
            {!collapsed && <span>Profile</span>}
          </Link>

          <Link
            href="/settings"
            title={collapsed ? 'Settings' : undefined}
            className={cn(
              'flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium text-sidebar-foreground hover:bg-sidebar-accent hover:text-sidebar-accent-foreground transition-colors',
              collapsed && 'justify-center px-2',
              pathname.startsWith('/settings') && 'bg-sidebar-accent text-sidebar-accent-foreground font-semibold'
            )}
          >
            <Settings size={16} className="shrink-0" />
            {!collapsed && <span>Settings</span>}
          </Link>

          <div
            className={cn(
              'flex items-center rounded-lg px-1 py-0.5',
              collapsed ? 'justify-center' : 'justify-between px-2'
            )}
          >
            {!collapsed && (
              <Link
                href="/copilot/voice-assistant"
                className="flex items-center gap-2 text-xs text-muted-foreground hover:text-foreground transition-colors"
              >
                <HelpCircle size={15} />
                <span>Help &amp; Assistant</span>
              </Link>
            )}
            <ThemeToggle className="h-8 w-8" />
          </div>

          <button
            type="button"
            onClick={() => signOut({ callbackUrl: '/login' })}
            title={collapsed ? 'Sign out' : undefined}
            className={cn(
              'w-full flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium cursor-pointer text-muted-foreground hover:text-destructive hover:bg-destructive/10 transition-colors',
              collapsed && 'justify-center px-2'
            )}
          >
            <LogOut size={16} className="shrink-0" />
            {!collapsed && <span>Sign out</span>}
          </button>
        </div>
      </motion.aside>

      {/* Collapse toggle */}
      <button
        type="button"
        onClick={toggleSidebarCollapsed}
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
