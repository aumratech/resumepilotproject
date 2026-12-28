import { AnimatedLogoLoader } from '@/components/animated-logo-loader'

export default function AppLoading() {
  return (
    <div className="flex h-full w-full flex-col items-center justify-center min-h-[400px] bg-background/80 backdrop-blur-sm p-6 text-center space-y-4">
      <AnimatedLogoLoader size={68} />
      <div className="space-y-1">
        <h3 className="font-semibold text-foreground text-base">Loading PadiCV...</h3>
        <p className="text-xs text-muted-foreground">Preparing your dashboard and data...</p>
      </div>
    </div>
  )
}
