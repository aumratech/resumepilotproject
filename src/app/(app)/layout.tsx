import { AppSidebar } from '@/components/layout/app-sidebar'
import { MobileBottomNav } from '@/components/layout/mobile-bottom-nav'
import { MobileDrawer } from '@/components/layout/mobile-drawer'
import { MoreMenuSheet } from '@/components/layout/more-menu-sheet'
import { AppHeader } from '@/components/layout/app-header'
import { NavigationProvider } from '@/components/layout/navigation-provider'
import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { redirect } from 'next/navigation'
import { UnverifiedAccountView } from '@/components/auth/unverified-account-view'
import { getUserPlanAction } from '@/server/actions/subscription.actions'
import { PlanProvider } from '@/components/providers/plan-provider'

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const [userRes, planRes] = await Promise.all([
    supabaseAdmin
      .from('users')
      .select('email, emailVerified')
      .eq('id', session.user.id)
      .maybeSingle(),
    getUserPlanAction(),
  ])

  let dbUser = userRes.data
  if (!dbUser && session.user.email) {
    const { data: userByEmail } = await supabaseAdmin
      .from('users')
      .select('email, emailVerified')
      .ilike('email', session.user.email)
      .maybeSingle()
    dbUser = userByEmail
  }

  if (!dbUser?.emailVerified) {
    return <UnverifiedAccountView email={dbUser?.email || session.user.email || ''} />
  }

  const userPlan = planRes.success ? planRes.data || null : null

  return (
    <PlanProvider initialPlan={userPlan}>
      <NavigationProvider>
        <div className="flex h-dvh w-full bg-background overflow-hidden">
          {/* Desktop Sidebar (1024px and above) */}
          <div className="hidden lg:flex h-full shrink-0">
            <AppSidebar />
          </div>

          {/* Main content */}
          <div className="flex flex-col flex-1 min-w-0 h-full overflow-hidden">
            <AppHeader user={session.user!} />
            <main className="flex-1 min-h-0 min-w-0 overflow-hidden flex flex-col">
              {children}
            </main>
          </div>

          {/* Mobile & Tablet Drawers / Sheets / Bottom Nav */}
          <MobileDrawer user={session.user!} />
          <MoreMenuSheet />
          <MobileBottomNav />
        </div>
      </NavigationProvider>
    </PlanProvider>
  )
}
