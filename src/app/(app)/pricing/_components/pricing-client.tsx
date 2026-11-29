'use client'

import React, { useState, useTransition } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Check,
  X,
  Crown,
  ShieldCheck,
  Zap,
  ArrowRight,
  CreditCard,
  Lock,
  Loader2,
  Star,
  CheckCircle2,
  Calendar,
  RefreshCw,
  Sparkles,
  Receipt,
  RotateCcw,
} from 'lucide-react'
import { toast } from 'sonner'
import { useRouter } from 'next/navigation'
import {
  purchasePlanAction,
  toggleAutoRenewAction,
  cancelPurchaseWithin48HoursAction,
  getUserTransactionsAction,
  UserPlanData,
  UserTransaction,
} from '@/server/actions/subscription.actions'
import { usePlan } from '@/components/providers/plan-provider'
import { cn, formatDate } from '@/lib/utils'

interface PlanFeatureItem {
  key: string
  label: string
  included: boolean
}

interface PlanPackage {
  id: string
  name: string
  slug: string
  description?: string | null
  priceMonthly: number
  priceYearly: number
  currency: string
  badge?: string | null
  isPopular: boolean
  isActive: boolean
  isDefault: boolean
  maxResumes: number
  maxAiGenerations: number
  maxPdfDownloads: number
  customFeatures: PlanFeatureItem[] | unknown
  sortOrder: number
}

function getDaysRemaining(dateStr?: string | null): number | null {
  if (!dateStr) return null
  const diff = new Date(dateStr).getTime() - Date.now()
  return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)))
}

function QuotaRow({ label, used, limit }: { label: string; used: number; limit: number }) {
  const unlimited = limit === -1
  const pct = unlimited ? 100 : limit > 0 ? Math.min(100, Math.round((used / limit) * 100)) : 0

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-medium">{label}</span>
        <span className="font-semibold text-foreground">
          {used} {unlimited ? '/ Unlimited' : `/ ${limit}`}
        </span>
      </div>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className={cn(
            'h-full rounded-full transition-all duration-300',
            unlimited ? 'bg-emerald-500' : pct >= 90 ? 'bg-amber-500' : 'bg-primary'
          )}
          style={{ width: `${unlimited ? 100 : pct}%` }}
        />
      </div>
    </div>
  )
}

export function PricingClient({
  initialPlans,
  initialUserPlan,
  initialTransactions,
}: {
  initialPlans: PlanPackage[]
  initialUserPlan: UserPlanData | null
  initialTransactions: UserTransaction[]
}) {
  const router = useRouter()
  const { plan: userPlan, refreshPlan } = usePlan()
  const activePlan = userPlan || initialUserPlan

  const [transactions, setTransactions] = useState<UserTransaction[]>(initialTransactions)
  const [prevTxProp, setPrevTxProp] = useState<UserTransaction[]>(initialTransactions)
  if (initialTransactions !== prevTxProp) {
    setPrevTxProp(initialTransactions)
    setTransactions(initialTransactions)
  }
  const [cancellingTxId, setCancellingTxId] = useState<string | null>(null)
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>('monthly')
  const [showAllPlans, setShowAllPlans] = useState(!initialUserPlan?.isPremium)
  const [selectedPlanForCheckout, setSelectedPlanForCheckout] = useState<PlanPackage | null>(null)
  const [paymentMethod, setPaymentMethod] = useState<'card' | 'paypal' | 'upi'>('card')
  const [isProcessing, setIsProcessing] = useState(false)
  const [isTogglingAutoRenew, startAutoRenewTransition] = useTransition()
  const [celebrationData, setCelebrationData] = useState<{
    plan: PlanPackage
    cycle: 'monthly' | 'yearly'
    validUntil: string
    transactionId: string
  } | null>(null)

  const [cardData, setCardData] = useState({
    cardName: 'Alex Morgan',
    cardNumber: '4242 •••• •••• 4242',
    expiry: '12/28',
    cvv: '984',
  })

  const currentPlanSlug = activePlan?.planSlug || 'free'
  const autoRenewEnabled = activePlan ? activePlan.autoRenew !== false : true
  const daysRemaining = getDaysRemaining(activePlan?.currentPeriodEnd)

  const calculateUpgradeBreakdown = (targetPlan: PlanPackage) => {
    const fullPrice =
      billingCycle === 'yearly' ? targetPlan.priceYearly : targetPlan.priceMonthly
    let unusedCredit = 0
    const isUpgrade = Boolean(activePlan?.isPremium && targetPlan.slug !== currentPlanSlug)

    if (isUpgrade && activePlan?.currentPeriodEnd) {
      const currentPaidPrice =
        activePlan.billingCycle === 'yearly' ? activePlan.priceYearly : activePlan.priceMonthly
      const periodEndMs = new Date(activePlan.currentPeriodEnd).getTime()
      const periodStartMs = activePlan.currentPeriodStart
        ? new Date(activePlan.currentPeriodStart).getTime()
        : periodEndMs - (activePlan.billingCycle === 'yearly' ? 365 : 30) * 24 * 60 * 60 * 1000
      const totalMs = Math.max(1, periodEndMs - periodStartMs)
      const remainingMs = Math.max(0, periodEndMs - new Date().getTime())
      const ratio = Math.min(1, remainingMs / totalMs)
      unusedCredit = Number((currentPaidPrice * ratio).toFixed(2))
    }

    const remainingAmount = Math.max(0, Number((fullPrice - unusedCredit).toFixed(2)))
    return { isUpgrade, fullPrice, unusedCredit, remainingAmount }
  }

  const handleOpenCheckout = (plan: PlanPackage) => {
    if (plan.slug === currentPlanSlug) {
      toast.info('This is already your active plan.')
      return
    }
    if (activePlan?.isPremium && plan.priceMonthly < activePlan.priceMonthly) {
      toast.error('Downgrading to a lower tier is not allowed. You can cancel a recent purchase within 48 hours or turn off auto-renewal.')
      return
    }
    setSelectedPlanForCheckout(plan)
  }

  const handleCancelWithin48Hours = async (tx: UserTransaction) => {
    if (
      !confirm(
        `Cancel your ${tx.planName} purchase? Your verified payment of $${tx.amount.toFixed(2)} ${tx.currency} will be refunded and your account will revert to the Free plan.`
      )
    ) {
      return
    }
    setCancellingTxId(tx.id)
    try {
      const res = await cancelPurchaseWithin48HoursAction(tx.id)
      if (res.success) {
        const [, txRes] = await Promise.all([refreshPlan(), getUserTransactionsAction()])
        if (txRes.success && txRes.data) {
          setTransactions(txRes.data)
        }
        const refundedAmt = typeof res.refundAmount === 'number' ? res.refundAmount : tx.amount
        const refundedCur = res.currency || tx.currency
        toast.success(
          `Refund of $${refundedAmt.toFixed(2)} ${refundedCur} processed! Your plan has been reverted.`
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Failed to cancel purchase')
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to cancel purchase')
    } finally {
      setCancellingTxId(null)
    }
  }

  const handleToggleAutoRenew = () => {
    if (!activePlan?.isPremium) return
    const nextValue = !autoRenewEnabled

    startAutoRenewTransition(async () => {
      const res = await toggleAutoRenewAction(nextValue)
      if (res.success) {
        await refreshPlan()
        toast.success(
          nextValue
            ? 'Auto-renewal enabled. Your plan will renew automatically.'
            : 'Auto-renewal turned off. Access remains active until the end of your billing period.'
        )
        router.refresh()
      } else {
        toast.error(res.error || 'Failed to update auto-renewal')
      }
    })
  }

  const handleConfirmPurchase = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedPlanForCheckout) return

    setIsProcessing(true)
    try {
      const res = await purchasePlanAction({
        planPackageId: selectedPlanForCheckout.id,
        billingCycle,
        paymentMethod:
          paymentMethod === 'card'
            ? 'Credit Card'
            : paymentMethod === 'paypal'
            ? 'PayPal'
            : 'UPI Payment',
      })

      if (res.success) {
        const [, txRes] = await Promise.all([refreshPlan(), getUserTransactionsAction()])
        if (txRes.success && txRes.data) {
          setTransactions(txRes.data)
        }
        const boughtPlan = selectedPlanForCheckout
        const validUntilDate = new Date()
        if (billingCycle === 'yearly') {
          validUntilDate.setFullYear(validUntilDate.getFullYear() + 1)
        } else {
          validUntilDate.setMonth(validUntilDate.getMonth() + 1)
        }

        setSelectedPlanForCheckout(null)
        setShowAllPlans(false)
        setCelebrationData({
          plan: boughtPlan,
          cycle: billingCycle,
          validUntil: validUntilDate.toISOString(),
          transactionId: res.data?.transactionId || '',
        })
        toast.success(`Subscribed to ${boughtPlan.name}!`)
        router.refresh()
      } else {
        toast.error(res.error || 'Failed to complete transaction')
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'An error occurred during payment processing')
    } finally {
      setIsProcessing(false)
    }
  }

  return (
    <div className="space-y-10">
      {/* Active Subscription Overview Card */}
      {activePlan && (
        <div
          className={cn(
            'premium-card p-6 md:p-7 border',
            activePlan.isPremium
              ? 'border-amber-500/30 bg-gradient-to-br from-card via-card to-amber-500/[0.04]'
              : 'border-border bg-card'
          )}
        >
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
            <div className="space-y-2">
              <div className="flex items-center gap-2.5 flex-wrap">
                <div
                  className={cn(
                    'flex h-9 w-9 items-center justify-center rounded-xl',
                    activePlan.isPremium
                      ? 'bg-amber-500/15 text-amber-500'
                      : 'bg-primary/10 text-primary'
                  )}
                >
                  {activePlan.isPremium ? <Crown size={18} /> : <Sparkles size={18} />}
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-lg font-bold font-display text-foreground">
                      {activePlan.planName} Plan
                    </h2>
                    <span
                      className={cn(
                        'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border',
                        autoRenewEnabled || !activePlan.isPremium
                          ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                          : 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                      )}
                    >
                      {activePlan.isPremium && !autoRenewEnabled ? 'Cancels at period end' : 'Active'}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {activePlan.isPremium
                      ? `${activePlan.billingCycle === 'yearly' ? 'Annual' : 'Monthly'} billing • $${(
                          activePlan.billingCycle === 'yearly'
                            ? activePlan.priceYearly
                            : activePlan.priceMonthly
                        ).toFixed(2)} ${activePlan.currency}`
                      : 'Free tier • Upgrade anytime for unlimited resumes and executive templates'}
                  </p>
                </div>
              </div>
            </div>

            {/* Validity & Auto-Renewal Controls */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 lg:gap-6">
              <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5">
                <Calendar size={16} className="text-primary shrink-0" />
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                    {activePlan.isPremium
                      ? autoRenewEnabled
                        ? 'Next Renewal / Valid Until'
                        : 'Access Valid Until'
                      : 'Validity'}
                  </p>
                  <p className="text-xs font-bold text-foreground">
                    {activePlan.currentPeriodEnd
                      ? `${formatDate(activePlan.currentPeriodEnd)}${
                          daysRemaining !== null ? ` (${daysRemaining}d left)` : ''
                        }`
                      : 'No expiration'}
                  </p>
                </div>
              </div>

              {activePlan.isPremium && (
                <div className="flex items-center gap-3 rounded-xl border border-border bg-muted/40 px-4 py-2.5">
                  <RefreshCw
                    size={15}
                    className={cn(
                      'shrink-0',
                      autoRenewEnabled ? 'text-emerald-500' : 'text-muted-foreground'
                    )}
                  />
                  <div className="mr-1">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Auto-Renewal
                    </p>
                    <p className="text-xs font-bold text-foreground">
                      {autoRenewEnabled ? 'On' : 'Off'}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={autoRenewEnabled}
                    aria-label="Toggle auto-renewal"
                    disabled={isTogglingAutoRenew}
                    onClick={handleToggleAutoRenew}
                    className={cn(
                      'relative inline-flex h-6 w-11 shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 focus:outline-none disabled:opacity-60',
                      autoRenewEnabled ? 'bg-primary' : 'bg-muted-foreground/30'
                    )}
                  >
                    <span
                      className={cn(
                        'pointer-events-none inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition duration-200',
                        autoRenewEnabled ? 'translate-x-5' : 'translate-x-0'
                      )}
                    />
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Usage Strip */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mt-6 pt-5 border-t border-border">
            <QuotaRow
              label="Resumes Created"
              used={activePlan.usage.resumesCount}
              limit={activePlan.limits.maxResumes}
            />
            <QuotaRow
              label="AI Prompts (This Month)"
              used={activePlan.usage.aiGenerationsCount}
              limit={activePlan.limits.maxAiGenerations}
            />
            <QuotaRow
              label="PDF Downloads (This Month)"
              used={activePlan.usage.pdfDownloadsCount}
              limit={activePlan.limits.maxPdfDownloads}
            />
          </div>

          {activePlan.isPremium && (
            <div className="mt-5 pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
              <p className="text-xs text-muted-foreground">
                Want to upgrade, downgrade, or compare other tiers?
              </p>
              <button
                type="button"
                onClick={() => setShowAllPlans((prev) => !prev)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-muted/50 px-4 py-2 text-xs font-semibold text-foreground hover:bg-accent transition-colors cursor-pointer"
              >
                <span>{showAllPlans ? 'Hide Plans' : 'View Plans'}</span>
                <ArrowRight size={13} className={cn('transition-transform', showAllPlans && 'rotate-90')} />
              </button>
            </div>
          )}
        </div>
      )}

      {(!activePlan?.isPremium || showAllPlans) && (
        <>
          {/* Header Banner */}
      <div className="text-center space-y-4 max-w-3xl mx-auto pt-2">
        <div className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/10 px-3.5 py-1 text-xs font-bold text-primary shadow-sm">
          <Crown size={14} />
          <span>Flexible Plans for Every Career Stage</span>
        </div>

        <h1 className="heading-display text-3xl md:text-5xl font-extrabold text-foreground tracking-tight">
          Supercharge Your Job Search with{' '}
          <span className="bg-gradient-to-r from-primary via-indigo-500 to-purple-600 bg-clip-text text-transparent">
            AI-Driven Resumes
          </span>
        </h1>

        <p className="text-muted-foreground text-sm md:text-base leading-relaxed">
          Unlock all executive templates, deep ATS recruiter simulations, and unlimited AI tailoring.
          Manage auto-renewal or switch plans anytime.
        </p>

        {/* Billing Cycle Toggle */}
        <div className="pt-2 flex items-center justify-center">
          <div className="flex items-center gap-2 p-1.5 rounded-2xl bg-muted border border-border">
            <button
              type="button"
              onClick={() => setBillingCycle('monthly')}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer',
                billingCycle === 'monthly'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              Monthly Billing
            </button>
            <button
              type="button"
              onClick={() => setBillingCycle('yearly')}
              className={cn(
                'px-4 py-2 rounded-xl text-xs font-bold transition-all cursor-pointer flex items-center gap-1.5',
                billingCycle === 'yearly'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground'
              )}
            >
              <span>Annual Billing</span>
              <span className="rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/20 px-2 py-0.5 text-[10px] font-black">
                SAVE 17%+
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Plan Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 items-stretch">
        {initialPlans.map((plan) => {
          const isCurrent = plan.slug === currentPlanSlug
          const isPro = plan.slug === 'pro' || plan.priceMonthly > 15
          const monthlyEquivalent =
            billingCycle === 'yearly' ? (plan.priceYearly / 12).toFixed(2) : plan.priceMonthly.toFixed(2)

          const featuresList: PlanFeatureItem[] = Array.isArray(plan.customFeatures)
            ? (plan.customFeatures as PlanFeatureItem[])
            : []

          return (
            <motion.div
              key={plan.id}
              whileHover={{ y: -3 }}
              transition={{ duration: 0.2 }}
              className={cn(
                'relative rounded-3xl border flex flex-col justify-between p-7 bg-card text-card-foreground shadow-sm transition-all',
                plan.isPopular || isPro
                  ? 'border-primary shadow-xl ring-2 ring-primary/20 bg-gradient-to-b from-card via-card to-primary/[0.03]'
                  : 'border-border'
              )}
            >
              {plan.badge && (
                <div className="absolute -top-3.5 left-1/2 -translate-x-1/2 px-4 py-1 rounded-full bg-gradient-to-r from-amber-500 to-orange-500 text-white font-black text-[11px] uppercase tracking-wider shadow-md flex items-center gap-1">
                  <Star size={12} className="fill-white" />
                  <span>{plan.badge}</span>
                </div>
              )}

              <div>
                <div className="flex items-center justify-between mb-2">
                  <h3 className="text-xl font-bold font-display text-foreground">{plan.name}</h3>
                  {isCurrent && (
                    <span className="rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider">
                      Active
                    </span>
                  )}
                </div>

                <p className="text-xs text-muted-foreground mb-6 min-h-[36px]">
                  {plan.description || 'Full suite of resume building tools.'}
                </p>

                <div className="mb-6 p-4 rounded-2xl bg-muted/40 border border-border">
                  <div className="flex items-baseline gap-1">
                    <span className="text-3xl md:text-4xl font-black font-display text-foreground">
                      ${monthlyEquivalent}
                    </span>
                    <span className="text-xs font-medium text-muted-foreground">/ month</span>
                  </div>
                  {billingCycle === 'yearly' && plan.priceYearly > 0 && (
                    <p className="text-[11px] text-primary font-semibold mt-1">
                      ${plan.priceYearly.toFixed(2)} billed once annually
                    </p>
                  )}
                  {plan.priceMonthly === 0 && (
                    <p className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-1">
                      Free forever • No credit card required
                    </p>
                  )}
                </div>

                <div className="space-y-2 mb-6 pb-6 border-b border-border text-xs">
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">Resume Versions</span>
                    <span className="font-bold text-foreground">
                      {plan.maxResumes === -1 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-black">Unlimited</span>
                      ) : (
                        `${plan.maxResumes} active resumes`
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">AI Generations</span>
                    <span className="font-bold text-foreground">
                      {plan.maxAiGenerations === -1 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-black">Unlimited</span>
                      ) : (
                        `${plan.maxAiGenerations} prompts / mo`
                      )}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-muted-foreground">PDF Downloads</span>
                    <span className="font-bold text-foreground">
                      {plan.maxPdfDownloads === -1 ? (
                        <span className="text-emerald-600 dark:text-emerald-400 font-black">Unlimited</span>
                      ) : (
                        `${plan.maxPdfDownloads} downloads / mo`
                      )}
                    </span>
                  </div>
                </div>

                <div className="space-y-2.5 mb-8">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                    Included Capabilities
                  </p>
                  <div className="space-y-2">
                    {featuresList.map((feat, idx) => (
                      <div key={idx} className="flex items-start gap-2.5 text-xs">
                        {feat.included ? (
                          <div className="h-4 w-4 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 mt-0.5">
                            <Check size={12} />
                          </div>
                        ) : (
                          <div className="h-4 w-4 rounded-full bg-muted text-muted-foreground/50 flex items-center justify-center shrink-0 mt-0.5">
                            <X size={11} />
                          </div>
                        )}
                        <span
                          className={
                            feat.included
                              ? 'text-foreground font-medium'
                              : 'text-muted-foreground/60 line-through'
                          }
                        >
                          {feat.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                {isCurrent ? (
                  <button
                    disabled
                    className="w-full py-3 px-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-xs font-bold flex items-center justify-center gap-2 cursor-default"
                  >
                    <CheckCircle2 size={16} />
                    <span>Active Current Plan</span>
                  </button>
                ) : activePlan?.isPremium && plan.priceMonthly < activePlan.priceMonthly ? (
                  <button
                    disabled
                    className="w-full py-3 px-4 rounded-xl border border-border bg-muted/50 text-muted-foreground text-xs font-semibold flex items-center justify-center gap-2 cursor-not-allowed opacity-70"
                  >
                    <span>Downgrade Not Available</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleOpenCheckout(plan)}
                    className={cn(
                      'w-full py-3.5 px-4 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-all cursor-pointer shadow-sm',
                      plan.isPopular || isPro
                        ? 'bg-gradient-to-r from-primary to-indigo-600 text-white shadow-brand hover:opacity-95'
                        : 'bg-foreground text-background hover:opacity-90'
                    )}
                  >
                    <span>
                      {plan.priceMonthly === 0 ? 'Switch to Free Tier' : `Upgrade to ${plan.name}`}
                    </span>
                    <ArrowRight size={14} />
                  </button>
                )}
              </div>
            </motion.div>
          )
        })}
      </div>

      {/* CHECKOUT MODAL */}
      <AnimatePresence>
        {selectedPlanForCheckout && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedPlanForCheckout(null)}
              className="absolute inset-0 bg-black/70 backdrop-blur-sm"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 20 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 20 }}
              className="relative w-full max-w-lg rounded-3xl border border-border bg-card p-7 shadow-2xl z-10 text-card-foreground my-8"
            >
              <div className="flex items-center justify-between pb-4 border-b border-border">
                <div className="flex items-center gap-2">
                  <div className="h-9 w-9 rounded-xl bg-primary/10 flex items-center justify-center text-primary">
                    <Crown size={20} />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-foreground">Confirm Plan Upgrade</h3>
                    <p className="text-xs text-muted-foreground">Instant activation • Auto-renewal enabled</p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedPlanForCheckout(null)}
                  className="rounded-lg p-1 text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <X size={18} />
                </button>
              </div>

              {(() => {
                const { isUpgrade, fullPrice, unusedCredit, remainingAmount } =
                  calculateUpgradeBreakdown(selectedPlanForCheckout)
                return (
                  <div className="my-5 p-4 rounded-2xl bg-muted/40 border border-border space-y-2 text-xs">
                    <div className="flex items-center justify-between font-medium">
                      <span className="text-muted-foreground">Selected Plan</span>
                      <span className="font-bold text-foreground">{selectedPlanForCheckout.name}</span>
                    </div>
                    <div className="flex items-center justify-between font-medium">
                      <span className="text-muted-foreground">Billing Cycle</span>
                      <span className="capitalize font-semibold text-foreground">{billingCycle}</span>
                    </div>
                    {isUpgrade && (
                      <>
                        <div className="flex items-center justify-between font-medium">
                          <span className="text-muted-foreground">Full Plan Price</span>
                          <span className="font-semibold text-foreground">${fullPrice.toFixed(2)}</span>
                        </div>
                        <div className="flex items-center justify-between font-medium">
                          <span className="text-muted-foreground">
                            Unused Credit ({activePlan?.planName})
                          </span>
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            -${unusedCredit.toFixed(2)}
                          </span>
                        </div>
                      </>
                    )}
                    <div className="flex items-center justify-between font-medium">
                      <span className="text-muted-foreground">Auto-Renewal</span>
                      <span className="text-emerald-600 dark:text-emerald-400 font-semibold">
                        On (can turn off anytime)
                      </span>
                    </div>
                    <div className="pt-2 border-t border-border flex items-center justify-between text-sm">
                      <span className="font-bold text-foreground">
                        {isUpgrade ? 'Remaining Amount Due Today' : 'Total Due Today'}
                      </span>
                      <span className="text-lg font-black font-display text-primary">
                        ${remainingAmount.toFixed(2)} {selectedPlanForCheckout.currency || 'USD'}
                      </span>
                    </div>
                  </div>
                )
              })()}

              <div className="space-y-3 mb-5">
                <label className="text-xs font-bold text-foreground block">Select Payment Method</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'card' as const, label: 'Card', icon: CreditCard },
                    { id: 'paypal' as const, label: 'PayPal', icon: null },
                    { id: 'upi' as const, label: 'UPI / Net', icon: null },
                  ].map((method) => (
                    <button
                      key={method.id}
                      type="button"
                      onClick={() => setPaymentMethod(method.id)}
                      className={cn(
                        'p-2.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-all cursor-pointer',
                        paymentMethod === method.id
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border bg-muted/40 text-muted-foreground hover:text-foreground'
                      )}
                    >
                      {method.icon && <method.icon size={14} />}
                      <span>{method.label}</span>
                    </button>
                  ))}
                </div>
              </div>

              <form onSubmit={handleConfirmPurchase} className="space-y-3">
                {paymentMethod === 'card' && (
                  <>
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                        Cardholder Name
                      </label>
                      <input
                        type="text"
                        required
                        value={cardData.cardName}
                        onChange={(e) => setCardData({ ...cardData, cardName: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                        Card Number
                      </label>
                      <input
                        type="text"
                        required
                        value={cardData.cardNumber}
                        onChange={(e) => setCardData({ ...cardData, cardNumber: e.target.value })}
                        className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground text-xs font-mono focus:border-primary focus:outline-none"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-2">
                      <div>
                        <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                          Expiry (MM/YY)
                        </label>
                        <input
                          type="text"
                          required
                          value={cardData.expiry}
                          onChange={(e) => setCardData({ ...cardData, expiry: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:border-primary focus:outline-none font-mono"
                        />
                      </div>
                      <div>
                        <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                          CVV
                        </label>
                        <input
                          type="password"
                          required
                          maxLength={4}
                          value={cardData.cvv}
                          onChange={(e) => setCardData({ ...cardData, cvv: e.target.value })}
                          className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground text-xs focus:border-primary focus:outline-none font-mono"
                        />
                      </div>
                    </div>
                  </>
                )}

                {paymentMethod === 'paypal' && (
                  <div className="p-4 rounded-xl bg-muted/40 text-center text-xs text-muted-foreground">
                    You will be securely redirected to PayPal sandbox checkout upon clicking confirm.
                  </div>
                )}

                {paymentMethod === 'upi' && (
                  <div>
                    <label className="text-[11px] font-semibold text-muted-foreground block mb-1">
                      UPI Virtual Payment Address
                    </label>
                    <input
                      type="text"
                      placeholder="user@okhdfcbank"
                      defaultValue="user@okaxis"
                      className="w-full px-3 py-2 rounded-xl bg-background border border-border text-foreground text-xs font-mono focus:border-primary focus:outline-none"
                    />
                  </div>
                )}

                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={isProcessing}
                    className="w-full py-3.5 px-4 rounded-xl bg-gradient-to-r from-primary via-indigo-600 to-purple-600 text-white font-bold text-xs shadow-brand flex items-center justify-center gap-2 hover:opacity-95 transition-all disabled:opacity-50 cursor-pointer"
                  >
                    {isProcessing ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Authorizing & Activating...</span>
                      </>
                    ) : (
                      <>
                        <Lock size={14} />
                        <span>
                          Pay ${calculateUpgradeBreakdown(selectedPlanForCheckout).remainingAmount.toFixed(2)}{' '}
                          &amp; {activePlan?.isPremium ? 'Upgrade Now' : 'Activate Now'}
                        </span>
                      </>
                    )}
                  </button>
                </div>

                <div className="flex items-center justify-center gap-2 text-[10px] text-muted-foreground pt-1">
                  <ShieldCheck size={12} className="text-emerald-500" />
                  <span>256-Bit SSL Encrypted • Instant Activation</span>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* POST-PURCHASE RECEIPT & CONFIRMATION MODAL */}
      <AnimatePresence>
        {celebrationData && (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setCelebrationData(null)}
              className="absolute inset-0 bg-black/75 backdrop-blur-md"
            />

            <motion.div
              initial={{ scale: 0.9, y: 20, opacity: 0 }}
              animate={{ scale: 1, y: 0, opacity: 1 }}
              exit={{ scale: 0.9, y: 20, opacity: 0 }}
              className="relative w-full max-w-md rounded-3xl border border-amber-500/40 bg-card p-7 shadow-2xl z-10 text-card-foreground text-center"
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-tr from-amber-500 to-yellow-400 text-slate-950 shadow-lg mb-4">
                <Crown size={32} className="fill-slate-950" />
              </div>

              <span className="rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 px-3 py-1 text-xs font-black uppercase tracking-wider">
                Subscription Active
              </span>

              <h3 className="text-2xl font-black font-display text-foreground mt-3 mb-2">
                Welcome to {celebrationData.plan.name}!
              </h3>

              <p className="text-xs text-muted-foreground leading-relaxed mb-5">
                Your plan is active immediately. All unlocked templates and quotas are now available.
              </p>

              <div className="rounded-2xl border border-border bg-muted/40 p-4 text-left space-y-2 text-xs mb-6">
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Plan Name</span>
                  <span className="font-bold text-foreground">{celebrationData.plan.name}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Billing Cycle</span>
                  <span className="font-semibold text-foreground capitalize">{celebrationData.cycle}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Valid Until</span>
                  <span className="font-semibold text-foreground">
                    {formatDate(celebrationData.validUntil)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-muted-foreground">Auto-Renewal</span>
                  <span className="font-semibold text-emerald-600 dark:text-emerald-400">Enabled</span>
                </div>
                {celebrationData.transactionId && (
                  <div className="flex items-center justify-between pt-1 border-t border-border">
                    <span className="text-muted-foreground">Receipt ID</span>
                    <span className="font-mono text-[11px] text-foreground">
                      {celebrationData.transactionId.slice(0, 12)}...
                    </span>
                  </div>
                )}
              </div>

              <div className="flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCelebrationData(null)
                    router.push('/templates')
                  }}
                  className="w-full py-3 rounded-xl bg-gradient-to-r from-primary to-indigo-600 text-white font-bold text-xs shadow-brand hover:opacity-95 transition-all cursor-pointer"
                >
                  Explore Unlocked Templates
                </button>
                <button
                  type="button"
                  onClick={() => setCelebrationData(null)}
                  className="w-full py-2.5 rounded-xl border border-border text-xs font-semibold text-muted-foreground hover:bg-muted transition-colors cursor-pointer"
                >
                  Manage Subscription
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* Feature Comparison Matrix */}
      <div className="mt-10 rounded-3xl border border-border bg-card p-6 md:p-8 shadow-sm">
        <h2 className="text-xl font-bold font-display text-foreground mb-2 flex items-center gap-2">
          <Zap className="text-primary w-5 h-5" /> Detailed Feature & Quota Comparison
        </h2>
        <p className="text-xs text-muted-foreground mb-6">
          Compare quotas and privileges across all packages
        </p>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-border">
                <th className="py-3 px-4 text-foreground font-bold">Feature Benefit</th>
                {initialPlans.map((p) => (
                  <th key={p.id} className="py-3 px-4 text-foreground font-bold">
                    {p.name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border/60">
              <tr>
                <td className="py-3 px-4 text-muted-foreground font-medium">Monthly Price</td>
                {initialPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 font-bold text-foreground">
                    ${p.priceMonthly.toFixed(2)}/mo
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 text-muted-foreground font-medium">Resume Storage Quota</td>
                {initialPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 font-semibold text-foreground">
                    {p.maxResumes === -1 ? 'Unlimited' : `${p.maxResumes} Resumes`}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 text-muted-foreground font-medium">AI Generation Prompts</td>
                {initialPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 font-semibold text-foreground">
                    {p.maxAiGenerations === -1 ? 'Unlimited' : `${p.maxAiGenerations} Prompts/mo`}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 text-muted-foreground font-medium">PDF Downloads</td>
                {initialPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4 font-semibold text-foreground">
                    {p.maxPdfDownloads === -1 ? 'Unlimited' : `${p.maxPdfDownloads} Exports/mo`}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 text-muted-foreground font-medium">Executive Templates</td>
                {initialPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4">
                    {p.slug === 'free' ? (
                      <X size={15} className="text-muted-foreground/40" />
                    ) : (
                      <Check size={15} className="text-emerald-500 font-bold" />
                    )}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-3 px-4 text-muted-foreground font-medium">Priority ATS Scanning</td>
                {initialPlans.map((p) => (
                  <td key={p.id} className="py-3 px-4">
                    <Check size={15} className="text-emerald-500 font-bold" />
                  </td>
                ))}
              </tr>
            </tbody>
          </table>
        </div>
      </div>
        </>
      )}

      {/* Billing & Transaction History */}
      <div className="rounded-3xl border border-border bg-card p-6 md:p-8 shadow-sm space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-bold font-display text-foreground flex items-center gap-2">
              <Receipt size={18} className="text-primary" />
              <span>Billing & Transaction History</span>
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">
              All subscription payments on your account. Accidental paid purchases can be cancelled within 48 hours.
            </p>
          </div>
          <span className="text-xs font-medium text-muted-foreground">
            {transactions.length} {transactions.length === 1 ? 'transaction' : 'transactions'}
          </span>
        </div>

        {transactions.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-8 text-center text-xs text-muted-foreground">
            No payment transactions found yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-border text-muted-foreground">
                  <th className="py-3 px-3 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold">Plan</th>
                  <th className="py-3 px-3 font-semibold">Cycle</th>
                  <th className="py-3 px-3 font-semibold">Method</th>
                  <th className="py-3 px-3 font-semibold">Amount</th>
                  <th className="py-3 px-3 font-semibold">Status</th>
                  <th className="py-3 px-3 font-semibold text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {transactions.map((tx) => {
                  const hoursSincePurchase =
                    (new Date().getTime() - new Date(tx.createdAt).getTime()) / (1000 * 60 * 60)
                  const canCancel48h =
                    tx.status === 'COMPLETED' && tx.amount > 0 && hoursSincePurchase <= 48
                  const hoursLeft = Math.max(1, Math.ceil(48 - hoursSincePurchase))

                  return (
                    <tr key={tx.id} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3.5 px-3 text-muted-foreground whitespace-nowrap">
                        {formatDate(tx.createdAt)}
                      </td>
                      <td className="py-3.5 px-3">
                        <p className="font-semibold text-foreground">{tx.planName}</p>
                        <p className="font-mono text-[10px] text-muted-foreground">
                          {tx.transactionId.slice(0, 14)}...
                        </p>
                      </td>
                      <td className="py-3.5 px-3 capitalize text-muted-foreground">
                        {tx.billingCycle}
                      </td>
                      <td className="py-3.5 px-3 text-muted-foreground">
                        {tx.paymentMethod || tx.gateway}
                      </td>
                      <td className="py-3.5 px-3 font-bold text-foreground whitespace-nowrap">
                        ${tx.amount.toFixed(2)} {tx.currency}
                      </td>
                      <td className="py-3.5 px-3">
                        <span
                          className={cn(
                            'inline-flex items-center rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider border',
                            tx.status === 'COMPLETED'
                              ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                              : tx.status === 'CANCELLED' || tx.status === 'REFUNDED'
                              ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20'
                              : 'bg-destructive/10 text-destructive border-destructive/20'
                          )}
                        >
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3.5 px-3 text-right whitespace-nowrap">
                        {canCancel48h ? (
                          <button
                            type="button"
                            disabled={cancellingTxId === tx.id}
                            onClick={() => handleCancelWithin48Hours(tx)}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-[11px] font-semibold text-destructive hover:bg-destructive/20 transition-colors disabled:opacity-50 cursor-pointer"
                          >
                            {cancellingTxId === tx.id ? (
                              <Loader2 size={12} className="animate-spin" />
                            ) : (
                              <RotateCcw size={12} />
                            )}
                            <span>Cancel &amp; Refund ({hoursLeft}h left)</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-muted-foreground">
                            {tx.status === 'REFUNDED'
                              ? `Refunded $${tx.amount.toFixed(2)}`
                              : tx.status === 'CANCELLED'
                              ? 'Cancelled'
                              : 'Window closed'}
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}
