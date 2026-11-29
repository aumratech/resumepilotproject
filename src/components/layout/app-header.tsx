'use client'

import { useState, useRef, useEffect } from 'react'
import {
  Bell,
  Search,
  Sparkles,
  LogOut,
  User as UserIcon,
  Settings,
  Crown,
  LayoutDashboard,
  MessageSquare,
  FileText,
  Layers,
  BookmarkCheck,
  X,
  ArrowRight,
} from 'lucide-react'
import { ThemeToggle } from '@/components/ui/theme-toggle'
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
  { label: 'Dashboard', desc: 'Overview, stats & quick actions', href: '/dashboard', icon: LayoutDashboard },
  { label: 'New AI Chat', desc: 'Analyze a JD & tailor a resume', href: '/chat', icon: MessageSquare },
  { label: 'My Profile', desc: 'Personal info, education, projects & skills', href: '/profile', icon: UserIcon },
  { label: 'My Resumes', desc: 'View, rename, print & export resumes', href: '/resumes', icon: FileText },
  { label: 'Resume Templates', desc: 'Browse & preview ATS templates', href: '/templates', icon: Layers },
  { label: 'Saved Job Descriptions', desc: 'Manage saved JDs & ATS analyses', href: '/saved-jds', icon: BookmarkCheck },
  { label: 'Pricing & Plans', desc: 'View plans and usage limits', href: '/pricing', icon: Crown },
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
  const { plan, isPremium } = usePlan()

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
        {/* Mobile logo with Premium icon */}
        <Link href="/dashboard" className="flex items-center gap-2 md:hidden">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-lg ${
              isPremium
                ? 'bg-gradient-to-tr from-amber-500 to-amber-600 shadow-amber-500/20 shadow-sm'
                : 'brand-gradient'
            }`}
          >
            {isPremium ? (
              <Crown size={16} className="text-white fill-white" />
            ) : (
              <Sparkles size={16} className="text-white" />
            )}
          </div>
          <div className="flex items-center gap-1.5">
            <span className="font-display font-bold text-base tracking-tight">ResumeAI</span>
            {isPremium && (
              <span className="inline-flex items-center gap-0.5 rounded bg-gradient-to-r from-amber-500 to-yellow-500 px-1.5 py-0.5 text-[9px] font-black uppercase text-slate-950">
                <Crown size={9} className="fill-slate-950" />
                PRO
              </span>
            )}
          </div>
        </Link>

        {/* Search trigger (desktop) */}
        <button
          id="command-palette-trigger"
          type="button"
          onClick={() => setCommandOpen(true)}
          className="hidden md:flex items-center gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-sm text-muted-foreground w-64 hover:border-border/80 hover:bg-muted transition-colors cursor-pointer"
        >
          <Search size={14} />
          <span>Search anything...</span>
          <kbd className="ml-auto pointer-events-none flex items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5 font-mono text-[10px]">
            <span>⌘</span>
            <span>K</span>
          </kbd>
        </button>

        <div className="flex items-center gap-2.5 ml-auto">
          {/* Premium Upgrade / Status Pill */}
          {!isPremium ? (
            <Link
              href="/pricing"
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-primary to-indigo-600 px-3 py-1.5 text-xs font-bold text-white shadow-brand-sm hover:opacity-95 transition-all"
            >
              <Crown size={13} className="fill-white" />
              <span className="hidden sm:inline">Upgrade to Pro</span>
              <span className="sm:hidden">Upgrade</span>
            </Link>
          ) : (
            <Link
              href="/pricing"
              className="flex items-center gap-1.5 rounded-full bg-gradient-to-r from-amber-500/15 via-yellow-500/10 to-amber-500/15 border border-amber-500/30 px-3 py-1 text-xs font-bold text-amber-600 dark:text-amber-400 hover:bg-amber-500/20 transition-all shadow-sm"
              title="Premium Subscription Active"
            >
              <Crown size={13} className="text-amber-500 fill-amber-500" />
              <span className="hidden sm:inline font-extrabold">{plan?.planName || 'PRO'}</span>
              <span className="text-[10px] uppercase tracking-wider bg-amber-500/20 px-1.5 py-0.2 rounded font-black">
                MEMBER
              </span>
            </Link>
          )}

          <ThemeToggle />

          {/* Notifications */}
          <div className="relative" ref={notifRef}>
            <button
              id="notifications-button"
              type="button"
              onClick={() => setNotifOpen((prev) => !prev)}
              className="relative flex h-9 w-9 items-center justify-center rounded-lg text-muted-foreground hover:bg-accent hover:text-accent-foreground transition-colors cursor-pointer"
              aria-label="Notifications"
            >
              <Bell size={18} />
              {!isPremium && (
                <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
              )}
            </button>

            {notifOpen && (
              <div className="absolute right-0 mt-2 w-72 rounded-xl border border-border bg-popover p-3 shadow-xl z-50 text-popover-foreground space-y-2.5">
                <div className="flex items-center justify-between border-b border-border pb-2">
                  <span className="text-xs font-semibold text-foreground">Account Status</span>
                  <span className="text-[10px] font-medium text-muted-foreground">
                    {plan?.planName || 'Free Starter'}
                  </span>
                </div>
                <div className="space-y-2 text-xs">
                  <div className="rounded-lg bg-muted/50 p-2.5 space-y-1">
                    <p className="font-medium text-foreground">Monthly Usage</p>
                    <p className="text-muted-foreground">
                      Resumes: {plan?.usage.resumesCount ?? 0}
                      {plan?.limits.maxResumes === -1 ? ' (Unlimited)' : ` / ${plan?.limits.maxResumes ?? 1}`}
                    </p>
                    <p className="text-muted-foreground">
                      AI Prompts: {plan?.usage.aiGenerationsCount ?? 0}
                      {plan?.limits.maxAiGenerations === -1 ? ' (Unlimited)' : ` / ${plan?.limits.maxAiGenerations ?? 10}`}
                    </p>
                  </div>
                  <Link
                    href="/chat"
                    onClick={() => setNotifOpen(false)}
                    className="flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium text-primary hover:bg-primary/10 transition-colors"
                  >
                    <span>Start tailoring a resume with AI</span>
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
              className="relative flex h-9 w-9 items-center justify-center rounded-lg overflow-hidden ring-2 ring-border hover:ring-primary/40 transition-all focus:outline-none cursor-pointer"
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

              {/* Premium Gold Crown on avatar */}
              {isPremium && (
                <span
                  className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-gradient-to-tr from-amber-500 to-yellow-400 text-slate-950 shadow-sm"
                  title="Premium Member"
                >
                  <Crown size={9} className="fill-slate-950" />
                </span>
              )}
            </button>

            {dropdownOpen && (
              <div className="absolute right-0 mt-2 w-60 rounded-xl border border-border bg-popover p-2 shadow-xl z-50 text-popover-foreground">
                <div className="px-3 py-2 border-b border-border mb-1">
                  <p className="text-sm font-semibold truncate">{user.name || 'User'}</p>
                  <p className="text-xs text-muted-foreground truncate">{user.email || ''}</p>

                  {/* Plan Badge in Menu */}
                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-[10px] uppercase font-bold text-muted-foreground">Current Plan</span>
                    {isPremium ? (
                      <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-500/30 px-2 py-0.5 text-[10px] font-black text-amber-600 dark:text-amber-400">
                        <Crown size={10} className="fill-amber-500" />
                        {plan?.planName}
                      </span>
                    ) : (
                      <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                        Free Starter
                      </span>
                    )}
                  </div>
                </div>

                <Link
                  href="/pricing"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold text-primary hover:bg-primary/10 transition-colors"
                >
                  <Crown size={14} />
                  <span>{isPremium ? 'Manage Subscription' : 'Upgrade to Premium'}</span>
                </Link>

                <Link
                  href="/profile"
                  onClick={() => setDropdownOpen(false)}
                  className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-medium hover:bg-accent hover:text-accent-foreground transition-colors"
                >
                  <UserIcon size={14} />
                  <span>My Profile</span>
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
                placeholder="Jump to any page or action..."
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
