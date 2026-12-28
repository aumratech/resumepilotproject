import { AnimatedLogoLoader } from '@/components/animated-logo-loader'

export default function RootLoading() {
  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-background p-6 text-center space-y-4">
      <AnimatedLogoLoader size={72} />
      <p className="text-sm font-medium text-muted-foreground">Loading PadiCV...</p>
    </div>
  )
}
