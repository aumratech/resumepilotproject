'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { Menu } from 'lucide-react'
import {
  MOBILE_PRIMARY_NAV,
  isMobilePrimaryActive,
  isMoreOverflowActive,
} from '@/lib/navigation'
import { useNavigation } from './navigation-provider'
import { cn } from '@/lib/utils'

export function MobileBottomNav() {
  const pathname = usePathname()
  const { moreSheetOpen, setMoreSheetOpen, isKeyboardOpen } = useNavigation()

  // Hide cleanly while typing with virtual keyboard on mobile so input composer stays accessible
  if (isKeyboardOpen) return null

  const moreActive = moreSheetOpen || isMoreOverflowActive(pathname)

  return (
    <nav
      aria-label="Mobile bottom navigation"
      className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-5 items-center bg-card/95 backdrop-blur-xl border-t border-border px-1 pt-1.5 pb-safe lg:hidden"
    >
      {MOBILE_PRIMARY_NAV.map((item) => {
        const isActive = !moreSheetOpen && isMobilePrimaryActive(pathname, item.id)
        return (
          <Link
            key={item.id}
            href={item.href}
            aria-current={isActive ? 'page' : undefined}
            className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 rounded-xl active:scale-95 transition-transform"
          >
            <div
              className={cn(
                'flex h-7 w-10 items-center justify-center rounded-full transition-colors',
                isActive
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground'
              )}
            >
              <item.icon size={18} />
            </div>
            <span
              className={cn(
                'text-[10px] font-medium leading-tight whitespace-nowrap',
                isActive ? 'text-foreground font-semibold' : 'text-muted-foreground'
              )}
            >
              {item.label}
            </span>
          </Link>
        )
      })}

      {/* 5th Slot: More Menu (opens ALL overflow features) */}
      <button
        type="button"
        onClick={() => setMoreSheetOpen(!moreSheetOpen)}
        aria-expanded={moreSheetOpen}
        aria-label="More features"
        className="flex flex-col items-center justify-center gap-0.5 min-h-[48px] px-1 rounded-xl active:scale-95 transition-transform cursor-pointer"
      >
        <div
          className={cn(
            'flex h-7 w-10 items-center justify-center rounded-full transition-colors',
            moreActive
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground'
          )}
        >
          <Menu size={18} />
        </div>
        <span
          className={cn(
            'text-[10px] font-medium leading-tight whitespace-nowrap',
            moreActive ? 'text-foreground font-semibold' : 'text-muted-foreground'
          )}
        >
          More
        </span>
      </button>
    </nav>
  )
}
