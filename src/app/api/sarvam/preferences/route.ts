import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { SARVAM_SPEAKERS, isValidLanguageCode } from '@/lib/sarvam/config'

const putSchema = z.object({
  preferredLanguage: z.string().optional(),
  nativeLanguage: z.string().optional(),
  speaker: z.string().optional(),
  speechPace: z.number().min(0.5).max(2.0).optional(),
  autoPlayAudio: z.boolean().optional(),
})

const VALID_SPEAKERS = new Set<string>(SARVAM_SPEAKERS.map((s) => s.id))

export async function GET() {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const { data } = await supabaseAdmin
    .from('language_preferences')
    .select('preferredLanguage, nativeLanguage, speaker, speechPace, autoPlayAudio')
    .eq('userId', session.user.id)
    .maybeSingle()

  return NextResponse.json({
    preferredLanguage: data?.preferredLanguage ?? 'en-IN',
    nativeLanguage: data?.nativeLanguage ?? 'te-IN',
    speaker: data?.speaker ?? 'shubh',
    speechPace: data?.speechPace ?? 1.0,
    autoPlayAudio: Boolean(data?.autoPlayAudio),
  })
}

export async function PUT(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const parsed = putSchema.safeParse(await req.json().catch(() => null))
  if (!parsed.success) {
    return NextResponse.json({ error: 'Invalid preferences payload.' }, { status: 400 })
  }

  const now = new Date().toISOString()
  const payload = {
    userId: session.user.id,
    preferredLanguage: isValidLanguageCode(parsed.data.preferredLanguage)
      ? parsed.data.preferredLanguage!
      : 'en-IN',
    nativeLanguage: isValidLanguageCode(parsed.data.nativeLanguage)
      ? parsed.data.nativeLanguage!
      : 'te-IN',
    speaker:
      parsed.data.speaker && VALID_SPEAKERS.has(parsed.data.speaker)
        ? parsed.data.speaker
        : 'shubh',
    speechPace: parsed.data.speechPace ?? 1.0,
    autoPlayAudio: parsed.data.autoPlayAudio ?? false,
    updatedAt: now,
  }

  const { data: existing } = await supabaseAdmin
    .from('language_preferences')
    .select('id')
    .eq('userId', session.user.id)
    .maybeSingle()

  if (existing) {
    await supabaseAdmin
      .from('language_preferences')
      .update(payload)
      .eq('userId', session.user.id)
  } else {
    await supabaseAdmin.from('language_preferences').insert({
      id: crypto.randomUUID(),
      ...payload,
      createdAt: now,
    })
  }

  return NextResponse.json(payload)
}
