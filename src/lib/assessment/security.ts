import crypto from 'crypto'
import type { SafeQuestion } from './types'

function getSecret(): string {
  return process.env.AUTH_SECRET || process.env.NEXTAUTH_SECRET || 'padicv-dev-session-secret'
}

export function createSessionToken(attemptId: string, userId: string): string {
  const issuedAt = Date.now().toString(36)
  const nonce = crypto.randomBytes(12).toString('hex')
  const payload = `${attemptId}.${userId}.${issuedAt}.${nonce}`
  const sig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url')
  return `${payload}.${sig}`
}

export function verifySessionToken(
  token: string | null | undefined,
  expectedAttemptId: string,
  expectedUserId: string
): boolean {
  if (!token) return false
  const parts = token.split('.')
  if (parts.length !== 5) return false
  const [attemptId, userId, issuedAt, nonce, sig] = parts
  if (attemptId !== expectedAttemptId || userId !== expectedUserId) return false
  const payload = `${attemptId}.${userId}.${issuedAt}.${nonce}`
  const expectedSig = crypto
    .createHmac('sha256', getSecret())
    .update(payload)
    .digest('base64url')
  if (sig.length !== expectedSig.length) return false
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expectedSig))
}

/**
 * Strips ALL server-only grading fields (`correctAnswer`, `hiddenTestCases`,
 * `rubricPoints`, `explanation`) before sending questions to the browser.
 */
export function sanitizeQuestionForClient(
  q: Record<string, unknown>,
  sectionTitleMap: Map<string, string>
): SafeQuestion {
  const sectionId = typeof q.sectionId === 'string' ? q.sectionId : null
  return {
    id: String(q.id),
    sectionId,
    sectionTitle: sectionId ? sectionTitleMap.get(sectionId) ?? 'General' : 'General',
    orderIndex: Number(q.orderIndex ?? 1),
    format: String(q.format ?? 'single_choice') as SafeQuestion['format'],
    prompt: String(q.prompt ?? ''),
    difficulty: String(q.difficulty ?? 'Intermediate'),
    marks: Number(q.marks ?? 1),
    options: Array.isArray(q.options) ? q.options.map(String) : [],
    starterCode:
      q.starterCode && typeof q.starterCode === 'object'
        ? (q.starterCode as Record<string, string>)
        : null,
    sampleTestCases: Array.isArray(q.sampleTestCases)
      ? (q.sampleTestCases as SafeQuestion['sampleTestCases'])
      : [],
    topic: String(q.topic ?? 'General'),
  }
}

/**
 * Events that count toward the configurable violation policy.
 * Network offline / page refresh / permission hiccups are logged as info/warning only.
 */
export const VIOLATION_EVENTS = new Set([
  'fullscreen_exit',
  'tab_switch',
  'visibility_hidden',
  'focus_loss',
  'screen_share_end',
  'duplicate_session',
])

export function getViolationAction(
  count: number,
  maxViolations: number
): 'none' | 'warning' | 'final_lock' | 'auto_submit' {
  if (count <= 0) return 'none'
  if (count >= maxViolations) return 'auto_submit'
  if (count === maxViolations - 1) return 'final_lock'
  return 'warning'
}
