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
  const { role, content } = await req.json()

  const { data: chat } = await supabaseAdmin
    .from('chats')
    .select('id, title')
    .eq('id', chatId)
    .eq('userId', session.user.id)
    .maybeSingle()

  if (!chat) return NextResponse.json({ error: 'Chat not found' }, { status: 404 })

  const { data: message, error } = await supabaseAdmin
    .from('messages')
    .insert({ id: crypto.randomUUID(), chatId, role, content })
    .select()
    .single()

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  // Update chat timestamp and set title from first user message if still default
  const now = new Date().toISOString()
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
