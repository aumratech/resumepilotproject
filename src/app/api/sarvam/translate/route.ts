import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { isValidLanguageCode } from '@/lib/sarvam/config'
import { SarvamError, sarvamTranslate } from '@/lib/sarvam/client'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

export const maxDuration = 60

const schema = z.object({
  input: z.string().min(1).max(10000),
  sourceLanguageCode: z.string().optional().default('auto'),
  targetLanguageCode: z.string(),
  mode: z
    .enum(['formal', 'modern-colloquial', 'classic-colloquial', 'code-mixed'])
    .optional()
    .default('formal'),
})

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = checkRateLimit(`translate:${session.user.id}`, 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many translation requests. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    )
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success || !isValidLanguageCode(parsed.data.targetLanguageCode)) {
    return NextResponse.json({ error: 'Invalid translation request.' }, { status: 400 })
  }

  const src =
    parsed.data.sourceLanguageCode !== 'auto' &&
    isValidLanguageCode(parsed.data.sourceLanguageCode)
      ? parsed.data.sourceLanguageCode
      : 'auto'

  try {
    const result = await sarvamTranslate({
      input: parsed.data.input,
      sourceLanguageCode: src,
      targetLanguageCode: parsed.data.targetLanguageCode,
      mode: parsed.data.mode,
      userId: session.user.id,
    })
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof SarvamError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status })
    }
    console.error('Sarvam Translate error:', err)
    return NextResponse.json({ error: 'Translation failed.' }, { status: 500 })
  }
}
