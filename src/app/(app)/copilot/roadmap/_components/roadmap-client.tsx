'use client'

import { useState } from 'react'
import {
  Calendar,
  CheckCircle2,
  Circle,
  Loader2,
  Sparkles,
  Trash2,
  List,
  Clock,
  ChevronDown,
  ChevronUp,
} from 'lucide-react'
import { toast } from 'sonner'
import { CopilotPageShell, type CopilotJdOption } from '@/components/copilot/copilot-page-shell'
import { AudioPlayerControls } from '@/components/copilot/audio-player-controls'
import {
  generateLearningRoadmapAction,
  toggleLearningTaskAction,
  deleteRoadmapAction,
} from '@/server/actions/copilot-phase1.actions'
import { cn } from '@/lib/utils'

interface QuizItem {
  question: string
  options: string[]
  answerIndex: number
  explanation?: string
}

interface RoadmapTask {
  id: string
  dayNumber: number
  title: string
  objectives: string[]
  topics: string[]
  explanation: string
  examples: string[]
  practiceQuestions: string[]
  codingExercises: string[]
  miniAssignment: string
  dailyQuiz: QuizItem[]
  estimatedMinutes: number
  isCompleted: boolean
  quizScore?: number | null
}

interface RoadmapRecord {
  id: string
  title: string
  targetRole: string | null
  durationDays: number
  dailyMinutes: number
  language: string
  focusSkills: string[]
  summary: string | null
  completionPct: number
  tasks: RoadmapTask[]
}

const DURATION_PRESETS = [
  { days: 3, label: '3-day Sprint' },
  { days: 7, label: '7-day Intensive' },
  { days: 15, label: '15-day Plan' },
  { days: 30, label: '30-day Plan' },
  { days: 60, label: '60-day Mastery' },
]

export function RoadmapClient({
  jds,
  initialJdId,
  initialSkill,
  defaultLanguage,
  initialRoadmaps,
}: {
  jds: CopilotJdOption[]
  initialJdId: string
  initialSkill: string
  defaultLanguage: string
  initialRoadmaps: RoadmapRecord[]
}) {
  const [roadmaps, setRoadmaps] = useState<RoadmapRecord[]>(initialRoadmaps)
  const [activeId, setActiveId] = useState<string>(initialRoadmaps[0]?.id ?? '')
  const [selectedJdId, setSelectedJdId] = useState(initialJdId)
  const [language, setLanguage] = useState(defaultLanguage)
  const [skillsInput, setSkillsInput] = useState(initialSkill)
  const [durationDays, setDurationDays] = useState(7)
  const [dailyMinutes, setDailyMinutes] = useState(60)
  const [viewMode, setViewMode] = useState<'timeline' | 'calendar'>('timeline')
  const [expandedTaskId, setExpandedTaskId] = useState<string | null>(
    initialRoadmaps[0]?.tasks?.[0]?.id ?? null
  )
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({})
  const [generating, setGenerating] = useState(false)

  const activeRoadmap = roadmaps.find((r) => r.id === activeId) ?? null

  const handleGenerate = async () => {
    setGenerating(true)
    try {
      const focusSkills = skillsInput
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
      const created = (await generateLearningRoadmapAction({
        jdId: selectedJdId || null,
        focusSkills,
        durationDays,
        dailyMinutes,
        language,
      })) as RoadmapRecord | null

      if (created) {
        setRoadmaps((prev) => [created, ...prev])
        setActiveId(created.id)
        setExpandedTaskId(created.tasks[0]?.id ?? null)
        toast.success('Personalised learning roadmap generated!')
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Roadmap generation failed.')
    } finally {
      setGenerating(false)
    }
  }

  const handleToggleTask = async (task: RoadmapTask) => {
    const next = !task.isCompleted
    setRoadmaps((prev) =>
      prev.map((rm) => {
        if (rm.id !== activeId) return rm
        const nextTasks = rm.tasks.map((t) =>
          t.id === task.id ? { ...t, isCompleted: next } : t
        )
        const done = nextTasks.filter((t) => t.isCompleted).length
        return {
          ...rm,
          tasks: nextTasks,
          completionPct: Math.round((done / Math.max(1, nextTasks.length)) * 100),
        }
      })
    )
    try {
      await toggleLearningTaskAction({ taskId: task.id, isCompleted: next })
      toast.success(next ? `Completed Day ${task.dayNumber}!` : 'Marked task pending.')
    } catch {
      toast.error('Could not update task.')
    }
  }

  const handleDelete = async (id: string) => {
    try {
      await deleteRoadmapAction(id)
      const remaining = roadmaps.filter((r) => r.id !== id)
      setRoadmaps(remaining)
      setActiveId(remaining[0]?.id ?? '')
      toast.success('Roadmap deleted.')
    } catch {
      toast.error('Failed to delete roadmap.')
    }
  }

  return (
    <CopilotPageShell
      title="AI Learning Roadmap"
      description="Generate a structured, multilingual study plan tailored to your skill gaps and daily schedule. No fabricated course links."
      language={language}
      onLanguageChange={setLanguage}
      jds={jds}
      selectedJdId={selectedJdId}
      onSelectJd={setSelectedJdId}
    >
      {/* Generator Card */}
      <div className="premium-card p-5 space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="md:col-span-2 space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Focus Skills (comma-separated)
            </label>
            <input
              type="text"
              value={skillsInput}
              onChange={(e) => setSkillsInput(e.target.value)}
              placeholder="e.g. SQL Joins, Power BI DAX, System Design, FastAPI"
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-foreground">
              Daily Learning Time (mins)
            </label>
            <input
              type="number"
              min={20}
              max={360}
              value={dailyMinutes}
              onChange={(e) => setDailyMinutes(Number(e.target.value) || 60)}
              className="w-full rounded-xl border border-border bg-background px-3.5 py-2 text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-ring"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            {DURATION_PRESETS.map((p) => (
              <button
                key={p.days}
                type="button"
                onClick={() => setDurationDays(p.days)}
                className={cn(
                  'rounded-full border px-3 py-1 text-xs font-medium cursor-pointer transition-colors',
                  durationDays === p.days
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground hover:bg-accent'
                )}
              >
                {p.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={handleGenerate}
            disabled={generating}
            className="inline-flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-primary-foreground hover:opacity-90 cursor-pointer disabled:opacity-50"
          >
            {generating ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
            <span>{generating ? 'Building Plan...' : 'Generate Roadmap'}</span>
          </button>
        </div>
      </div>

      {/* Saved Roadmaps Switcher */}
      {roadmaps.length > 0 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {roadmaps.map((rm) => (
            <button
              key={rm.id}
              type="button"
              onClick={() => {
                setActiveId(rm.id)
                setExpandedTaskId(rm.tasks[0]?.id ?? null)
              }}
              className={cn(
                'shrink-0 rounded-xl border px-3.5 py-2 text-left text-xs transition-colors cursor-pointer',
                activeId === rm.id
                  ? 'border-primary bg-primary text-primary-foreground'
                  : 'border-border bg-card text-foreground hover:bg-accent'
              )}
            >
              <p className="font-semibold max-w-[200px] truncate">{rm.title}</p>
              <p className={cn('text-[10px]', activeId === rm.id ? 'opacity-80' : 'text-muted-foreground')}>
                {rm.durationDays}d · {rm.completionPct}% done
              </p>
            </button>
          ))}
        </div>
      )}

      {/* Active Roadmap */}
      {!activeRoadmap ? (
        <div className="premium-card p-10 text-center space-y-2">
          <p className="text-sm font-semibold text-foreground">No learning roadmaps yet</p>
          <p className="text-xs text-muted-foreground">
            Enter your target skills or select a Saved JD above to generate your personalised study
            plan.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="premium-card p-5 space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="space-y-1">
                <h2 className="text-lg font-bold text-foreground">{activeRoadmap.title}</h2>
                <p className="text-xs text-muted-foreground">
                  {activeRoadmap.summary}
                </p>
              </div>
              <div className="flex items-center gap-2">
                <div className="inline-flex rounded-lg border border-border bg-muted/50 p-0.5">
                  <button
                    type="button"
                    onClick={() => setViewMode('timeline')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer',
                      viewMode === 'timeline' ? 'bg-card text-foreground font-semibold' : 'text-muted-foreground'
                    )}
                  >
                    <List size={12} />
                    <span>Timeline</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('calendar')}
                    className={cn(
                      'inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs cursor-pointer',
                      viewMode === 'calendar' ? 'bg-card text-foreground font-semibold' : 'text-muted-foreground'
                    )}
                  >
                    <Calendar size={12} />
                    <span>Calendar</span>
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => handleDelete(activeRoadmap.id)}
                  className="rounded-lg border border-border p-1.5 text-muted-foreground hover:text-destructive hover:bg-destructive/10 cursor-pointer"
                  title="Delete roadmap"
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-muted-foreground">
                  {activeRoadmap.tasks.filter((t) => t.isCompleted).length} of{' '}
                  {activeRoadmap.tasks.length} modules completed
                </span>
                <span className="font-semibold text-foreground">{activeRoadmap.completionPct}%</span>
              </div>
              <div className="h-2 rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full rounded-full bg-emerald-500 transition-all duration-300"
                  style={{ width: `${activeRoadmap.completionPct}%` }}
                />
              </div>
            </div>
          </div>

          {viewMode === 'calendar' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-7 gap-3">
              {activeRoadmap.tasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    setViewMode('timeline')
                    setExpandedTaskId(task.id)
                  }}
                  className={cn(
                    'premium-card p-3 text-left space-y-2 hover:bg-accent cursor-pointer',
                    task.isCompleted && 'border-emerald-500/40'
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-bold uppercase text-muted-foreground">
                      Day {task.dayNumber}
                    </span>
                    {task.isCompleted ? (
                      <CheckCircle2 size={14} className="text-emerald-500" />
                    ) : (
                      <Circle size={14} className="text-muted-foreground" />
                    )}
                  </div>
                  <p className="text-xs font-semibold text-foreground line-clamp-2">{task.title}</p>
                  <p className="text-[10px] text-muted-foreground flex items-center gap-1">
                    <Clock size={10} />
                    {task.estimatedMinutes}m
                  </p>
                </button>
              ))}
            </div>
          ) : (
            <div className="space-y-3">
              {activeRoadmap.tasks.map((task) => {
                const isOpen = expandedTaskId === task.id
                return (
                  <div key={task.id} className="premium-card overflow-hidden">
                    <div className="flex items-center justify-between gap-3 p-4">
                      <button
                        type="button"
                        onClick={() => handleToggleTask(task)}
                        className="shrink-0 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label={task.isCompleted ? 'Mark incomplete' : 'Mark complete'}
                      >
                        {task.isCompleted ? (
                          <CheckCircle2 size={20} className="text-emerald-500" />
                        ) : (
                          <Circle size={20} />
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedTaskId(isOpen ? null : task.id)}
                        className="flex-1 text-left min-w-0 cursor-pointer"
                      >
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="rounded bg-muted px-2 py-0.5 text-[10px] font-bold text-muted-foreground">
                            Day {task.dayNumber}
                          </span>
                          <span
                            className={cn(
                              'text-sm font-bold',
                              task.isCompleted ? 'line-through text-muted-foreground' : 'text-foreground'
                            )}
                          >
                            {task.title}
                          </span>
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5">
                          Est. {task.estimatedMinutes} min · {task.topics.slice(0, 3).join(', ')}
                        </p>
                      </button>

                      <button
                        type="button"
                        onClick={() => setExpandedTaskId(isOpen ? null : task.id)}
                        className="p-1.5 text-muted-foreground hover:text-foreground cursor-pointer"
                        aria-label="Toggle day details"
                      >
                        {isOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                      </button>
                    </div>

                    {isOpen && (
                      <div className="border-t border-border p-4 space-y-4 bg-muted/20">
                        {task.explanation && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                                Concept Guide
                              </p>
                              <AudioPlayerControls
                                text={task.explanation}
                                languageCode={activeRoadmap.language || language}
                                compact
                              />
                            </div>
                            <p className="text-sm text-foreground leading-relaxed">
                              {task.explanation}
                            </p>
                          </div>
                        )}

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          {task.objectives.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-semibold text-foreground">Learning Objectives</p>
                              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                                {task.objectives.map((o, i) => (
                                  <li key={i}>{o}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {task.examples.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-semibold text-foreground">Practical Examples</p>
                              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                                {task.examples.map((ex, i) => (
                                  <li key={i}>{ex}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {task.practiceQuestions.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-semibold text-foreground">Practice Questions</p>
                              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                                {task.practiceQuestions.map((q, i) => (
                                  <li key={i}>{q}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                          {task.codingExercises.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-semibold text-foreground">Coding / Hands-on Exercises</p>
                              <ul className="list-disc pl-4 space-y-0.5 text-muted-foreground">
                                {task.codingExercises.map((ex, i) => (
                                  <li key={i}>{ex}</li>
                                ))}
                              </ul>
                            </div>
                          )}
                        </div>

                        {task.miniAssignment && (
                          <div className="rounded-xl border border-border bg-card p-3 text-xs">
                            <span className="font-semibold text-foreground">Mini Assignment: </span>
                            <span className="text-muted-foreground">{task.miniAssignment}</span>
                          </div>
                        )}

                        {task.dailyQuiz && task.dailyQuiz.length > 0 && (
                          <div className="space-y-3 border-t border-border pt-3">
                            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                              Quick Daily Quiz
                            </p>
                            {task.dailyQuiz.map((q, qi) => {
                              const key = `${task.id}-${qi}`
                              const picked = quizAnswers[key]
                              return (
                                <div key={qi} className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                                  <p className="text-xs font-semibold text-foreground">{q.question}</p>
                                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                                    {q.options.map((opt, oi) => {
                                      const isSelected = picked === oi
                                      const isRight = oi === q.answerIndex
                                      return (
                                        <button
                                          key={oi}
                                          type="button"
                                          onClick={() =>
                                            setQuizAnswers((prev) => ({ ...prev, [key]: oi }))
                                          }
                                          className={cn(
                                            'rounded-lg border px-3 py-1.5 text-left text-xs transition-colors cursor-pointer',
                                            picked === undefined
                                              ? 'border-border bg-background hover:bg-accent text-foreground'
                                              : isRight
                                              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300 font-semibold'
                                              : isSelected
                                              ? 'border-red-500/40 bg-red-500/10 text-red-700 dark:text-red-300'
                                              : 'border-border bg-background text-muted-foreground'
                                          )}
                                        >
                                          {opt}
                                        </button>
                                      )
                                    })}
                                  </div>
                                  {picked !== undefined && q.explanation && (
                                    <p className="text-[11px] text-muted-foreground">{q.explanation}</p>
                                  )}
                                </div>
                              )
                            })}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}
    </CopilotPageShell>
  )
}
