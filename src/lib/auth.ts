import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { createClient } from '@supabase/supabase-js'
import { supabaseAdmin, syncUserToSupabaseAuth } from '@/lib/supabase'
import { sendWelcomeEmail } from '@/lib/email'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import { authConfig } from '@/auth.config'

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
})

export const { handlers, auth, signIn, signOut } = NextAuth({
  ...authConfig,
  providers: [
    ...authConfig.providers,
    Credentials({
      async authorize(credentials) {
        const parsed = credentialsSchema.safeParse(credentials)
        if (!parsed.success) return null

        const email = parsed.data.email.trim()
        const { data: user } = await supabaseAdmin
          .from('users')
          .select('id, email, name, image, password')
          .ilike('email', email)
          .maybeSingle()

        if (user?.password) {
          const passwordMatch = await bcrypt.compare(parsed.data.password, user.password)
          if (passwordMatch) {
            return { id: user.id, email: user.email, name: user.name, image: user.image }
          }
        }

        // Fallback: authenticate against Supabase Auth if account was created directly in Supabase
        const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
        const supabaseAnonKey =
          process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
        if (supabaseUrl && supabaseAnonKey) {
          const sb = createClient(supabaseUrl, supabaseAnonKey, {
            auth: { persistSession: false },
          })
          const { data: authData, error: authErr } = await sb.auth.signInWithPassword({
            email,
            password: parsed.data.password,
          })
          if (!authErr && authData.user) {
            const sbUser = authData.user
            const now = new Date().toISOString()
            const hashedPassword = await bcrypt.hash(parsed.data.password, 12)

            if (user) {
              // Sync password & verification into existing public.users row
              await supabaseAdmin
                .from('users')
                .update({
                  password: hashedPassword,
                  emailVerified: sbUser.email_confirmed_at ?? now,
                  updatedAt: now,
                })
                .eq('id', user.id)
              return { id: user.id, email: user.email, name: user.name, image: user.image }
            }

            // Create missing public.users + profile row for existing Supabase Auth user
            const newId = crypto.randomUUID()
            const displayName =
              (sbUser.user_metadata?.name as string | undefined) ?? email.split('@')[0]
            const { data: createdUser } = await supabaseAdmin
              .from('users')
              .insert({
                id: newId,
                email: sbUser.email ?? email.toLowerCase(),
                name: displayName,
                password: hashedPassword,
                emailVerified: sbUser.email_confirmed_at ?? null,
                updatedAt: now,
              })
              .select('id, email, name, image')
              .single()

            if (createdUser) {
              const profileId = crypto.randomUUID()
              const { data: profile } = await supabaseAdmin
                .from('profiles')
                .insert({ id: profileId, userId: createdUser.id, updatedAt: now })
                .select('id')
                .single()

              if (profile) {
                await supabaseAdmin.from('personal_info').insert({
                  id: crypto.randomUUID(),
                  profileId: profile.id,
                  fullName: displayName,
                  email: createdUser.email,
                  updatedAt: now,
                })
              }

              return {
                id: createdUser.id,
                email: createdUser.email,
                name: createdUser.name,
                image: createdUser.image,
              }
            }
          }
        }

        return null
      },
    }),
  ],
  callbacks: {
    async signIn({ user, account }) {
      if (account?.provider !== 'credentials') {
        // OAuth sign-in: ensure user exists in our database
        try {
          const email = user.email!

          const { data: existingUser } = await supabaseAdmin
            .from('users')
            .select('id, emailVerified')
            .ilike('email', email)
            .maybeSingle()

          if (!existingUser) {
            const now = new Date().toISOString()
            const newId = crypto.randomUUID()

            const { data: newUser, error } = await supabaseAdmin
              .from('users')
              .insert({
                id: newId,
                email,
                name: user.name ?? null,
                image: user.image ?? null,
                emailVerified: now,
                updatedAt: now,
              })
              .select('id')
              .single()

            if (!error && newUser) {
              user.id = newUser.id

              const profileId = crypto.randomUUID()
              const { data: profile } = await supabaseAdmin
                .from('profiles')
                .insert({ id: profileId, userId: newUser.id, updatedAt: now })
                .select('id')
                .single()

              if (profile) {
                await supabaseAdmin.from('personal_info').insert({
                  id: crypto.randomUUID(),
                  profileId: profile.id,
                  fullName: user.name ?? null,
                  email,
                  photoUrl: user.image ?? null,
                  updatedAt: now,
                })
              }

              try {
                await syncUserToSupabaseAuth({ email, name: user.name, userId: newUser.id })
                await sendWelcomeEmail({ email, name: user.name })
              } catch (emailErr) {
                console.warn('OAuth post-creation sync failed:', emailErr)
              }
            }
          } else {
            user.id = existingUser.id
            if (!existingUser.emailVerified) {
              const now = new Date().toISOString()
              await supabaseAdmin
                .from('users')
                .update({ emailVerified: now, updatedAt: now })
                .eq('id', existingUser.id)
            }
          }
        } catch (err) {
          console.warn('OAuth user creation error:', err)
        }
      }
      return true
    },
    async jwt({ token, user }) {
      if (user) token.id = user.id
      return token
    },
    async session({ session, token }) {
      if (token.id) session.user.id = token.id as string
      return session
    },
  },
})
