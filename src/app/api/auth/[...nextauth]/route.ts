import { NextRequest } from 'next/server'
import { handlers } from '@/lib/auth'

/**
 * When `next dev -H 0.0.0.0` runs, Next.js can populate `req.url` with `0.0.0.0`
 * even when the client connects via `localhost` or a LAN IP. Rewrite the request
 * origin from `x-forwarded-host` / `host` so NextAuth generates valid callbacks.
 */
function normalizeAuthRequest(req: NextRequest): NextRequest {
  const host = req.headers.get('x-forwarded-host') || req.headers.get('host')
  if (!host || host.startsWith('0.0.0.0')) return req

  const proto =
    req.headers.get('x-forwarded-proto')?.split(',')[0].trim() ||
    req.nextUrl.protocol.replace(':', '') ||
    'http'
  const targetOrigin = `${proto}://${host}`

  if (req.nextUrl.origin === targetOrigin) return req

  const url = new URL(req.nextUrl.pathname + req.nextUrl.search, targetOrigin)
  return new NextRequest(url, req)
}

export function GET(req: NextRequest) {
  return handlers.GET(normalizeAuthRequest(req))
}

export function POST(req: NextRequest) {
  return handlers.POST(normalizeAuthRequest(req))
}
