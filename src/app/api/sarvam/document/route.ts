import { NextResponse } from 'next/server'
import { auth } from '@/lib/auth'
import { MAX_DOCUMENT_BYTES, isValidLanguageCode } from '@/lib/sarvam/config'
import { sarvamParseDocument } from '@/lib/sarvam/client'
import { checkRateLimit } from '@/lib/sarvam/rate-limit'

export const maxDuration = 60

const ALLOWED_DOC_TYPES = new Set([
  'application/pdf',
  'text/plain',
  'text/markdown',
  'image/png',
  'image/jpeg',
  'image/jpg',
])

export async function POST(req: Request) {
  const session = await auth()
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  const rl = checkRateLimit(`doc:${session.user.id}`, 10, 60_000)
  if (!rl.allowed) {
    return NextResponse.json(
      { error: `Too many document uploads. Retry in ${rl.retryAfterSeconds}s.` },
      { status: 429 }
    )
  }

  try {
    const form = await req.formData()
    const file = form.get('file')
    if (!(file instanceof File)) {
      return NextResponse.json({ error: 'Please upload a valid document.' }, { status: 400 })
    }
    if (file.size === 0) {
      return NextResponse.json({ error: 'Uploaded file is empty.' }, { status: 400 })
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      return NextResponse.json({ error: 'Document must be under 10 MB.' }, { status: 413 })
    }

    const mime = (file.type || '').toLowerCase()
    const ext = file.name.toLowerCase().split('.').pop() ?? ''
    const isPlainText =
      mime === 'text/plain' || mime === 'text/markdown' || ext === 'txt' || ext === 'md'

    if (isPlainText) {
      const text = (await file.text()).slice(0, 20000).trim()
      if (!text) {
        return NextResponse.json({ error: 'No text found in document.' }, { status: 400 })
      }
      return NextResponse.json({ text, source: 'plain_text' })
    }

    if (!ALLOWED_DOC_TYPES.has(mime) && ext !== 'pdf' && ext !== 'png' && ext !== 'jpg' && ext !== 'jpeg') {
      return NextResponse.json(
        { error: 'Unsupported file format. Please upload PDF, PNG, JPG, TXT, or MD.' },
        { status: 400 }
      )
    }

    const rawLang = String(form.get('language') ?? 'en-IN')
    const language = isValidLanguageCode(rawLang) ? rawLang : 'en-IN'

    const parsed = await sarvamParseDocument({
      file,
      fileName: file.name,
      mimeType: mime || 'application/pdf',
      language,
      userId: session.user.id,
    })

    if (parsed && parsed.text.length > 0) {
      return NextResponse.json({
        text: parsed.text.slice(0, 20000),
        source: parsed.source,
      })
    }

    return NextResponse.json(
      {
        error:
          'Sarvam Document AI could not parse this file right now (it may require beta access on your API tier). Please paste the text or upload a .txt/.md file instead.',
        fallbackRequired: true,
      },
      { status: 422 }
    )
  } catch (err) {
    console.error('Document parse error:', err)
    return NextResponse.json({ error: 'Failed to process document.' }, { status: 500 })
  }
}
