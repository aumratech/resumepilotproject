import { redirect } from 'next/navigation'
import { auth } from '@/lib/auth'

export default async function ExamLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth()
  if (!session?.user?.id) redirect('/login')

  // Dedicated distraction-free layout: NO sidebar, NO header nav, NO footer
  return (
    <div className="min-h-screen w-full bg-background text-foreground antialiased select-none">
      {children}
    </div>
  )
}
