export interface SarvamLanguage {
  code: string
  label: string
  nativeLabel: string
  supportsMayura: boolean
  supportsBulbul: boolean
}

export const SARVAM_LANGUAGES: SarvamLanguage[] = [
  { code: 'en-IN', label: 'English', nativeLabel: 'English', supportsMayura: true, supportsBulbul: true },
  { code: 'te-IN', label: 'Telugu', nativeLabel: 'తెలుగు', supportsMayura: true, supportsBulbul: true },
  { code: 'hi-IN', label: 'Hindi', nativeLabel: 'हिन्दी', supportsMayura: true, supportsBulbul: true },
  { code: 'ta-IN', label: 'Tamil', nativeLabel: 'தமிழ்', supportsMayura: true, supportsBulbul: true },
  { code: 'kn-IN', label: 'Kannada', nativeLabel: 'ಕನ್ನಡ', supportsMayura: true, supportsBulbul: true },
  { code: 'ml-IN', label: 'Malayalam', nativeLabel: 'മലയാളം', supportsMayura: true, supportsBulbul: true },
  { code: 'bn-IN', label: 'Bengali', nativeLabel: 'বাংলা', supportsMayura: true, supportsBulbul: true },
  { code: 'mr-IN', label: 'Marathi', nativeLabel: 'मराठी', supportsMayura: true, supportsBulbul: true },
  { code: 'gu-IN', label: 'Gujarati', nativeLabel: 'ગુજરાતી', supportsMayura: true, supportsBulbul: true },
  { code: 'pa-IN', label: 'Punjabi', nativeLabel: 'ਪੰਜਾਬੀ', supportsMayura: true, supportsBulbul: true },
  { code: 'od-IN', label: 'Odia', nativeLabel: 'ଓଡ଼ିଆ', supportsMayura: true, supportsBulbul: true },
]

export const SARVAM_SPEAKERS = [
  { id: 'shubh', label: 'Shubh (Neutral)' },
  { id: 'ritu', label: 'Ritu (Warm)' },
  { id: 'priya', label: 'Priya (Clear)' },
  { id: 'simran', label: 'Simran (Friendly)' },
  { id: 'aditya', label: 'Aditya (Formal)' },
] as const

export const SARVAM_BASE_URL = 'https://api.sarvam.ai'

export const SARVAM_MODELS = {
  CHAT_REASONING: 'sarvam-105b',
  CHAT_CONVERSATION: 'sarvam-105b-conversations',
  STT_PRIMARY: 'saaras:v4',
  STT_FALLBACK: 'saaras:v3',
  TTS_PRIMARY: 'bulbul:v3',
  TRANSLATE_MAYURA: 'mayura:v1',
  TRANSLATE_WIDE: 'sarvam-translate:v1',
  DECISION_PRISM: 'sarvam-prism',
} as const

export const COMPATIBILITY_WEIGHTS = {
  technicalSkills: 0.35,
  experience: 0.2,
  projectRelevance: 0.2,
  education: 0.1,
  keywordCoverage: 0.15,
} as const

export const MAX_AUDIO_BYTES = 10 * 1024 * 1024 // 10 MB
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024 // 10 MB
export const MAX_TTS_CHARS = 2400
export const MAX_TRANSLATE_CHARS = 900

export const ALLOWED_AUDIO_TYPES = new Set([
  'audio/webm',
  'audio/wav',
  'audio/x-wav',
  'audio/mpeg',
  'audio/mp3',
  'audio/mp4',
  'audio/m4a',
  'audio/ogg',
  'audio/opus',
  'audio/flac',
  'audio/aac',
  'video/webm',
])

export function getLanguageLabel(code?: string | null): string {
  return SARVAM_LANGUAGES.find((l) => l.code === code)?.label ?? 'English'
}

export function isValidLanguageCode(code?: string | null): boolean {
  if (!code) return false
  return SARVAM_LANGUAGES.some((l) => l.code === code)
}
