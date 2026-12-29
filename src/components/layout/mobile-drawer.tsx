'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { X, Plus, Search, Settings, LogOut } from 'lucide-react'
import type { User } from 'next-auth'
import { signOut } from 'next-auth/react'
import Image from 'next/image'
import { BrandLogo } from '@/components/brand-logo'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import {
  NAV_ITEMS,
  getGroupedOverflowItems,
  getSidebarCareerItems,
  getSidebarWorkspaceItems,
  isRouteActive,
  searchNavigation,
} from '@/lib/navigation'
import { useNavigation } from './navigation-provider'
import { cn, getInitials } from '@/lib/utils'

export function MobileDrawer({ user }: { user: User }) {
  const pathname = usePathname()
  const { mobileDrawerOpen, setMobileDrawerOpen, recentIds } = useNavigation()
  const [query, setQuery] = useState('')
  const touchStartX = useRef<number | null>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const closeBtnRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!mobileDrawerOpen) return
    previousFocusRef.current = document.activeElement as HTMLElement | null
    const focusTimer = setTimeout(() => closeBtnRef.current?.focus(), 60)
    return () => {
      clearTimeout(focusTimer)
      previousFocusRef.current?.focus?.()
    }
  }, [mobileDrawerOpen])

  const close = () => {
    setQuery('')
    setMobileDrawerOpen(false)
  }

  const handleTouchStart = (e: React.TouchEvent) => {
    touchStartX.current = e.touches[0]?.clientX ?? null
  }
  const handleTouchEnd = (e: React.TouchEvent) => {
    if (touchStartX.current === null) return
    const endX = e.changedTouches[0]?.clientX ?? touchStartX.current
    if (touchStartX.current - endX > 65) close()
    touchStartX.current = null
  }

  const isSearching = query.trim().length > 0
  const searchResults = isSearching ? searchNavigation(query) : []
  const workspace = getSidebarWorkspaceItems()
  const career = getSidebarCareerItems()
  const grouped = getGroupedOverflowItems().filter((g) => g.group.id !== 'account')
  const recentItems = recentIds
    .map((id) => NAV_ITEMS.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i))
    .slice(0, 4)

  return (
    <AnimatePresence>
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden">
          {/* Dimmed backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={close}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />

          {/* Sliding Left Drawer (85vw, max 360px) */}
          <motion.aside
            role="dialog"
            aria-modal="true"
            aria-label="Mobile navigation drawer"
            initial={{ x: '-100%' }}
            animate={{ x: 0 }}
            exit={{ x: '-100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            onTouchStart={handleTouchStart}
            onTouchEnd={handleTouchEnd}
            className="absolute inset-y-0 left-0 flex w-[85vw] max-w-[360px] flex-col border-r border-border bg-card shadow-2xl pt-safe pb-safe"
          >
            {/* Top */}
            <div className="shrink-0 space-y-3 border-b border-border px-4 py-3.5">
              <div className="flex items-center justify-between">
                <Link href="/dashboard" onClick={close} aria-label="PadiCV Home">
                  <BrandLogo className="h-9 w-auto" />
                </Link>
                <button
                  ref={closeBtnRef}
                  type="button"
                  onClick={close}
                  aria-label="Close navigation drawer"
                  className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                >
                  <X size={20} />
                </button>
              </div>

              <Link
                href="/chat"
                onClick={close}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground"
              >
                <Plus size={16} />
                <span>New AI Chat</span>
              </Link>

              <div className="relative">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search features..."
                  className="w-full rounded-xl border border-border bg-background pl-9 pr-3 py-2 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            {/* Middle scrollable content */}
            <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
              {isSearching ? (
                <div className="space-y-1">
                  {searchResults.length === 0 ? (
                    <p className="py-8 text-center text-xs text-muted-foreground">
                      No matching features found.
                    </p>
                  ) : (
                    searchResults.map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={close}
                        className="flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm text-foreground hover:bg-accent min-h-[44px]"
                      >
                        <item.icon size={17} className="shrink-0 text-muted-foreground" />
                        <div className="min-w-0">
                          <p className="font-medium truncate">{item.label}</p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {item.description}
                          </p>
                        </div>
                      </Link>
                    ))
                  )}
                </div>
              ) : (
                <>
                  <div className="space-y-1">
                    <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Workspace
                    </p>
                    {workspace.map((item) => {
                      const active = isRouteActive(pathname, item)
                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={close}
                          className={cn(
                            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium min-h-[44px]',
                            active
                              ? 'bg-accent text-foreground font-semibold'
                              : 'text-foreground/90 hover:bg-accent'
                          )}
                        >
                          <item.icon size={17} className="shrink-0 text-muted-foreground" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      )
                    })}
                  </div>

                  <div className="space-y-1">
                    <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Career Development
                    </p>
                    {career.map((item) => {
                      const active = isRouteActive(pathname, item)
                      return (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={close}
                          className={cn(
                            'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium min-h-[44px]',
                            active
                              ? 'bg-accent text-foreground font-semibold'
                              : 'text-foreground/90 hover:bg-accent'
                          )}
                        >
                          <item.icon size={17} className="shrink-0 text-muted-foreground" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      )
                    })}
                  </div>

                  {recentItems.length > 0 && (
                    <div className="space-y-1">
                      <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recently Visited
                      </p>
                      {recentItems.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={close}
                          className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground min-h-[40px]"
                        >
                          <item.icon size={15} className="shrink-0" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  )}

                  {grouped.map(({ group, items }) => (
                    <div key={group.id} className="space-y-1">
                      <p className="px-3 text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {group.label}
                      </p>
                      {items.map((item) => (
                        <Link
                          key={item.id}
                          href={item.href}
                          onClick={close}
                          className="flex items-center gap-3 rounded-xl px-3 py-2 text-xs font-medium text-foreground/90 hover:bg-accent min-h-[40px]"
                        >
                          <item.icon size={15} className="shrink-0 text-muted-foreground" />
                          <span className="truncate">{item.label}</span>
                        </Link>
                      ))}
                    </div>
                  ))}
                </>
              )}
            </nav>

            {/* Bottom Account Bar */}
            <div className="shrink-0 border-t border-border px-4 py-3 space-y-2.5">
              <div className="flex items-center gap-3">
                {user.image ? (
                  <Image
                    src={user.image}
                    alt={user.name ?? 'User'}
                    width={36}
                    height={36}
                    className="h-9 w-9 rounded-full object-cover border border-border"
                  />
                ) : (
                  <div className="flex h-9 w-9 items-center justify-center rounded-full brand-gradient text-xs font-bold text-white">
                    {getInitials(user.name)}
                  </div>
                )}
                <div className="min-w-0 flex-1">
                  <p className="text-sm font-semibold text-foreground truncate">
                    {user.name || 'User'}
                  </p>
                  <p className="text-[11px] text-muted-foreground truncate">{user.email}</p>
                </div>
                <ThemeToggle />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Link
                  href="/settings"
                  onClick={close}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-border bg-background py-2 text-xs font-medium text-foreground hover:bg-accent"
                >
                  <Settings size={14} />
                  <span>Settings</span>
                </Link>
                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: '/login' })}
                  className="flex items-center justify-center gap-1.5 rounded-xl border border-destructive/30 bg-destructive/10 py-2 text-xs font-semibold text-destructive hover:bg-destructive/15 cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Logout</span>
                </button>
              </div>
            </div>
          </motion.aside>
        </div>
      )}
    </AnimatePresence>
  )
}
