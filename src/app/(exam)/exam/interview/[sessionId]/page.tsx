import { InterviewWindowClient } from './_components/interview-window-client'

export const dynamic = 'force-dynamic'

export default async function ExamInterviewPage({
  params,
}: {
  params: Promise<{ sessionId: string }>
}) {
  const { sessionId } = await params
  return <InterviewWindowClient sessionId={sessionId} />
}
