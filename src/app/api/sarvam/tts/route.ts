import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import {
  MAX_TTS_CHARS,
  SARVAM_SPEAKERS,
  isValidLanguageCode,
} from '@/lib/sarvam/config'
import { SarvamError, sarvamTextToSpeech } from '@/lib/sarvam/client'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

export const maxDuration = 60

const schema = z.object({
  text: z.string().min(1).max(MAX_TTS_CHARS + 600),
  targetLanguageCode: z.string().optional().default('en-IN'),
  speaker: z.string().optional().default('shubh'),
  pace: z.number().min(0.5).max(2.0).optional().default(1.0),
})

const VALID_SPEAKERS = new Set<string>(SARVAM_SPEAKERS.map((s) => s.id))

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = checkRateLimit(`tts:${session.user.id}`, 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many audio requests. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    )
  }

  const parsed = schema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid TTS request payload.' }, { status: 400 })
  }

  const targetLanguageCode = isValidLanguageCode(parsed.data.targetLanguageCode)
    ? parsed.data.targetLanguageCode
    : 'en-IN'
  const speaker = VALID_SPEAKERS.has(parsed.data.speaker) ? parsed.data.speaker : 'shubh'

  try {
    const result = await sarvamTextToSpeech({
      text: parsed.data.text,
      targetLanguageCode,
      speaker,
      pace: parsed.data.pace,
      userId: session.user.id,
    })
    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof SarvamError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status })
    }
    console.error('Sarvam TTS error:', err)
    return NextResponse.json({ error: 'Text-to-speech failed.' }, { status: 500 })
  }
}
