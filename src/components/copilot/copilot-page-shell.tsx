'use client'

import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { useEffect, useRef } from 'react'
import { Briefcase } from 'lucide-react'
import { SarvamBadge } from './sarvam-badge'
import { LanguageSelector } from './language-selector'
import { cn } from '@/lib/utils'

const COPILOT_TABS = [
  { label: 'Overview', href: '/copilot' },
  { label: 'JD Analysis', href: '/copilot/jd-intelligence' },
  { label: 'Resume Match', href: '/copilot/skill-gap' },
  { label: 'Skill Gap Analysis', href: '/copilot/skill-gap?tab=missing' },
  { label: 'Learning Roadmap', href: '/copilot/roadmap' },
  { label: 'AI Career Assistant', href: '/copilot/voice-assistant' },
  { label: 'English Coach', href: '/copilot/coach' },
  { label: 'Progress & Projects', href: '/copilot/progress' },
]

export interface CopilotJdOption {
  id: string
  title: string
  company: string | null
  rawText: string
}

interface CopilotPageShellProps {
  title: string
  description: string
  language?: string
  onLanguageChange?: (code: string) => void
  jds?: CopilotJdOption[]
  selectedJdId?: string
  onSelectJd?: (jdId: string) => void
  actions?: React.ReactNode
  children: React.ReactNode
  className?: string
}

export function CopilotPageShell({
  title,
  description,
  language,
  onLanguageChange,
  jds,
  selectedJdId,
  onSelectJd,
  actions,
  children,
  className,
}: CopilotPageShellProps) {
  const pathname = usePathname()
  const activeTabRef = useRef<HTMLAnchorElement>(null)
  const showCopilotTabs =
    pathname === '/copilot' ||
    (pathname.startsWith('/copilot/') &&
      !pathname.startsWith('/copilot/interview-reports') &&
      !pathname.startsWith('/copilot/assessments') &&
      !pathname.startsWith('/copilot/mock-interview'))

  useEffect(() => {
    activeTabRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    })
  }, [pathname])

  return (
    <div className="flex-1 overflow-y-auto min-w-0">
      <div className={cn('mx-auto max-w-6xl px-4 sm:px-6 py-6 pb-24 lg:pb-10 space-y-6', className)}>
        {showCopilotTabs && (
          <nav
            aria-label="Career Copilot sections"
            className="flex items-center gap-1 overflow-x-auto scrollbar-none rounded-xl border border-border bg-muted/50 p-1"
          >
            {COPILOT_TABS.map((t) => {
              const baseHref = t.href.split('?')[0]
              const active =
                baseHref === '/copilot'
                  ? pathname === '/copilot'
                  : pathname === baseHref && !t.href.includes('?')
              return (
                <Link
                  key={t.href}
                  ref={active ? activeTabRef : undefined}
                  href={t.href}
                  className={cn(
                    'shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap',
                    active
                      ? 'bg-card text-foreground font-semibold shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  )}
                >
                  {t.label}
                </Link>
              )
            })}
          </nav>
        )}

        <div className="flex flex-col gap-4 border-b border-border pb-5 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="heading-display text-2xl sm:text-3xl text-foreground">{title}</h1>
              <SarvamBadge />
            </div>
            <p className="text-sm text-muted-foreground max-w-2xl">{description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {jds && onSelectJd && (
              <div className="relative inline-flex items-center">
                <Briefcase
                  size={14}
                  className="pointer-events-none absolute left-2.5 text-muted-foreground"
                />
                {jds.length > 0 ? (
                  <>
                    <select
                      value={selectedJdId ?? ''}
                      onChange={(e) => onSelectJd(e.target.value)}
                      aria-label="Select saved job description"
                      className="appearance-none rounded-lg border border-border bg-card pl-8 pr-7 py-1.5 text-xs font-medium text-foreground max-w-[220px] truncate hover:bg-accent cursor-pointer focus:outline-none focus:ring-2 focus:ring-ring"
                    >
                      <option value="">Select Saved JD...</option>
                      {jds.map((jd) => (
                        <option key={jd.id} value={jd.id}>
                          {jd.title}
                          {jd.company ? ` — ${jd.company}` : ''}
                        </option>
                      ))}
                    </select>
                    <span className="pointer-events-none absolute right-2 text-[9px] text-muted-foreground">
                      ▾
                    </span>
                  </>
                ) : (
                  <Link
                    href="/saved-jds"
                    className="rounded-lg border border-border bg-card pl-8 pr-3 py-1.5 text-xs font-medium text-foreground hover:bg-accent"
                  >
                    Add a Saved JD
                  </Link>
                )}
              </div>
            )}

            {language && onLanguageChange && (
              <LanguageSelector value={language} onChange={onLanguageChange} />
            )}

            {actions}
          </div>
        </div>

        {children}
      </div>
    </div>
  )
}
