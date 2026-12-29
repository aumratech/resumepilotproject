import { supabaseAdmin } from '@/lib/supabase'

export async function recordDailyProgress(
  userId: string,
  delta: {
    tasksCompleted?: number
    interviewsCount?: number
    assessmentsCount?: number
    coachSessionsCount?: number
    practiceMinutes?: number
  }
) {
  try {
    const today = new Date().toISOString().slice(0, 10)
    const { data: existing } = await supabaseAdmin
      .from('learning_progress')
      .select('*')
      .eq('userId', userId)
      .eq('activityDate', today)
      .maybeSingle()

    const now = new Date().toISOString()

    if (existing) {
      await supabaseAdmin
        .from('learning_progress')
        .update({
          tasksCompleted: Math.max(0, (existing.tasksCompleted ?? 0) + (delta.tasksCompleted ?? 0)),
          interviewsCount: Math.max(0, (existing.interviewsCount ?? 0) + (delta.interviewsCount ?? 0)),
          assessmentsCount: Math.max(0, (existing.assessmentsCount ?? 0) + (delta.assessmentsCount ?? 0)),
          coachSessionsCount: Math.max(
            0,
            (existing.coachSessionsCount ?? 0) + (delta.coachSessionsCount ?? 0)
          ),
          practiceMinutes: Math.max(0, (existing.practiceMinutes ?? 0) + (delta.practiceMinutes ?? 0)),
          updatedAt: now,
        })
        .eq('id', existing.id)
    } else {
      await supabaseAdmin.from('learning_progress').insert({
        id: crypto.randomUUID(),
        userId,
        activityDate: today,
        tasksCompleted: Math.max(0, delta.tasksCompleted ?? 0),
        interviewsCount: Math.max(0, delta.interviewsCount ?? 0),
        assessmentsCount: Math.max(0, delta.assessmentsCount ?? 0),
        coachSessionsCount: Math.max(0, delta.coachSessionsCount ?? 0),
        practiceMinutes: Math.max(0, delta.practiceMinutes ?? 0),
        createdAt: now,
        updatedAt: now,
      })
    }
  } catch {
    // Non-blocking: progress logging never breaks core action
  }
}

export function computeStreak(activityDates: string[]): number {
  if (activityDates.length === 0) return 0
  const dateSet = new Set(activityDates.map((d) => d.slice(0, 10)))
  const cursor = new Date()
  let streak = 0

  // Allow today or yesterday as start of active streak
  const todayStr = cursor.toISOString().slice(0, 10)
  if (!dateSet.has(todayStr)) {
    cursor.setDate(cursor.getDate() - 1)
    if (!dateSet.has(cursor.toISOString().slice(0, 10))) {
      return 0
    }
  }

  while (dateSet.has(cursor.toISOString().slice(0, 10))) {
    streak += 1
    cursor.setDate(cursor.getDate() - 1)
  }

  return streak
}
