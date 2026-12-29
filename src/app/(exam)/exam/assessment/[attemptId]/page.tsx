import { AssessmentWindowClient } from './_components/assessment-window-client'

export const dynamic = 'force-dynamic'

export default async function ExamAssessmentPage({
  params,
}: {
  params: Promise<{ attemptId: string }>
}) {
  const { attemptId } = await params
  return <AssessmentWindowClient attemptId={attemptId} />
}
