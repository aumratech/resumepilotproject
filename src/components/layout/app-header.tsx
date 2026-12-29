'use client'

import { useState, useRef, useEffect } from 'react'
import {
  Bell,
  Search,
  Sparkles,
  LogOut,
  User as UserIcon,
  Settings,
  CreditCard,
  LayoutDashboard,
  MessageSquare,
  FileText,
  Layers,
  BookmarkCheck,
  X,
  ArrowRight,
  Compass,
  Mic,
  Target,
  Map,
  Languages,
  GraduationCap,
} from 'lucide-react'
import { ThemeToggle } from '@/components/ui/theme-toggle'
import { BrandLogo } from '@/components/brand-logo'
import { getInitials } from '@/lib/utils'
import Image from 'next/image'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import type { User } from 'next-auth'
import { signOut } from 'next-auth/react'
import { usePlan } from '@/components/providers/plan-provider'

interface AppHeaderProps {
  user: User
}

const QUICK_COMMANDS = [
  { label: 'Dashboard', desc: 'Overview, readiness & recent builds', href: '/dashboard', icon: LayoutDashboard },
  { label: 'New AI Chat', desc: 'Analyze a JD & tailor a resume', href: '/chat', icon: MessageSquare },
  { label: 'My Profile', desc: 'Personal info, education, projects & skills', href: '/profile', icon: UserIcon },
  { label: 'My Resumes', desc: 'View, rename, sort & export resumes', href: '/resumes', icon: FileText },
  { label: 'Resume Templates', desc: 'Browse & preview ATS templates', href: '/templates', icon: Layers },
  { label: 'Saved Job Descriptions', desc: 'Manage saved JDs & jump into chat', href: '/saved-jds', icon: BookmarkCheck },
  { label: 'Billing & Plans', desc: 'Manage subscription & transactions', href: '/pricing', icon: CreditCard },
  { label: 'Career Dashboard', desc: 'Readiness analytics & streaks (Sarvam AI)', href: '/copilot', icon: Compass },
  { label: 'JD Intelligence', desc: 'Multilingual JD breakdown (Sarvam AI)', href: '/copilot/jd-intelligence', icon: FileText },
  { label: 'Skill Gap Analysis', desc: 'Weighted match report & gaps', href: '/copilot/skill-gap', icon: Target },
  { label: 'AI Learning Roadmap', desc: 'Daily study plan in your language', href: '/copilot/roadmap', icon: Map },
  { label: 'AI Mock Interview', desc: 'Voice mock interview with Bulbul & Saaras', href: '/copilot/mock-interview', icon: Mic },
  { label: 'Communication Coach', desc: 'Native language to professional English', href: '/copilot/coach', icon: Languages },
  { label: 'AI Skill Assessment', desc: 'MCQ, SQL & scenario tests', href: '/copilot/assessments', icon: GraduationCap },
  { label: 'Settings', desc: 'Account, export data & preferences', href: '/settings', icon: Settings },
]

export function AppHeader({ user }: AppHeaderProps) {
  const router = useRouter()
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [commandOpen, setCommandOpen] = useState(false)
  const [commandQuery, setCommandQuery] = useState('')
  const dropdownRef = useRef<HTMLDivElement>(null)
  const notifRef = useRef<HTMLDivElement>(null)
  const commandInputRef = useRef<HTMLInputElement>(null)
  const { plan } = usePlan()

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target as Node)) {
        setDropdownOpen(false)
      }
      if (notifRef.current && !notifRef.current.contains(event.target as Node)) {
        setNotifOpen(false)
      }
    }
    function handleKeyDown(event: KeyboardEvent) {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault()
        setCommandOpen((prev) => !prev)
      } else if (event.key === 'Escape') {
        setCommandOpen(false)
        setNotifOpen(false)
        setDropdownOpen(false)
      }
    }
    document.addEventListener('mousedown', handleClickOutside)
    document.addEventListener('keydown', handleKeyDown)
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [])

  useEffect(() => {
    if (commandOpen) {
      setTimeout(() => commandInputRef.current?.focus(), 20)
    }
  }, [commandOpen])

  const filteredCommands = QUICK_COMMANDS.filter((item) => {
    const q = commandQuery.trim().toLowerCase()
    if (!q) return true
    return item.label.toLowerCase().includes(q) || item.desc.toLowerCase().includes(q)
  })

  const navigateTo = (href: string) => {
    setCommandOpen(false)
    setCommandQuery('')
    router.push(href)
  }

  return (
    <>
      <header className="flex items-center justify-between h-16 px-4 md:px-6 border-b border-border bg-background/95 backdrop-blur-sm shrink-0 sticky top-0 z-40">
        {/* Mobile logo */}
        <Link href="/dashboard" className="flex items-center md:hidden" aria-label="Padi CV by Aumra Corp">
          <BrandLogo className="h-9 w-auto" />
        </Link>

        {/* Search trigger (desktop) */}
        <button
          id="command-palette-trigger"
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden md:flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground w-64 hover:border-border/80 hover:bg-muted transition-colors cursor-pointer"
        >
          <Search size={14} />
          <span>Jump to...</span>
          <kbd className="ml-auto pointer-events-none flex items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            <span>⌘</span>
            <span>K</span>
          </kbd>
        </button>

        <div className="flex items-center gap-2 ml-auto">
          <Link
            href="/pricing"
            className="hidden sm:inline-flex items-center rounded-md border border-border px-2.5 py-1 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors"
            title="View plan & billing"
          >
            {plan?.planName || 'Free'}
          </Link>

          <Link
            href="/chat"
            className="hidden sm:inline-flex items-center gap-1.5 rounded-lg bg-primary px-3 py-1.5 text-xs font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-colors"
          >
            <Sparkles size={13} />
            <span>New AI Chat</span>
          </Link>

          <ThemeToggle />

          {/* Usage & Status Popover */}
          <div className="relative" ref={notifRef}>
            <button
              id="notifications-button"
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
              aria-label="Account status"
            >
              <Bell size={17} />
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-border bg-popover p-3 shadow-xl z-50 text-popover-foreground space-y-2.5">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="text-xs font-semibold text-foreground">Account Overview</span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {plan?.planName || 'Free Starter'}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="rounded-lg bg-muted/50 p-2.5 space-y-1">
                    <p className="font-medium text-foreground">Monthly Quota</p>
                    <p className="text-muted-foreground">
                      Resumes: {plan?.usage.resumesCount ?? 0}
                      {plan?.limits.maxResumes === -1 ? ' / Unlimited' : ` / ${plan?.limits.maxResumes ?? 1}`}
                    </p>
                    <p className="text-muted-foreground">
                      AI Prompts: {plan?.usage.aiGenerationsCount ?? 0}
                      {plan?.limits.maxAiGenerations === -1 ? ' / Unlimited' : ` / ${plan?.limits.maxAiGenerations ?? 10}`}
                    </p>
                  </div>
                  <Link
                    href="/pricing"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                  >
                    <span>Manage billing &amp; usage</span>
                    <ArrowRight size={13} />
                  </Link>
                </div>
              </div>
            )}
          </div>

          {/* User avatar & dropdown */}
          <div className="relative" ref={dropdownRef}>
            <button
              id="user-menu-trigger"
              type="button"
              onClick={() => setDropdownOpen(!dropdownOpen)}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg overflow-hidden ring-1 ring-border hover:ring-primary/50 transition-all focus:outline-none cursor-pointer"
              aria-label="User menu"
            >
              {user.image ? (
                <Image
                  src={user.image}
                  alt={user.name ?? 'User'}
                  width={36}
                  height={36}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center brand-gradient text-white text-xs font-bold">
                  {getInitials(user.name)}
                </div>
              )}
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-popover p-2 shadow-xl z-50 text-popover-foreground">
                <div className="px-3 py-2 border-b border-border mb-1">
                  <p className="text-sm font-semibold truncate">{user.name || 'User'}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email || ''}</p>
                </div>

                <Link
                  href="/profile"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
                >
                  <UserIcon size={14} />
                  <span>My Profile</span>
                </Link>

                <Link
                  href="/pricing"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
                >
                  <CreditCard size={14} />
                  <span>Billing &amp; Plans</span>
                </Link>

                <Link
                  href="/settings"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
                >
                  <Settings size={14} />
                  <span>Settings</span>
                </Link>

                <button
                  type="button"
                  onClick={() => signOut({ callbackUrl: '/login' })}
                  className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-destructive hover:bg-destructive/10 transition-colors mt-1 border-t border-border pt-2 cursor-pointer"
                >
                  <LogOut size={14} />
                  <span>Sign out</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </header>

      {/* Command Palette Modal (⌘K) */}
      {commandOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center bg-black/50 backdrop-blur-sm pt-20 px-4"
          onClick={() => setCommandOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-border bg-card shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 px-4 py-3 border-b border-border">
              <Search size={16} className="text-muted-foreground shrink-0" />
              <input
                ref={commandInputRef}
                type="text"
                value={commandQuery}
                onChange={(e) => setCommandQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && filteredCommands.length > 0) {
                    navigateTo(filteredCommands[0].href)
                  }
                }}
                placeholder="Jump to any page..."
                className="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
              />
              <button
                type="button"
                onClick={() => setCommandOpen(false)}
                className="p-1 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
                aria-label="Close search"
              >
                <X size={15} />
              </button>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {filteredCommands.length === 0 ? (
                <p className="py-8 text-center text-xs text-muted-foreground">
                  No matching pages found.
                </p>
              ) : (
                filteredCommands.map((cmd) => (
                  <button
                    key={cmd.href}
                    type="button"
                    onClick={() => navigateTo(cmd.href)}
                    className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-left hover:bg-accent transition-colors cursor-pointer"
                  >
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <cmd.icon size={15} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-medium text-foreground truncate">{cmd.label}</p>
                      <p className="text-xs text-muted-foreground truncate">{cmd.desc}</p>
                    </div>
                    <ArrowRight size={14} className="text-muted-foreground shrink-0" />
                  </button>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
