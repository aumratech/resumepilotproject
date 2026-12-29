'use client'

import Link from 'next/link'
import {
  ResponsiveContainer,
  RadarChart,
  PolarGrid,
  PolarAngleAxis,
  Radar,
  LineChart,
  Line,
  BarChart,
  Bar,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from 'recharts'
import {
  Target,
  TrendingUp,
  CheckCircle2,
  BookOpen,
  Mic,
  Award,
  Flame,
  Clock,
  ArrowRight,
  GraduationCap,
  Sparkles,
} from 'lucide-react'
import { CopilotPageShell } from '@/components/copilot/copilot-page-shell'
import { cn } from '@/lib/utils'

interface DashboardData {
  metrics: {
    resumeMatchScore: number
    jobReadinessScore: number
    skillsMatched: number
    skillsToLearn: number
    learningProgress: number
    interviewsCompleted: number
    avgInterviewScore: number
    assessmentsCompleted: number
    learningStreak: number
    totalPracticeMinutes: number
  }
  charts: {
    radarData: Array<{ metric: string; score: number }>
    interviewTrend: Array<{ label: string; score: number }>
    roadmapDonut: Array<{ name: string; value: number }>
    heatmapDays: Array<{ date: string; count: number }>
    readinessBreakdown: Array<{ name: string; value: number }>
  }
  recommendations: Array<{ title: string; subtitle: string; href: string }>
  hasAnyData: boolean
}

const DONUT_COLORS = ['#10B981', '#52525B']

export function CareerDashboardClient({ data }: { data: DashboardData }) {
  const { metrics, charts, recommendations, hasAnyData } = data

  const statCards = [
    { label: 'Resume Match', value: `${metrics.resumeMatchScore}%`, icon: Target },
    { label: 'Job Readiness', value: `${metrics.jobReadinessScore}%`, icon: TrendingUp },
    { label: 'Skills Matched', value: String(metrics.skillsMatched), icon: CheckCircle2 },
    { label: 'Skills to Learn', value: String(metrics.skillsToLearn), icon: BookOpen },
    { label: 'Learning Progress', value: `${metrics.learningProgress}%`, icon: Sparkles },
    { label: 'Interviews Done', value: String(metrics.interviewsCompleted), icon: Mic },
    { label: 'Avg Interview', value: `${metrics.avgInterviewScore}/100`, icon: Award },
    { label: 'Assessments', value: String(metrics.assessmentsCompleted), icon: GraduationCap },
    { label: 'Learning Streak', value: `${metrics.learningStreak}d`, icon: Flame },
    { label: 'Practice Time', value: `${metrics.totalPracticeMinutes}m`, icon: Clock },
  ]

  const hasRoadmapData = charts.roadmapDonut.some((d) => d.value > 0)

  return (
    <CopilotPageShell
      title="Career Dashboard"
      description="Live readiness analytics calculated strictly from your PadiCV profile, skill gaps, roadmaps, assessments, and mock interviews."
      actions={
        <Link
          href="/copilot/mock-interview"
          className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-4 py-1.5 text-xs font-semibold text-primary-foreground"
        >
          <Mic size={13} />
          <span>Start Mock Interview</span>
        </Link>
      }
    >
      {/* 10 Real Metric Cards */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {statCards.map((c) => (
          <div key={c.label} className="premium-card p-4 space-y-2">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-muted-foreground">{c.label}</p>
              <c.icon size={14} className="text-muted-foreground" />
            </div>
            <p className="text-2xl font-bold text-foreground">{c.value}</p>
          </div>
        ))}
      </div>

      {/* Empty state guidance for brand-new users */}
      {!hasAnyData && (
        <div className="premium-card p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-foreground">
              Start building your real career metrics
            </h2>
            <p className="text-xs text-muted-foreground">
              All numbers above start at 0 until you analyze a JD, generate a learning roadmap, take
              an assessment, or complete a mock interview.
            </p>
          </div>
          <Link
            href="/copilot/jd-intelligence"
            className="shrink-0 inline-flex items-center gap-1.5 rounded-xl bg-primary px-5 py-2.5 text-xs font-semibold text-primary-foreground"
          >
            <span>Analyse a JD</span>
            <ArrowRight size={14} />
          </Link>
        </div>
      )}

      {/* Recommended for You Today */}
      {recommendations.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-sm font-bold text-foreground">Recommended for You Today</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {recommendations.map((rec) => (
              <Link
                key={rec.title}
                href={rec.href}
                className="premium-card p-4 flex items-center justify-between gap-3 hover:bg-accent transition-colors"
              >
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-foreground truncate">{rec.title}</p>
                  <p className="text-xs text-muted-foreground truncate mt-0.5">{rec.subtitle}</p>
                </div>
                <ArrowRight size={15} className="shrink-0 text-muted-foreground" />
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Charts Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Skill / Performance Radar */}
        <div className="premium-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Readiness Radar</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <RadarChart data={charts.radarData}>
                <PolarGrid stroke="hsl(var(--border))" />
                <PolarAngleAxis
                  dataKey="metric"
                  tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
                />
                <Radar
                  dataKey="score"
                  stroke="#EA580C"
                  fill="#EA580C"
                  fillOpacity={0.25}
                />
                <Tooltip />
              </RadarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Job Readiness Breakdown Bar */}
        <div className="premium-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Job Readiness Breakdown</h3>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={charts.readinessBreakdown}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="name" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <YAxis domain={[0, 100]} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                <Tooltip />
                <Bar dataKey="value" fill="#EA580C" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Interview Improvement Line */}
        <div className="premium-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Interview Score Trend</h3>
          {charts.interviewTrend.length === 0 ? (
            <div className="h-52 flex items-center justify-center text-xs text-muted-foreground">
              Complete mock interviews to plot your progress trend.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={charts.interviewTrend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="label" fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <YAxis domain={[0, 100]} fontSize={11} stroke="hsl(var(--muted-foreground))" />
                  <Tooltip />
                  <Line type="monotone" dataKey="score" stroke="#10B981" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>

        {/* Roadmap Completion Donut */}
        <div className="premium-card p-5 space-y-3">
          <h3 className="text-sm font-bold text-foreground">Roadmap Completion</h3>
          {!hasRoadmapData ? (
            <div className="h-52 flex items-center justify-center text-xs text-muted-foreground">
              Generate a learning roadmap to track task completion.
            </div>
          ) : (
            <div className="h-52 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={charts.roadmapDonut}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={55}
                    outerRadius={80}
                    paddingAngle={3}
                  >
                    {charts.roadmapDonut.map((_, idx) => (
                      <Cell key={idx} fill={DONUT_COLORS[idx % DONUT_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>

      {/* 28-Day Weekly Activity Heatmap */}
      <div className="premium-card p-5 space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">Activity Heatmap (Last 28 Days)</h3>
          <span className="text-[11px] text-muted-foreground">
            Streak: {metrics.learningStreak} day(s)
          </span>
        </div>
        <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5">
          {charts.heatmapDays.map((day) => (
            <div
              key={day.date}
              title={`${day.date}: ${day.count} activity point(s)`}
              className={cn(
                'h-6 rounded-md border border-border transition-colors',
                day.count === 0
                  ? 'bg-muted/50'
                  : day.count <= 2
                  ? 'bg-emerald-500/30 border-emerald-500/40'
                  : day.count <= 5
                  ? 'bg-emerald-500/60 border-emerald-500/70'
                  : 'bg-emerald-500 border-emerald-600'
              )}
            />
          ))}
        </div>
      </div>
    </CopilotPageShell>
  )
}
