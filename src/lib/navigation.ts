import type { LucideIcon } from 'lucide-react'
import {
  Home,
  LayoutDashboard,
  MessageSquare,
  FileText,
  Layers,
  BookmarkCheck,
  Sparkles,
  Compass,
  FileSearch,
  Target,
  Map,
  AudioLines,
  Languages,
  TrendingUp,
  ClipboardCheck,
  GraduationCap,
  Mic,
  BarChart3,
  FileBarChart2,
  ShieldCheck,
  User,
  CreditCard,
  Settings,
} from 'lucide-react'

export type NavGroupId =
  | 'workspace'
  | 'career'
  | 'resume'
  | 'copilot'
  | 'assessments'
  | 'interviews'
  | 'reports'
  | 'account'

export interface NavItem {
  id: string
  label: string
  shortLabel?: string
  href: string
  icon: LucideIcon
  description: string
  group: NavGroupId
  priority: number
  /** Shown in the 5-slot mobile bottom bar (max 4 direct routes + More). */
  mobilePrimary?: boolean
  /** Shown in the desktop top-level sidebar. */
  sidebarPrimary?: boolean
  /** Extra search keywords for Cmd+K and mobile More search. */
  keywords?: string[]
  /** Match exact path only (avoid highlighting parent when child is active). */
  exact?: boolean
}

export interface NavGroupMeta {
  id: NavGroupId
  label: string
}

export const NAV_GROUPS: NavGroupMeta[] = [
  { id: 'workspace', label: 'Workspace' },
  { id: 'career', label: 'Career Development' },
  { id: 'resume', label: 'Resume' },
  { id: 'copilot', label: 'Career Copilot' },
  { id: 'assessments', label: 'Assessments' },
  { id: 'interviews', label: 'Interviews' },
  { id: 'reports', label: 'Reports & Analytics' },
  { id: 'account', label: 'Account' },
]

/**
 * Single source of truth for desktop sidebar, collapsed sidebar, mobile header,
 * mobile bottom nav, left drawer, More sheet, and Ctrl/Cmd+K command palette.
 * Every route listed here is a real, implemented route in this repository.
 */
export const NAV_ITEMS: NavItem[] = [
  // Primary Workspace
  {
    id: 'dashboard',
    label: 'Dashboard',
    shortLabel: 'Home',
    href: '/dashboard',
    icon: LayoutDashboard,
    description: 'Overview, readiness & recent builds',
    group: 'workspace',
    priority: 1,
    sidebarPrimary: true,
    keywords: ['home', 'overview', 'stats'],
  },
  {
    id: 'chat',
    label: 'AI Resume Builder',
    shortLabel: 'Resume AI',
    href: '/chat',
    icon: MessageSquare,
    description: 'Conversational JD analysis & resume generation',
    group: 'workspace',
    priority: 2,
    sidebarPrimary: true,
    keywords: ['chat', 'builder', 'ai', 'cover letter', 'tailor'],
  },
  {
    id: 'resumes',
    label: 'My Resumes',
    shortLabel: 'Resumes',
    href: '/resumes',
    icon: FileText,
    description: 'View, rename, sort, share & export resumes',
    group: 'workspace',
    priority: 3,
    sidebarPrimary: true,
    keywords: ['saved resumes', 'pdf', 'export', 'downloads'],
  },

  // Primary Career Development (Desktop Sidebar)
  {
    id: 'copilot-overview',
    label: 'Career Copilot',
    shortLabel: 'Copilot',
    href: '/copilot',
    icon: Compass,
    description: 'Readiness dashboard & Sarvam AI career tools',
    group: 'career',
    priority: 10,
    sidebarPrimary: true,
    exact: true,
    keywords: ['sarvam', 'readiness', 'streak', 'dashboard'],
  },
  {
    id: 'assessments-hub',
    label: 'Assessments',
    shortLabel: 'Tests',
    href: '/assessments',
    icon: ClipboardCheck,
    description: 'Proctored recruitment tests & coding exams',
    group: 'career',
    priority: 11,
    sidebarPrimary: true,
    keywords: ['tests', 'exams', 'coding', 'mcq', 'proctored'],
  },
  {
    id: 'interviews-hub',
    label: 'Mock Interviews',
    shortLabel: 'Interviews',
    href: '/interviews',
    icon: Mic,
    description: 'Proctored multilingual AI voice interviews',
    group: 'career',
    priority: 12,
    sidebarPrimary: true,
    keywords: ['voice', 'mock', 'hr', 'technical', 'proctored'],
  },
  {
    id: 'reports-hub',
    label: 'Reports & Analytics',
    shortLabel: 'Reports',
    href: '/copilot/interview-reports',
    icon: BarChart3,
    description: 'Unified assessment, interview & proctoring reports',
    group: 'career',
    priority: 13,
    sidebarPrimary: true,
    keywords: ['analytics', 'scores', 'pdf', 'history', 'proctoring'],
  },

  // Resume Overflow (More Menu, Drawer, Cmd+K)
  {
    id: 'templates',
    label: 'Resume Templates',
    href: '/templates',
    icon: Layers,
    description: 'Browse & preview ATS-friendly resume layouts',
    group: 'resume',
    priority: 20,
    keywords: ['layouts', 'design', 'modern', 'minimal'],
  },
  {
    id: 'saved-jds',
    label: 'Saved Job Descriptions',
    href: '/saved-jds',
    icon: BookmarkCheck,
    description: 'Manage target JDs & jump straight into chat',
    group: 'resume',
    priority: 21,
    keywords: ['jd', 'jobs', 'descriptions', 'bookmarks'],
  },

  // Career Copilot Sub-features
  {
    id: 'jd-intelligence',
    label: 'JD Analysis',
    href: '/copilot/jd-intelligence',
    icon: FileSearch,
    description: 'Multilingual JD breakdown & beginner guide',
    group: 'copilot',
    priority: 30,
    keywords: ['sarvam', 'explain', 'telugu', 'hindi', 'pdf'],
  },
  {
    id: 'skill-gap',
    label: 'Resume Match & Skill Gap',
    href: '/copilot/skill-gap',
    icon: Target,
    description: 'Weighted compatibility report & missing skills',
    group: 'copilot',
    priority: 31,
    keywords: ['match', 'compatibility', 'missing skills', 'ats'],
  },
  {
    id: 'roadmap',
    label: 'Learning Roadmap',
    href: '/copilot/roadmap',
    icon: Map,
    description: '3/7/15/30/60-day study plan in your language',
    group: 'copilot',
    priority: 32,
    keywords: ['study', 'plan', 'daily', 'quiz', 'learn'],
  },
  {
    id: 'voice-assistant',
    label: 'AI Career Assistant',
    href: '/copilot/voice-assistant',
    icon: AudioLines,
    description: 'Dedicated multilingual voice career assistant',
    group: 'copilot',
    priority: 33,
    keywords: ['voice', 'assistant', 'commands', 'audio'],
  },
  {
    id: 'coach',
    label: 'Communication Coach',
    href: '/copilot/coach',
    icon: Languages,
    description: 'Native language to professional English coaching',
    group: 'copilot',
    priority: 34,
    keywords: ['telugu', 'hindi', 'english', 'speaking', 'grammar'],
  },
  {
    id: 'progress',
    label: 'Career Progress & Projects',
    href: '/copilot/progress',
    icon: TrendingUp,
    description: 'Learning streaks & portfolio project ideas',
    group: 'copilot',
    priority: 35,
    keywords: ['projects', 'portfolio', 'streak', 'milestones'],
  },

  // Assessments Sub-features
  {
    id: 'skill-tests',
    label: 'Quick Skill Tests',
    href: '/copilot/assessments',
    icon: GraduationCap,
    description: 'Practice MCQ, SQL & scenario skill checks',
    group: 'assessments',
    priority: 40,
    keywords: ['practice', 'quiz', 'sql', 'mcq'],
  },

  // Interviews Sub-features
  {
    id: 'practice-interview',
    label: 'Interview Practice Sandbox',
    href: '/copilot/mock-interview',
    icon: Mic,
    description: 'Interactive coaching mock interview with feedback',
    group: 'interviews',
    priority: 50,
    keywords: ['practice', 'unproctored', 'coaching'],
  },

  // Reports Sub-features
  {
    id: 'assessment-reports',
    label: 'Assessment Reports',
    href: '/copilot/interview-reports?tab=assessments',
    icon: FileBarChart2,
    description: 'Section scores, accuracy & PDF downloads',
    group: 'reports',
    priority: 60,
    keywords: ['results', 'marks', 'accuracy'],
  },
  {
    id: 'proctoring-summary',
    label: 'Proctoring Summary',
    href: '/copilot/interview-reports?tab=proctoring',
    icon: ShieldCheck,
    description: 'Transparent timestamped monitoring event logs',
    group: 'reports',
    priority: 61,
    keywords: ['events', 'violations', 'audit', 'logs'],
  },

  // Account
  {
    id: 'profile',
    label: 'My Profile',
    href: '/profile',
    icon: User,
    description: 'Personal info, education, experience, projects & skills',
    group: 'account',
    priority: 70,
    keywords: ['education', 'experience', 'projects', 'certifications', 'skills'],
  },
  {
    id: 'pricing',
    label: 'Billing & Plans',
    href: '/pricing',
    icon: CreditCard,
    description: 'Subscription, upgrades & transaction history',
    group: 'account',
    priority: 71,
    keywords: ['subscription', 'plan', 'refund', 'invoice', 'payment'],
  },
  {
    id: 'settings',
    label: 'Settings',
    href: '/settings',
    icon: Settings,
    description: 'Account preferences, data export & security',
    group: 'account',
    priority: 72,
    keywords: ['preferences', 'export', 'delete account', 'password'],
  },
]

/** Exactly 4 primary direct links for Mobile Bottom Nav (5th slot is "More"). */
export const MOBILE_PRIMARY_NAV: Array<{
  id: string
  label: string
  href: string
  icon: LucideIcon
}> = [
  { id: 'dashboard', label: 'Home', href: '/dashboard', icon: Home },
  { id: 'chat', label: 'Resume AI', href: '/chat', icon: FileText },
  { id: 'copilot-overview', label: 'Copilot', href: '/copilot', icon: Sparkles },
  { id: 'assessments-hub', label: 'Tests', href: '/assessments', icon: ClipboardCheck },
]

export function getSidebarWorkspaceItems(): NavItem[] {
  return NAV_ITEMS.filter((i) => i.group === 'workspace' && i.sidebarPrimary)
}

export function getSidebarCareerItems(): NavItem[] {
  return NAV_ITEMS.filter((i) => i.group === 'career' && i.sidebarPrimary)
}

export function getAccountItems(): NavItem[] {
  return NAV_ITEMS.filter((i) => i.group === 'account')
}

export function getGroupedOverflowItems(): Array<{ group: NavGroupMeta; items: NavItem[] }> {
  const sections: NavGroupId[] = ['resume', 'copilot', 'assessments', 'interviews', 'reports', 'account']
  return sections
    .map((id) => ({
      group: NAV_GROUPS.find((g) => g.id === id)!,
      items: NAV_ITEMS.filter((i) => i.group === id),
    }))
    .filter((entry) => entry.items.length > 0)
}

export function isRouteActive(pathname: string, item: Pick<NavItem, 'href' | 'exact'>): boolean {
  const baseHref = item.href.split('?')[0]
  if (item.exact) return pathname === baseHref
  if (baseHref === '/copilot') {
    return (
      pathname === '/copilot' ||
      (pathname.startsWith('/copilot/') && !pathname.startsWith('/copilot/interview-reports'))
    )
  }
  return pathname === baseHref || pathname.startsWith(baseHref + '/')
}

export function isMobilePrimaryActive(pathname: string, id: string): boolean {
  if (id === 'dashboard') return pathname === '/dashboard' || pathname.startsWith('/dashboard/')
  if (id === 'chat') return pathname === '/chat' || pathname.startsWith('/chat/')
  if (id === 'copilot-overview') {
    return (
      pathname === '/copilot' ||
      (pathname.startsWith('/copilot/') &&
        !pathname.startsWith('/copilot/interview-reports') &&
        !pathname.startsWith('/copilot/assessments'))
    )
  }
  if (id === 'assessments-hub') {
    return pathname.startsWith('/assessments') || pathname.startsWith('/copilot/assessments')
  }
  return false
}

export function isMoreOverflowActive(pathname: string): boolean {
  return !MOBILE_PRIMARY_NAV.some((p) => isMobilePrimaryActive(pathname, p.id))
}

export function getPageTitleForPath(pathname: string): string {
  const sorted = [...NAV_ITEMS].sort(
    (a, b) => b.href.split('?')[0].length - a.href.split('?')[0].length
  )
  const found = sorted.find((i) => pathname === i.href.split('?')[0] || pathname.startsWith(i.href.split('?')[0] + '/'))
  return found?.label ?? 'PadiCV'
}

export function searchNavigation(query: string): NavItem[] {
  const q = query.trim().toLowerCase()
  if (!q) return NAV_ITEMS
  return NAV_ITEMS.filter(
    (item) =>
      item.label.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q) ||
      (item.keywords ?? []).some((k) => k.toLowerCase().includes(q))
  )
}
