import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { NextResponse } from 'next/server'

export async function GET(
  _req: Request,
  { params }: { params: Promise<{ chatId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { chatId } = await params

  const { data: chat } = await supabaseAdmin
    .from('chats')
    .select('id')
    .eq('id', chatId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 })

  const { data: messages } = await supabaseAdmin
    .from('messages')
    .select('*')
    .eq('chatId', chatId)
    .order('createdAt', { ascending: true })

  return NextResponse.json({ messages: messages ?? [] })
}

export async function POST(
  req: Request,
  { params }: { params: Promise<{ chatId: string }> }
) {
  const session = await auth()
  if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { chatId } = await params
  const body = await req.json().catch(() => null)
  const rawRole = typeof body?.role === 'string' ? body.role.toUpperCase() : 'USER'
  const role = rawRole === 'ASSISTANT' || rawRole === 'SYSTEM' ? rawRole : 'USER'
  const content = typeof body?.content === 'string' ? body.content.trim() : ''

  if (!content) {
    return NextResponse.json({ error: 'Message content is required' }, { status: 400 })
  }

  const { data: chat } = await supabaseAdmin
    .from('chats')
    .select('id, title')
    .eq('id', chatId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 })

  const now = new Date().toISOString()
  const { data: message, error } = await supabaseAdmin
    .from('messages')
    .insert({ id: crypto.randomUUID(), chatId, role, content, createdAt: now })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Update chat timestamp and set title from first user message if still default
  if (role === 'USER' && (!chat.title || chat.title === 'New Chat')) {
    await supabaseAdmin
      .from('chats')
      .update({
        title: content.slice(0, 60) + (content.length > 60 ? '...' : ''),
        updatedAt: now,
      })
      .eq('id', chatId)
      .eq('userId', session.user.id)
  } else {
    await supabaseAdmin
      .from('chats')
      .update({ updatedAt: now })
      .eq('id', chatId)
      .eq('userId', session.user.id)
  }

  return NextResponse.json(message)
}
