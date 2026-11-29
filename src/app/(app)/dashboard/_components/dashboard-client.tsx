'use client'

import { motion } from 'framer-motion'
import {
  FileText,
  MessageSquare,
  User,
  Clock,
  Sparkles,
  Plus,
  ChevronRight,
  TrendingUp,
  Zap,
  BookOpen,
  Crown,
  ArrowRight,
  BookmarkCheck,
  CheckCircle2,
  Circle,
  Download,
} from 'lucide-react'
import Link from 'next/link'
import { cn, formatDate } from '@/lib/utils'
import type { User as AuthUser } from 'next-auth'
import { EmailVerificationBanner } from '@/components/email-verification-banner'
import { usePlan } from '@/components/providers/plan-provider'

const fade = {
  container: {
    hidden: { opacity: 0 },
    show: {
      opacity: 1,
      transition: { staggerChildren: 0.03 },
    },
  },
  item: {
    hidden: { opacity: 0, y: 10 },
    show: { opacity: 1, y: 0, transition: { duration: 0.25 } },
  },
}

interface DashboardClientProps {
  user: AuthUser & { emailVerified?: Date | string | null }
  profile: Record<string, unknown> | null
  recentResumes: Record<string, unknown>[]
  recentChats: Record<string, unknown>[]
  recentActivity: Record<string, unknown>[]
}

function ProfileCompletionRing({ score }: { score: number }) {
  const radius = 36
  const circumference = 2 * Math.PI * radius
  const strokeDashoffset = circumference - (score / 100) * circumference

  return (
    <div className="relative flex items-center justify-center shrink-0">
      <svg width="88" height="88" className="-rotate-90">
        <circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="6"
          className="text-muted"
        />
        <motion.circle
          cx="44"
          cy="44"
          r={radius}
          fill="none"
          stroke="url(#ring-gradient)"
          strokeWidth="6"
          strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset }}
          transition={{ duration: 0.6, ease: 'easeOut' }}
        />
        <defs>
          <linearGradient id="ring-gradient" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="hsl(238 84% 67%)" />
            <stop offset="100%" stopColor="hsl(262 83% 58%)" />
          </linearGradient>
        </defs>
      </svg>
      <div className="absolute text-center">
        <span className="block text-xl font-bold font-display">{score}%</span>
      </div>
    </div>
  )
}

const quickActions = [
  {
    label: 'New AI Chat',
    desc: 'Paste a JD & generate a tailored resume',
    icon: MessageSquare,
    href: '/chat',
    color: 'from-violet-500 to-purple-600',
  },
  {
    label: 'Edit Profile',
    desc: 'Update education, projects & skills',
    icon: User,
    href: '/profile',
    color: 'from-blue-500 to-cyan-600',
  },
  {
    label: 'Saved JDs',
    desc: 'Analyze & match target job descriptions',
    icon: BookmarkCheck,
    href: '/saved-jds',
    color: 'from-emerald-500 to-teal-600',
  },
  {
    label: 'Explore Templates',
    desc: 'Choose an ATS-friendly resume style',
    icon: BookOpen,
    href: '/templates',
    color: 'from-orange-500 to-rose-600',
  },
]

const activityMeta: Record<string, { label: string; icon: typeof Clock }> = {
  AI_CHAT_GENERATION: { label: 'AI Chat Prompt', icon: Sparkles },
  PDF_DOWNLOAD: { label: 'Resume PDF Downloaded', icon: Download },
  PLAN_PURCHASE: { label: 'Plan Upgraded', icon: Crown },
  resume_generated: { label: 'Resume Generated', icon: FileText },
  chat_created: { label: 'Chat Started', icon: MessageSquare },
  profile_updated: { label: 'Profile Updated', icon: User },
  jd_saved: { label: 'Job Description Saved', icon: BookmarkCheck },
}

function UsageBar({
  label,
  used,
  limit,
}: {
  label: string
  used: number
  limit: number
}) {
  const unlimited = limit === -1
  const pct = unlimited ? 100 : limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0

  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-medium">{label}</span>
        <span className="font-semibold text-foreground">
          {used} {unlimited ? '/ ∞' : `/ ${limit}`}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            unlimited ? 'bg-emerald-500' : pct >= 90 ? 'bg-amber-500' : 'bg-primary'
          )}
          style={{ width: `${unlimited ? 100 : pct}%` }}
        />
      </div>
    </div>
  )
}

export function DashboardClient({
  user,
  profile,
  recentResumes,
  recentChats,
  recentActivity,
}: DashboardClientProps) {
  const { plan, isPremium } = usePlan()

  const checklist = [
    { label: 'Personal Info', tab: 'personal', done: Boolean(profile?.personalInfo) },
    { label: 'Education', tab: 'education', done: ((profile?.educations as unknown[]) ?? []).length > 0 },
    { label: 'Experience', tab: 'experience', done: ((profile?.experiences as unknown[]) ?? []).length > 0 },
    { label: 'Projects', tab: 'projects', done: ((profile?.projects as unknown[]) ?? []).length > 0 },
    { label: 'Skills', tab: 'skills', done: ((profile?.skills as unknown[]) ?? []).length > 0 },
    { label: 'Certifications', tab: 'certifications', done: ((profile?.certifications as unknown[]) ?? []).length > 0 },
  ]

  const filledCount = checklist.filter((item) => item.done).length
  const completionScore = profile ? Math.round((filledCount / checklist.length) * 100) : 0
  const skillsCount = ((profile?.skills as unknown[]) ?? []).length
  const projectsCount = ((profile?.projects as unknown[]) ?? []).length

  const resumesUsed = plan?.usage.resumesCount ?? recentResumes.length
  const resumesLimit = plan?.limits.maxResumes ?? 1
  const aiUsed = plan?.usage.aiGenerationsCount ?? 0
  const aiLimit = plan?.limits.maxAiGenerations ?? 10
  const pdfUsed = plan?.usage.pdfDownloadsCount ?? 0
  const pdfLimit = plan?.limits.maxPdfDownloads ?? 5

  const showReadinessTop = completionScore <= 90
  const showReadinessBottom = completionScore > 90 && completionScore < 100

  const profileReadinessCard = (
    <motion.div variants={fade.item} className="premium-card p-6 flex flex-col justify-between">
      <div>
        <div className="flex items-start justify-between gap-2 mb-5">
          <div>
            <h2 className="font-semibold text-foreground">Profile Readiness</h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              Click any missing section to complete it
            </p>
          </div>
        </div>

        <div className="flex items-center gap-5 mb-5">
          <ProfileCompletionRing score={completionScore} />
          <div className={cn('flex-1 grid gap-1.5', showReadinessBottom ? 'grid-cols-2 sm:grid-cols-3' : 'grid-cols-1')}>
            {checklist.map((item) => (
              <Link
                key={item.tab}
                href={`/profile?tab=${item.tab}`}
                className="flex items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-accent transition-colors"
              >
                {item.done ? (
                  <CheckCircle2 size={14} className="text-emerald-500 shrink-0" />
                ) : (
                  <Circle size={14} className="text-muted-foreground/40 shrink-0" />
                )}
                <span className={cn(item.done ? 'text-foreground font-medium' : 'text-muted-foreground')}>
                  {item.label}
                </span>
              </Link>
            ))}
          </div>
        </div>
      </div>

      <Link
        href="/profile"
        className="inline-flex items-center justify-between w-full rounded-xl border border-border bg-muted/40 px-3.5 py-2.5 text-xs font-semibold text-foreground hover:bg-accent transition-colors"
      >
        <span>Complete Your Profile</span>
        <ChevronRight size={14} className="text-muted-foreground" />
      </Link>
    </motion.div>
  )

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'

  return (
    <div className="h-full overflow-y-auto">
      <motion.div
        variants={fade.container}
        initial="hidden"
        animate="show"
        className="p-4 md:p-8 max-w-7xl mx-auto space-y-6 pb-24 md:pb-10"
      >
        <EmailVerificationBanner email={user?.email ?? undefined} isVerified={Boolean(user?.emailVerified)} />

        {/* Welcome Header */}
        <motion.div
          variants={fade.item}
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
        >
          <div className="space-y-1">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
              {greeting}
            </p>
            <h1 className="heading-display text-3xl md:text-4xl text-foreground">
              Welcome back, {user.name?.split(' ')[0] ?? 'there'}
            </h1>
            <p className="text-muted-foreground text-sm">
              Track your resume readiness, AI usage, and recent tailored builds.
            </p>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <Link
              href="/profile"
              className="inline-flex items-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-medium text-foreground hover:bg-accent transition-colors"
            >
              <User size={15} />
              <span>Profile</span>
            </Link>
            <Link
              href="/chat"
              className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-brand-sm hover:bg-primary/90 transition-all"
            >
              <Sparkles size={15} />
              <span>New AI Chat</span>
            </Link>
          </div>
        </motion.div>

        {/* KPI Stats Row */}
        <motion.div
          variants={fade.item}
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="premium-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Resumes Created</p>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText size={14} />
              </div>
            </div>
            <p className="text-2xl font-bold font-display">{resumesUsed}</p>
            <p className="text-[11px] text-muted-foreground">
              {resumesLimit === -1 ? 'Unlimited plan' : `of ${resumesLimit} allowed`}
            </p>
          </div>

          <div className="premium-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">AI Prompts (Month)</p>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-violet-500/10 text-violet-500">
                <MessageSquare size={14} />
              </div>
            </div>
            <p className="text-2xl font-bold font-display">{aiUsed}</p>
            <p className="text-[11px] text-muted-foreground">
              {aiLimit === -1 ? 'Unlimited this month' : `of ${aiLimit} monthly quota`}
            </p>
          </div>

          <div className="premium-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Profile Score</p>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-emerald-500/10 text-emerald-500">
                <TrendingUp size={14} />
              </div>
            </div>
            <p className="text-2xl font-bold font-display">{completionScore}%</p>
            <p className="text-[11px] text-muted-foreground">
              {filledCount} of {checklist.length} sections ready
            </p>
          </div>

          <div className="premium-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-muted-foreground">Skills Added</p>
              <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-500/10 text-amber-500">
                <Zap size={14} />
              </div>
            </div>
            <p className="text-2xl font-bold font-display">{skillsCount}</p>
            <p className="text-[11px] text-muted-foreground">
              {projectsCount} {projectsCount === 1 ? 'project' : 'projects'} saved
            </p>
          </div>
        </motion.div>

        {/* Main Bento Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {showReadinessTop && profileReadinessCard}

          {/* Right Columns: Quick Actions + Plan Usage */}
          <motion.div
            variants={fade.item}
            className={cn('flex flex-col gap-5', showReadinessTop ? 'lg:col-span-2' : 'lg:col-span-3')}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {quickActions.map((action) => (
                <Link
                  key={action.href}
                  href={action.href}
                  className="group premium-card p-4 flex items-center gap-3.5 hover:border-primary/30 transition-all"
                >
                  <div
                    className={cn(
                      'flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br text-white shadow-sm',
                      action.color
                    )}
                  >
                    <action.icon size={18} />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                      {action.label}
                    </p>
                    <p className="text-xs text-muted-foreground truncate">{action.desc}</p>
                  </div>
                  <ChevronRight
                    size={15}
                    className="text-muted-foreground opacity-50 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0"
                  />
                </Link>
              ))}
            </div>

            {/* Plan & Monthly Quota Card */}
            <div className="premium-card p-5 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className={cn(
                      'flex h-8 w-8 items-center justify-center rounded-lg',
                      isPremium ? 'bg-amber-500/15 text-amber-500' : 'bg-primary/10 text-primary'
                    )}
                  >
                    {isPremium ? <Crown size={16} /> : <Sparkles size={16} />}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-foreground">
                      {plan?.planName || 'Free Starter'} Plan
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Monthly usage & feature limits
                    </p>
                  </div>
                </div>

                <Link
                  href="/pricing"
                  className="inline-flex items-center gap-1 rounded-lg bg-primary/10 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-primary/20 transition-colors"
                >
                  <span>{isPremium ? 'Manage' : 'Upgrade'}</span>
                  <ArrowRight size={12} />
                </Link>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
                <UsageBar label="Resumes" used={resumesUsed} limit={resumesLimit} />
                <UsageBar label="AI Prompts" used={aiUsed} limit={aiLimit} />
                <UsageBar label="PDF Downloads" used={pdfUsed} limit={pdfLimit} />
              </div>
            </div>
          </motion.div>
        </div>

        {/* Lower Section: Recent Resumes & Chats/Activity */}
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Recent Resumes */}
          <motion.div variants={fade.item} className="lg:col-span-2 space-y-3.5">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-foreground">Recent Resumes</h2>
              <Link
                href="/resumes"
                className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
              >
                View all <ChevronRight size={12} />
              </Link>
            </div>

            {recentResumes.length === 0 ? (
              <div className="premium-card p-10 flex flex-col items-center gap-3.5 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
                  <Sparkles size={22} />
                </div>
                <div>
                  <p className="font-semibold text-foreground">No resumes created yet</p>
                  <p className="text-xs text-muted-foreground mt-1 max-w-sm">
                    Paste a job description in AI Chat and generate your first ATS-tailored resume in seconds.
                  </p>
                </div>
                <Link
                  href="/chat"
                  className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2 text-xs font-semibold text-primary-foreground hover:bg-primary/90 transition-colors shadow-brand-sm"
                >
                  <Plus size={14} />
                  Create First Resume
                </Link>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {recentResumes.map((resume) => {
                  const r = resume as Record<string, unknown>
                  const jd = r.job_descriptions as { title?: string | null } | null | undefined
                  return (
                    <Link
                      key={r.id as string}
                      href={`/resumes/${r.id}`}
                      className="group premium-card p-4 space-y-3 flex flex-col justify-between"
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary/10 text-primary">
                            <FileText size={18} />
                          </div>
                          <span className="text-[10px] rounded-full bg-muted px-2 py-0.5 text-muted-foreground font-mono">
                            v{r.version as number}
                          </span>
                        </div>
                        <div>
                          <p className="text-sm font-semibold text-foreground group-hover:text-primary transition-colors truncate">
                            {(r.title as string) || 'Untitled Resume'}
                          </p>
                          <p className="text-xs text-muted-foreground mt-0.5 truncate">
                            {jd?.title ? `Target: ${jd.title}` : `Updated ${formatDate(r.updatedAt as string)}`}
                          </p>
                        </div>
                      </div>

                      {Boolean(r.atsScore) && (
                        <div className="flex items-center gap-2 pt-1">
                          <div className="h-1.5 flex-1 rounded-full bg-muted overflow-hidden">
                            <div
                              className="h-full rounded-full bg-emerald-500 transition-all"
                              style={{ width: `${Number(r.atsScore)}%` }}
                            />
                          </div>
                          <span className="text-[10px] font-medium text-muted-foreground shrink-0">
                            {String(r.atsScore)}% ATS
                          </span>
                        </div>
                      )}
                    </Link>
                  )
                })}
              </div>
            )}
          </motion.div>

          {/* Recent Chats & Activity */}
          <motion.div variants={fade.item} className="space-y-5">
            {/* Recent AI Chats */}
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-foreground">Recent AI Chats</h2>
                <Link
                  href="/chat"
                  className="text-xs font-medium text-primary hover:underline flex items-center gap-1"
                >
                  Open chat <ChevronRight size={12} />
                </Link>
              </div>

              <div className="premium-card divide-y divide-border">
                {recentChats.length === 0 ? (
                  <div className="p-5 text-center text-xs text-muted-foreground">
                    No AI chats yet. Start one to analyze a job description.
                  </div>
                ) : (
                  recentChats.slice(0, 4).map((chat) => {
                    const c = chat as Record<string, unknown>
                    return (
                      <Link
                        key={c.id as string}
                        href="/chat"
                        className="flex items-center gap-3 px-4 py-3 hover:bg-accent/40 transition-colors"
                      >
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                          <MessageSquare size={13} />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="text-xs font-medium text-foreground truncate">
                            {(c.title as string) || 'Untitled Chat'}
                          </p>
                          <p className="text-[11px] text-muted-foreground">
                            {formatDate(c.updatedAt as string)}
                          </p>
                        </div>
                      </Link>
                    )
                  })
                )}
              </div>
            </div>

            {/* Recent Activity */}
            {recentActivity.length > 0 && (
              <div className="space-y-3">
                <h2 className="font-semibold text-foreground">Recent Activity</h2>
                <div className="premium-card divide-y divide-border">
                  {recentActivity.slice(0, 5).map((log) => {
                    const l = log as Record<string, unknown>
                    const typeKey = l.type as string
                    const meta = activityMeta[typeKey] ?? {
                      label: typeKey.replace(/_/g, ' '),
                      icon: Clock,
                    }
                    const IconComponent = meta.icon
                    return (
                      <div key={l.id as string} className="flex items-center gap-3 px-4 py-2.5">
                        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                          <IconComponent size={13} />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-xs font-medium text-foreground truncate capitalize">
                            {meta.label}
                          </p>
                        </div>
                        <span className="text-[11px] text-muted-foreground shrink-0">
                          {formatDate(l.createdAt as string)}
                        </span>
                      </div>
                    )
                  })}
                </div>
              </div>
            )}
          </motion.div>
        </div>

        {/* Profile Readiness moved to bottom when > 90% and < 100% */}
        {showReadinessBottom && profileReadinessCard}
      </motion.div>
    </div>
  )
}
