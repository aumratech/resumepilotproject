import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'
import { getUnifiedReportsDataAction } from '@/server/actions/proctored.actions'
import { UnifiedReportsClient } from './_components/unified-reports-client'

export const dynamic = 'force-dynamic'

export default async function InterviewReportsPage({
  searchParams,
}: {
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  const params = await searchParams
  const data = await getUnifiedReportsDataAction()

  return <UnifiedReportsClient data={data} initialTab={params.tab ?? 'overview'} />
}
