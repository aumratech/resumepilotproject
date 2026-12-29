'use client'

/**
 * Client-side helpers that call PadiCV server routes (never holding API keys).
 */

export async function transcribeAudioBlob(params: {
  blob: Blob
  fileName?: string
  languageCode?: string
  mode?: 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix'
  dictate?: boolean
}): Promise<{ transcript: string; languageCode: string; model: string }> {
  const form = new FormData()
  form.append('file', params.blob, params.fileName ?? 'recording.webm')
  if (params.languageCode) form.append('languageCode', params.languageCode)
  if (params.mode) form.append('mode', params.mode)
  if (params.dictate) form.append('dictate', 'true')

  const res = await fetch('/api/sarvam/stt', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Voice transcription failed. Please try again.')
  }
  return data
}

export async function synthesizeSpeechAudio(params: {
  text: string
  targetLanguageCode?: string
  speaker?: string
  pace?: number
}): Promise<{ audioUrl: string; cleanup: () => void }> {
  const res = await fetch('/api/sarvam/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Text-to-speech failed. Please try again.')
  }

  const binary = atob(data.audioBase64)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  const blob = new Blob([bytes], { type: data.mimeType || 'audio/mpeg' })
  const audioUrl = URL.createObjectURL(blob)
  return {
    audioUrl,
    cleanup: () => URL.revokeObjectURL(audioUrl),
  }
}

export async function translateTextClient(params: {
  input: string
  sourceLanguageCode?: string
  targetLanguageCode: string
  mode?: 'formal' | 'modern-colloquial' | 'classic-colloquial' | 'code-mixed'
}): Promise<string> {
  const res = await fetch('/api/sarvam/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params),
  })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Translation failed. Please try again.')
  }
  return data.translatedText
}

export async function extractDocumentText(
  file: File,
  language = 'en-IN'
): Promise<{ text: string; source: string }> {
  const form = new FormData()
  form.append('file', file)
  form.append('language', language)

  const res = await fetch('/api/sarvam/document', { method: 'POST', body: form })
  const data = await res.json().catch(() => ({}))
  if (!res.ok) {
    throw new Error(data.error || 'Document extraction failed.')
  }
  return data
}
