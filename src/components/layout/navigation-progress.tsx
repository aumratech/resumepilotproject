'use client'

import { useEffect, useState } from 'react'
import { usePathname, useSearchParams } from 'next/navigation'

export function NavigationProgress() {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const startTimer = setTimeout(() => setLoading(true), 0)
    const endTimer = setTimeout(() => setLoading(false), 400)
    return () => {
      clearTimeout(startTimer)
      clearTimeout(endTimer)
    }
  }, [pathname, searchParams])

  if (!loading) return null

  return (
    <div className="fixed top-0 left-0 right-0 z-50 h-1 bg-transparent pointer-events-none">
      <div className="h-full bg-gradient-to-r from-primary via-indigo-500 to-violet-500 animate-pulse w-full shadow-lg shadow-primary/30 transition-all duration-300" />
    </div>
  )
}
