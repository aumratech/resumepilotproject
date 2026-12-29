'use client'

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
  useSyncExternalStore,
} from 'react'
import { usePathname } from 'next/navigation'
import { NAV_ITEMS } from '@/lib/navigation'

interface NavigationContextValue {
  mobileDrawerOpen: boolean
  setMobileDrawerOpen: (open: boolean) => void
  moreSheetOpen: boolean
  setMoreSheetOpen: (open: boolean) => void
  commandOpen: boolean
  setCommandOpen: (open: boolean) => void
  sidebarCollapsed: boolean
  toggleSidebarCollapsed: () => void
  recentIds: string[]
  isKeyboardOpen: boolean
}

const NavigationContext = createContext<NavigationContextValue | null>(null)

const SIDEBAR_KEY = 'padicv_sidebar_collapsed'
const RECENT_KEY = 'padicv_recent_routes'

function subscribeKeyboard(cb: () => void) {
  if (typeof window === 'undefined' || !window.visualViewport) return () => {}
  const vv = window.visualViewport
  vv.addEventListener('resize', cb)
  return () => vv.removeEventListener('resize', cb)
}

function getKeyboardSnapshot(): boolean {
  if (typeof window === 'undefined' || !window.visualViewport) return false
  // Only treat as virtual keyboard on compact viewports when visual height shrinks significantly
  if (window.innerWidth >= 1024) return false
  const diff = window.innerHeight - window.visualViewport.height
  return diff > 150
}

export function NavigationProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [moreSheetOpen, setMoreSheetOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [recentIds, setRecentIds] = useState<string[]>([])

  const isKeyboardOpen = useSyncExternalStore(
    subscribeKeyboard,
    getKeyboardSnapshot,
    () => false
  )

  // Hydrate persisted sidebar state & recent routes once on mount
  useEffect(() => {
    const id = setTimeout(() => {
      try {
        setSidebarCollapsed(localStorage.getItem(SIDEBAR_KEY) === '1')
        const raw = localStorage.getItem(RECENT_KEY)
        if (raw) {
          const parsed = JSON.parse(raw)
          if (Array.isArray(parsed)) setRecentIds(parsed.slice(0, 6))
        }
      } catch {
        // Ignore storage errors in private browsing
      }
    }, 0)
    return () => clearTimeout(id)
  }, [])

  // Track recently visited routes
  useEffect(() => {
    const matched = NAV_ITEMS.find(
      (i) => !i.href.includes('?') && (pathname === i.href || pathname.startsWith(i.href + '/'))
    )
    if (!matched) return
    const id = setTimeout(() => {
      setRecentIds((prev) => {
        const next = [matched.id, ...prev.filter((r) => r !== matched.id)].slice(0, 5)
        try {
          localStorage.setItem(RECENT_KEY, JSON.stringify(next))
        } catch {
          // ignore
        }
        return next
      })
    }, 0)
    return () => clearTimeout(id)
  }, [pathname])

  // Global Ctrl/Cmd + K and Escape shortcuts
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((prev) => !prev)
      } else if (event.key === 'Escape') {
        setCommandOpen(false)
        setMobileDrawerOpen(false)
        setMoreSheetOpen(false)
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  // Lock background scroll while mobile drawer or More sheet is open
  useEffect(() => {
    if (!mobileDrawerOpen && !moreSheetOpen) return
    const prevOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prevOverflow
    }
  }, [mobileDrawerOpen, moreSheetOpen])

  const toggleSidebarCollapsed = useCallback(() => {
    setSidebarCollapsed((prev) => {
      const next = !prev
      try {
        localStorage.setItem(SIDEBAR_KEY, next ? '1' : '0')
      } catch {
        // ignore
      }
      return next
    })
  }, [])

  return (
    <NavigationContext.Provider
      value={{
        mobileDrawerOpen,
        setMobileDrawerOpen,
        moreSheetOpen,
        setMoreSheetOpen,
        commandOpen,
        setCommandOpen,
        sidebarCollapsed,
        toggleSidebarCollapsed,
        recentIds,
        isKeyboardOpen,
      }}
    >
      {children}
    </NavigationContext.Provider>
  )
}

export function useNavigation() {
  const ctx = useContext(NavigationContext)
  if (!ctx) {
    throw new Error('useNavigation must be used inside NavigationProvider')
  }
  return ctx
}
