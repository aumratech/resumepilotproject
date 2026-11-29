'use server'

import { auth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { revalidatePath } from 'next/cache'

const ResumeTemplate = {
  MODERN: 'MODERN',
  PROFESSIONAL: 'PROFESSIONAL',
  MINIMAL: 'MINIMAL',
  ATS: 'ATS',
  EXECUTIVE: 'EXECUTIVE',
  CREATIVE: 'CREATIVE',
  ACADEMIC: 'ACADEMIC',
} as const

export interface PlanFeatureMap {
  [key: string]: boolean
}

export interface UserPlanData {
  subscriptionId?: string
  planId: string
  planName: string
  planSlug: string
  badge?: string | null
  description?: string | null
  priceMonthly: number
  priceYearly: number
  currency: string
  billingCycle: string
  status: string
  currentPeriodStart?: string | null
  currentPeriodEnd?: string | null
  cancelAtPeriodEnd: boolean
  autoRenew: boolean
  isPremium: boolean
  limits: {
    maxResumes: number
    maxAiGenerations: number
    maxPdfDownloads: number
  }
  usage: {
    resumesCount: number
    aiGenerationsCount: number
    pdfDownloadsCount: number
  }
  features: PlanFeatureMap
  unlockedTemplates: string[]
}

/**
 * Ensures user has an active subscription record. If not, auto-links them to
 * the default active plan configured by the admin (e.g. Free Starter).
 */
export async function getUserPlanAction(): Promise<{
  success: boolean
  data?: UserPlanData
  error?: string
}> {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' }
    }

    const userId = session.user.id

    // 1. Fetch user's existing subscription
    let { data: subscription } = await supabaseAdmin
      .from('user_subscriptions')
      .select('*, plan_packages(*)')
      .eq('userId', userId)
      .maybeSingle()

    // 2. If no subscription found, auto-link to default active plan
    if (!subscription) {
      let { data: defaultPlan } = await supabaseAdmin
        .from('plan_packages')
        .select('*')
        .eq('isDefault', true)
        .eq('isActive', true)
        .maybeSingle()

      if (!defaultPlan) {
        const { data: cheapestPlan } = await supabaseAdmin
          .from('plan_packages')
          .select('*')
          .eq('isActive', true)
          .order('priceMonthly', { ascending: true })
          .limit(1)
          .maybeSingle()
        defaultPlan = cheapestPlan
      }

      if (defaultPlan) {
        const now = new Date().toISOString()
        const { data: newSub } = await supabaseAdmin
          .from('user_subscriptions')
          .insert({
            id: crypto.randomUUID(),
            userId,
            planPackageId: defaultPlan.id,
            status: 'active',
            billingCycle: 'monthly',
            currentPeriodStart: now,
            currentPeriodEnd: null,
            updatedAt: now,
          })
          .select('*, plan_packages(*)')
          .single()
        subscription = newSub
      }
    }

    if (!subscription || !subscription.plan_packages) {
      return { success: false, error: 'No active plan package found' }
    }

    const plan = subscription.plan_packages as any

    // 3. Count current usage
    const startOfMonth = new Date()
    startOfMonth.setDate(1)
    startOfMonth.setHours(0, 0, 0, 0)
    const startOfMonthISO = startOfMonth.toISOString()

    const [resumesRes, aiRes, pdfRes, templateLocksRes] = await Promise.all([
      supabaseAdmin
        .from('resume_versions')
        .select('*', { count: 'exact', head: true })
        .eq('userId', userId),
      supabaseAdmin
        .from('activity_logs')
        .select('*', { count: 'exact', head: true })
        .eq('userId', userId)
        .eq('type', 'AI_CHAT_GENERATION')
        .gte('createdAt', startOfMonthISO),
      supabaseAdmin
        .from('activity_logs')
        .select('*', { count: 'exact', head: true })
        .eq('userId', userId)
        .eq('type', 'PDF_DOWNLOAD')
        .gte('createdAt', startOfMonthISO),
      supabaseAdmin.from('resume_template_locks').select('*'),
    ])

    const resumesCount = resumesRes.count ?? 0
    const aiGenerationsCount = aiRes.count ?? 0
    const pdfDownloadsCount = pdfRes.count ?? 0

    // 4. Resolve custom features map
    const featuresMap: PlanFeatureMap = {}
    if (Array.isArray(plan.customFeatures)) {
      for (const item of plan.customFeatures as any[]) {
        if (item && item.key) {
          featuresMap[item.key] = !!item.included
        }
      }
    }

    // 5. Resolve unlocked templates based on ResumeTemplateLock rules set by admin
    const templateLocks = templateLocksRes.data
    const allTemplates = Object.values(ResumeTemplate)

    const planHierarchy: Record<string, number> = {
      free: 1,
      starter: 2,
      pro: 3,
      enterprise: 4,
    }
    const userTierLevel = planHierarchy[plan.slug.toLowerCase()] || (plan.priceMonthly > 0 ? 2 : 1)

    const unlockedTemplates = allTemplates.filter((tmpl) => {
      const lock = (templateLocks ?? []).find((l: any) => l.template === tmpl)
      if (!lock || !lock.isLocked) return true
      const requiredTier = planHierarchy[lock.requiredPlanSlug?.toLowerCase()] || 1
      return userTierLevel >= requiredTier
    })

    const isPremium = plan.slug !== 'free' && (plan.priceMonthly > 0 || !plan.isDefault)

    return {
      success: true,
      data: {
        subscriptionId: subscription.id,
        planId: plan.id,
        planName: plan.name,
        planSlug: plan.slug,
        badge: plan.badge,
        description: plan.description,
        priceMonthly: plan.priceMonthly,
        priceYearly: plan.priceYearly,
        currency: plan.currency || 'USD',
        billingCycle: subscription.billingCycle || 'monthly',
        status: subscription.status,
        currentPeriodStart: subscription.currentPeriodStart ?? null,
        currentPeriodEnd: subscription.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: Boolean(subscription.cancelAtPeriodEnd),
        autoRenew: !subscription.cancelAtPeriodEnd,
        isPremium,
        limits: {
          maxResumes: subscription.customMaxResumes ?? plan.maxResumes,
          maxAiGenerations: subscription.customMaxAiGenerations ?? plan.maxAiGenerations,
          maxPdfDownloads: plan.maxPdfDownloads,
        },
        usage: {
          resumesCount,
          aiGenerationsCount,
          pdfDownloadsCount,
        },
        features: featuresMap,
        unlockedTemplates,
      },
    }
  } catch (error: any) {
    console.error('Error fetching user plan:', error)
    return { success: false, error: error.message || 'Failed to retrieve plan' }
  }
}

/**
 * Fetch all active plans created by admin for display on the pricing page.
 */
export async function getActivePlansAction() {
  try {
    const { data: plans } = await supabaseAdmin
      .from('plan_packages')
      .select('*')
      .eq('isActive', true)
      .order('sortOrder', { ascending: true })

    return { success: true, data: plans }
  } catch (error: any) {
    return { success: false, error: error.message || 'Failed to fetch active plans' }
  }
}

/**
 * Purchase / Upgrade to an admin-configured plan package.
 */
export async function purchasePlanAction(params: {
  planPackageId: string
  billingCycle: 'monthly' | 'yearly'
  paymentMethod?: string
}) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      throw new Error('Please log in to purchase or upgrade a plan')
    }

    const userId = session.user.id

    // 1. Fetch targeted plan package and user's current subscription in parallel
    const [{ data: targetPlan }, { data: existingSub }] = await Promise.all([
      supabaseAdmin
        .from('plan_packages')
        .select('*')
        .eq('id', params.planPackageId)
        .single(),
      supabaseAdmin
        .from('user_subscriptions')
        .select('id, planPackageId, billingCycle, currentPeriodStart, currentPeriodEnd, plan_packages(name, priceMonthly, priceYearly)')
        .eq('userId', userId)
        .maybeSingle(),
    ])

    if (!targetPlan || !targetPlan.isActive) {
      throw new Error('Selected plan is currently unavailable.')
    }

    const currentPlanPkg = (
      existingSub as {
        plan_packages?: { name?: string; priceMonthly?: number; priceYearly?: number } | null
      } | null
    )?.plan_packages
    if (
      currentPlanPkg &&
      typeof currentPlanPkg.priceMonthly === 'number' &&
      currentPlanPkg.priceMonthly > 0 &&
      targetPlan.priceMonthly < currentPlanPkg.priceMonthly
    ) {
      throw new Error(
        `Downgrading from ${currentPlanPkg.name || 'your current plan'} to a lower tier is not permitted. You can turn off auto-renewal or cancel a recent purchase within 48 hours.`
      )
    }

    const fullPrice =
      params.billingCycle === 'yearly' ? targetPlan.priceYearly : targetPlan.priceMonthly

    // Calculate prorated remaining amount when upgrading from an active paid plan
    let unusedCredit = 0
    const isUpgrade = Boolean(
      currentPlanPkg &&
        typeof currentPlanPkg.priceMonthly === 'number' &&
        currentPlanPkg.priceMonthly > 0 &&
        targetPlan.id !== existingSub?.planPackageId
    )

    if (isUpgrade && currentPlanPkg && existingSub?.currentPeriodEnd) {
      const currentPaidPrice =
        existingSub.billingCycle === 'yearly'
          ? Number(currentPlanPkg.priceYearly ?? 0)
          : Number(currentPlanPkg.priceMonthly ?? 0)
      const periodEndMs = new Date(existingSub.currentPeriodEnd).getTime()
      const periodStartMs = existingSub.currentPeriodStart
        ? new Date(existingSub.currentPeriodStart).getTime()
        : periodEndMs - (existingSub.billingCycle === 'yearly' ? 365 : 30) * 24 * 60 * 60 * 1000
      const totalMs = Math.max(1, periodEndMs - periodStartMs)
      const remainingMs = Math.max(0, periodEndMs - Date.now())
      const ratio = Math.min(1, remainingMs / totalMs)
      unusedCredit = Number((currentPaidPrice * ratio).toFixed(2))
    }

    const amount = Math.max(0, Number((fullPrice - unusedCredit).toFixed(2)))

    // 2. Calculate subscription period
    const now = new Date()
    const periodEnd = new Date(now)
    if (params.billingCycle === 'yearly') {
      periodEnd.setFullYear(now.getFullYear() + 1)
    } else {
      periodEnd.setMonth(now.getMonth() + 1)
    }

    const nowISO = now.toISOString()

    // 3. Create completed PaymentTransaction in DB
    const transactionId = crypto.randomUUID()
    await supabaseAdmin.from('payment_transactions').insert({
      id: crypto.randomUUID(),
      transactionId,
      userId,
      planPackageId: targetPlan.id,
      amount,
      currency: targetPlan.currency || 'USD',
      status: 'COMPLETED',
      gateway: 'MANUAL',
      billingCycle: params.billingCycle,
      paymentMethod: params.paymentMethod || 'Credit Card',
      customerEmail: session.user.email,
      customerName: session.user.name,
      metadata: {
        planSlug: targetPlan.slug,
        planName: targetPlan.name,
        instantActivation: true,
        isUpgrade,
        fullPlanPrice: fullPrice,
        unusedCreditApplied: unusedCredit,
        amountCharged: amount,
      },
      updatedAt: nowISO,
    })

    // 4. Update or create user's active subscription
    if (existingSub) {
      await supabaseAdmin
        .from('user_subscriptions')
        .update({
          planPackageId: targetPlan.id,
          status: 'active',
          billingCycle: params.billingCycle,
          currentPeriodStart: nowISO,
          currentPeriodEnd: periodEnd.toISOString(),
          cancelAtPeriodEnd: false,
          updatedAt: nowISO,
        })
        .eq('userId', userId)
    } else {
      await supabaseAdmin.from('user_subscriptions').insert({
        id: crypto.randomUUID(),
        userId,
        planPackageId: targetPlan.id,
        status: 'active',
        billingCycle: params.billingCycle,
        currentPeriodStart: nowISO,
        currentPeriodEnd: periodEnd.toISOString(),
        updatedAt: nowISO,
      })
    }

    // 5. Log activity
    await supabaseAdmin.from('activity_logs').insert({
      id: crypto.randomUUID(),
      userId,
      type: 'PLAN_PURCHASE',
      metadata: {
        planName: targetPlan.name,
        planSlug: targetPlan.slug,
        amount,
        billingCycle: params.billingCycle,
        transactionId,
      },
      createdAt: nowISO,
    })

    revalidatePath('/pricing')
    revalidatePath('/dashboard')
    revalidatePath('/resumes')
    revalidatePath('/templates')
    revalidatePath('/chat')
    revalidatePath('/settings')

    return {
      success: true,
      data: {
        plan: targetPlan,
        transactionId,
      },
    }
  } catch (error: any) {
    console.error('Plan purchase error:', error)
    return { success: false, error: error.message || 'Failed to process plan purchase' }
  }
}

/**
 * Record feature usage (e.g. AI Generation or PDF download) to count against quotas.
 */
export async function recordFeatureUsageAction(type: 'AI_CHAT_GENERATION' | 'PDF_DOWNLOAD') {
  try {
    const session = await auth()
    if (!session?.user?.id) return { success: false }

    await supabaseAdmin.from('activity_logs').insert({
      id: crypto.randomUUID(),
      userId: session.user.id,
      type,
      metadata: { timestamp: new Date().toISOString() },
      createdAt: new Date().toISOString(),
    })

    return { success: true }
  } catch (err) {
    console.warn('Failed to record feature usage:', err)
    return { success: false }
  }
}

/**
 * Toggle subscription auto-renewal (updates cancelAtPeriodEnd on user_subscriptions).
 */
export async function toggleAutoRenewAction(autoRenew: boolean) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' }
    }

    const now = new Date().toISOString()
    const { error } = await supabaseAdmin
      .from('user_subscriptions')
      .update({
        cancelAtPeriodEnd: !autoRenew,
        updatedAt: now,
      })
      .eq('userId', session.user.id)

    if (error) {
      throw new Error(error.message)
    }

    revalidatePath('/pricing')
    revalidatePath('/dashboard')
    revalidatePath('/settings')

    return { success: true, autoRenew }
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to update auto-renewal',
    }
  }
}

export interface UserTransaction {
  id: string
  transactionId: string
  amount: number
  currency: string
  status: string
  gateway: string
  billingCycle: string
  paymentMethod?: string | null
  createdAt: string
  planPackageId?: string | null
  planName: string
}

/**
 * Fetch all payment transactions for the authenticated user.
 */
export async function getUserTransactionsAction(): Promise<{
  success: boolean
  data?: UserTransaction[]
  error?: string
}> {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' }
    }

    const { data, error } = await supabaseAdmin
      .from('payment_transactions')
      .select('id, transactionId, amount, currency, status, gateway, billingCycle, paymentMethod, createdAt, planPackageId, metadata, plan_packages(name)')
      .eq('userId', session.user.id)
      .order('createdAt', { ascending: false })

    if (error) throw new Error(error.message)

    const transactions: UserTransaction[] = (data ?? []).map((tx: Record<string, unknown>) => {
      const pkg = tx.plan_packages as { name?: string } | null | undefined
      const meta = tx.metadata as { planName?: string } | null | undefined
      return {
        id: String(tx.id),
        transactionId: String(tx.transactionId),
        amount: Number(tx.amount ?? 0),
        currency: String(tx.currency ?? 'USD'),
        status: String(tx.status ?? 'COMPLETED'),
        gateway: String(tx.gateway ?? 'MANUAL'),
        billingCycle: String(tx.billingCycle ?? 'monthly'),
        paymentMethod: (tx.paymentMethod as string | null) ?? null,
        createdAt: String(tx.createdAt),
        planPackageId: (tx.planPackageId as string | null) ?? null,
        planName: pkg?.name || meta?.planName || 'Subscription Plan',
      }
    })

    return { success: true, data: transactions }
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to fetch transactions',
    }
  }
}

/**
 * Cancel a completed paid purchase within 48 hours and revert to the default Free plan.
 */
export async function cancelPurchaseWithin48HoursAction(transactionId: string) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return { success: false, error: 'Unauthorized' }
    }

    const userId = session.user.id
    const { data: tx, error: fetchErr } = await supabaseAdmin
      .from('payment_transactions')
      .select('*')
      .eq('id', transactionId)
      .eq('userId', userId)
      .maybeSingle()

    if (fetchErr || !tx) {
      return { success: false, error: 'Transaction not found.' }
    }

    if (tx.status !== 'COMPLETED') {
      return { success: false, error: 'Only completed payments are eligible for a refund.' }
    }

    const existingMeta =
      typeof tx.metadata === 'object' && tx.metadata !== null
        ? (tx.metadata as Record<string, unknown>)
        : {}

    const verifiedPaidAmount = Number(tx.amount ?? 0)
    const recordedCharge =
      typeof existingMeta.amountCharged === 'number' ? Number(existingMeta.amountCharged) : verifiedPaidAmount

    if (verifiedPaidAmount <= 0 || Math.abs(verifiedPaidAmount - recordedCharge) > 0.01) {
      return {
        success: false,
        error: 'Payment verification failed: no valid paid amount found for this transaction.',
      }
    }

    const elapsedMs = Date.now() - new Date(tx.createdAt).getTime()
    const fortyEightHoursMs = 48 * 60 * 60 * 1000
    if (elapsedMs > fortyEightHoursMs) {
      return {
        success: false,
        error: 'The 48-hour refund window for this purchase has expired.',
      }
    }

    const now = new Date().toISOString()

    const { error: updateTxErr } = await supabaseAdmin
      .from('payment_transactions')
      .update({
        status: 'REFUNDED',
        metadata: {
          ...existingMeta,
          cancelledWithin48h: true,
          refundedAt: now,
          refundAmount: verifiedPaidAmount,
          refundCurrency: tx.currency || 'USD',
          refundStatus: 'PROCESSED',
          verifiedPaidAmount,
        },
        updatedAt: now,
      })
      .eq('id', tx.id)
      .eq('userId', userId)

    if (updateTxErr) throw new Error(updateTxErr.message)

    // Revert user subscription to default active Free plan
    let { data: defaultPlan } = await supabaseAdmin
      .from('plan_packages')
      .select('id')
      .eq('isDefault', true)
      .eq('isActive', true)
      .maybeSingle()

    if (!defaultPlan) {
      const { data: cheapestPlan } = await supabaseAdmin
        .from('plan_packages')
        .select('id')
        .eq('isActive', true)
        .order('priceMonthly', { ascending: true })
        .limit(1)
        .maybeSingle()
      defaultPlan = cheapestPlan
    }

    if (defaultPlan) {
      await supabaseAdmin
        .from('user_subscriptions')
        .update({
          planPackageId: defaultPlan.id,
          status: 'active',
          billingCycle: 'monthly',
          currentPeriodStart: now,
          currentPeriodEnd: null,
          cancelAtPeriodEnd: false,
          updatedAt: now,
        })
        .eq('userId', userId)
    }

    await supabaseAdmin.from('activity_logs').insert({
      id: crypto.randomUUID(),
      userId,
      type: 'PURCHASE_REFUNDED_48H',
      metadata: {
        transactionId: tx.transactionId,
        refundAmount: verifiedPaidAmount,
        currency: tx.currency || 'USD',
        refundedAt: now,
      },
      createdAt: now,
    })

    revalidatePath('/pricing')
    revalidatePath('/dashboard')
    revalidatePath('/templates')
    revalidatePath('/resumes')
    revalidatePath('/settings')

    return {
      success: true,
      refundAmount: verifiedPaidAmount,
      currency: String(tx.currency || 'USD'),
      transactionId: String(tx.transactionId),
    }
  } catch (error: unknown) {
    return {
      success: false,
      error: error instanceof Error ? error.message : 'Failed to cancel purchase',
    }
  }
}
