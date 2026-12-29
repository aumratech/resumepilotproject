import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getCareerDashboardDataAction } from '@/server/actions/copilot-phase3.actions'
import { CareerDashboardClient } from './_components/career-dashboard-client'

export const dynamic = 'force-dynamic'

export default async function CareerDashboardPage() {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const data = await getCareerDashboardDataAction()
  return <CareerDashboardClient data={data} />
}
