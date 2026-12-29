import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import {
  ALLOWED_AUDIO_TYPES,
  MAX_AUDIO_BYTES,
  isValidLanguageCode,
} from '@/lib/sarvam/config'
import { SarvamError, sarvamDictate, sarvamSpeechToText } from '@/lib/sarvam/client'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

export const maxDuration = 60

const VALID_MODES = new Set(['transcribe', 'translate', 'verbatim', 'translit', 'codemix'])

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = checkRateLimit(`stt:${session.user.id}`, 30, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many voice requests. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    )
  }

  try {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof Blob)) {
      return NextResponse.json({ error: 'Missing audio file.' }, { status: 400 })
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'Recorded audio is empty.' }, { status: 400 })
    }
    if (file.size > MAX_AUDIO_BYTES) {
      return NextResponse.json({ error: 'Audio file must be under 10 MB.' }, { status: 413 })
    }

    const baseMime = (file.type || 'audio/webm').split(';')[0].trim().toLowerCase()
    if (baseMime && !ALLOWED_AUDIO_TYPES.has(baseMime)) {
      return NextResponse.json(
        { error: `Unsupported audio format (${baseMime}). Use WAV, MP3, WebM, OGG, or M4A.` },
        { status: 400 }
      )
    }

    const rawLang = String(form.get('languageCode') ?? '').trim()
    const languageCode =
      rawLang && rawLang !== 'auto' && isValidLanguageCode(rawLang) ? rawLang : 'auto'
    const rawMode = String(form.get('mode') ?? 'transcribe').trim()
    const mode = VALID_MODES.has(rawMode)
      ? (rawMode as 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix')
      : 'transcribe'
    const useDictate = String(form.get('dictate') ?? '') === 'true'
    const fileName =
      file instanceof File && file.name ? file.name : 'recording.webm'

    const result = useDictate
      ? await sarvamDictate({ file, fileName, languageCode, userId: session.user.id })
      : await sarvamSpeechToText({
          file,
          fileName,
          languageCode,
          mode,
          userId: session.user.id,
        })

    return NextResponse.json(result)
  } catch (err) {
    if (err instanceof SarvamError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status })
    }
    console.error('Sarvam STT error:', err)
    return NextResponse.json({ error: 'Speech recognition failed.' }, { status: 500 })
  }
}
