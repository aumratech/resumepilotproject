'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Search, X, LogOut, ArrowRight } from 'lucide-react'
import { signOut } from 'next-auth/react'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import {
  NAV_ITEMS,
  getGroupedOverflowItems,
  isRouteActive,
  searchNavigation,
} from '@/lib/navigation'
import { useNavigation } from './navigation-provider'
import { cn } from '@/lib/utils'

export function MoreMenuSheet() {
  const pathname = usePathname()
  const { moreSheetOpen, setMoreSheetOpen, recentIds } = useNavigation()
  const [query, setQuery] = useState('')
  const touchStartY = useRef<number | null>(null)
  const searchInputRef = useRef<HTMLInputElement>(null)
  const previousFocusRef = useRef<HTMLElement | null>(null)
  const closedByPopStateRef = useRef(false)
  const closedByNavRef = useRef(false)

  const close = (byNav = false) => {
    closedByNavRef.current = byNav
    setQuery('')
    setMoreSheetOpen(false)
  }

  // Save & restore focus + support browser back button cleanly
  useEffect(() => {
    if (!moreSheetOpen) return
    closedByPopStateRef.current = false
    closedByNavRef.current = false
    previousFocusRef.current = document.activeElement as HTMLElement | null
    const focusTimer = setTimeout(() => searchInputRef.current?.focus(), 60)

    const onPopState = () => {
      closedByPopStateRef.current = true
      setQuery('')
      setMoreSheetOpen(false)
    }
    window.history.pushState({ ...(window.history.state ?? {}), moreSheet: true }, '')
    window.addEventListener('popstate', onPopState)

    return () => {
      clearTimeout(focusTimer)
      window.removeEventListener('popstate', onPopState)
      // Clean up synthetic history entry only if closed via button/backdrop/swipe (not via Back or Link nav)
      if (!closedByPopStateRef.current && !closedByNavRef.current && window.history.state?.moreSheet) {
        window.history.back()
      }
      previousFocusRef.current?.focus?.()
    }
  }, [moreSheetOpen, setMoreSheetOpen])

  const onTouchStart = (e: React.TouchEvent) => {
    touchStartY.current = e.touches[0]?.clientY ?? null
  }
  const onTouchEnd = (e: React.TouchEvent) => {
    if (touchStartY.current === null) return
    const endY = e.changedTouches[0]?.clientY ?? touchStartY.current
    if (endY - touchStartY.current > 85) close()
    touchStartY.current = null
  }

  const isSearching = query.trim().length > 0
  const searchResults = isSearching ? searchNavigation(query) : []
  const grouped = getGroupedOverflowItems()
  const recentItems = recentIds
    .map((id) => NAV_ITEMS.find((i) => i.id === id))
    .filter((i): i is NonNullable<typeof i> => Boolean(i))
    .slice(0, 4)

  return (
    <AnimatePresence>
      {moreSheetOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex items-end">
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => close(false)}
            className="absolute inset-0 bg-black/60 backdrop-blur-xs"
          />

          {/* Bottom Sheet */}
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="All features menu"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', damping: 32, stiffness: 320 }}
            className="relative flex max-h-[90dvh] w-full flex-col rounded-t-3xl border-t border-border bg-card shadow-2xl pb-safe"
          >
            {/* Swipe handle + Header */}
            <div
              onTouchStart={onTouchStart}
              onTouchEnd={onTouchEnd}
              className="shrink-0 space-y-3 border-b border-border px-4 pt-3 pb-3"
            >
              <div className="mx-auto h-1.5 w-10 rounded-full bg-muted-foreground/30" />
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-base font-bold text-foreground">All Features</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Quick access to every PadiCV tool
                  </p>
                </div>
                <div className="flex items-center gap-1">
                  <ThemeToggle />
                  <button
                    type="button"
                    onClick={() => close(false)}
                    aria-label="Close More menu"
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground hover:bg-accent hover:text-foreground cursor-pointer"
                  >
                    <X size={20} />
                  </button>
                </div>
              </div>

              <div className="relative">
                <Search
                  size={15}
                  className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                />
                <input
                  ref={searchInputRef}
                  type="search"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="Search features..."
                  className="w-full rounded-xl border border-border bg-background pl-9 pr-3 py-2.5 text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-ring"
                />
              </div>
            </div>

            {/* Scrollable All Features List */}
            <div className="flex-1 overflow-y-auto px-4 py-4 space-y-5">
              {isSearching ? (
                <div className="space-y-1.5">
                  {searchResults.length === 0 ? (
                    <p className="py-10 text-center text-xs text-muted-foreground">
                      No matching features found.
                    </p>
                  ) : (
                    searchResults.map((item) => (
                      <Link
                        key={item.id}
                        href={item.href}
                        onClick={() => close(true)}
                        className="flex items-center gap-3 rounded-xl border border-border bg-background px-3.5 py-3 hover:bg-accent min-h-[48px]"
                      >
                        <item.icon size={18} className="shrink-0 text-muted-foreground" />
                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {item.label}
                          </p>
                          <p className="text-[11px] text-muted-foreground truncate">
                            {item.description}
                          </p>
                        </div>
                        <ArrowRight size={14} className="shrink-0 text-muted-foreground" />
                      </Link>
                    ))
                  )}
                </div>
              ) : (
                <>
                  {recentItems.length > 0 && (
                    <div className="space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Recently Visited
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {recentItems.map((item) => (
                          <Link
                            key={item.id}
                            href={item.href}
                            onClick={() => close(true)}
                            className="inline-flex items-center gap-1.5 rounded-full border border-border bg-background px-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                          >
                            <item.icon size={13} className="text-muted-foreground" />
                            <span>{item.label}</span>
                          </Link>
                        ))}
                      </div>
                    </div>
                  )}

                  {grouped.map(({ group, items }) => (
                    <div key={group.id} className="space-y-2">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                        {group.label}
                      </p>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        {items.map((item) => {
                          const active = isRouteActive(pathname, item)
                          return (
                            <Link
                              key={item.id}
                              href={item.href}
                              onClick={() => close(true)}
                              className={cn(
                                'flex items-center gap-3 rounded-xl border px-3.5 py-2.5 transition-colors min-h-[52px]',
                                active
                                  ? 'border-primary bg-primary/10 text-foreground'
                                  : 'border-border bg-background text-foreground hover:bg-accent'
                              )}
                            >
                              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-muted">
                                <item.icon size={16} className="text-foreground" />
                              </div>
                              <div className="min-w-0 flex-1">
                                <p className="text-xs font-semibold truncate">{item.label}</p>
                                <p className="text-[10px] text-muted-foreground truncate">
                                  {item.description}
                                </p>
                              </div>
                            </Link>
                          )
                        })}
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => signOut({ callbackUrl: '/login' })}
                    className="w-full flex items-center justify-center gap-2 rounded-xl border border-destructive/30 bg-destructive/10 py-3 text-xs font-semibold text-destructive hover:bg-destructive/15 cursor-pointer"
                  >
                    <LogOut size={15} />
                    <span>Sign out</span>
                  </button>
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  )
}
