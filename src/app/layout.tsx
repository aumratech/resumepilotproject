import type { Metadata, Viewport } from 'next'
import { Inter, Outfit } from 'next/font/google'
import './globals.css'
import { Providers } from '@/components/providers'
import { PwaRegister } from '@/components/pwa-register'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const outfit = Outfit({
  subsets: ['latin'],
  variable: '--font-outfit',
  display: 'swap',
})

export const viewport: Viewport = {
  themeColor: '#0F172A',
  width: 'device-width',
  initialScale: 1,
}

export const metadata: Metadata = {
  title: {
    default: 'PadiCV — AI-Powered Resume Builder',
    template: '%s | PadiCV',
  },
  applicationName: 'PadiCV',
  appleWebApp: {
    capable: true,
    statusBarStyle: 'black-translucent',
    title: 'PadiCV',
  },
  description:
    'Build ATS-optimized resumes with AI. PadiCV analyzes job descriptions, matches your profile, and generates professional resumes in seconds.',
  keywords: [
    'PadiCV',
    'AI resume builder',
    'ATS resume',
    'resume generator',
    'job application',
    'career',
    'resume optimization',
  ],
  authors: [{ name: 'PadiCV by Aumra Corp' }],
  creator: 'PadiCV by Aumra Corp',
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: process.env.NEXT_PUBLIC_APP_URL,
    siteName: 'PadiCV',
    title: 'PadiCV — AI-Powered Resume Builder',
    description:
      'Build ATS-optimized resumes with AI. Analyze JDs, match skills, generate resumes in seconds.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'PadiCV — AI-Powered Resume Builder',
    description: 'Build ATS-optimized resumes with AI.',
  },
  robots: {
    index: true,
    follow: true,
  },
}

import { NavigationProgress } from '@/components/layout/navigation-progress'
import { Suspense } from 'react'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={`${inter.variable} ${outfit.variable} font-sans antialiased`}>
        <Providers>
          <PwaRegister />
          <Suspense fallback={null}>
            <NavigationProgress />
          </Suspense>
          {children}
        </Providers>
      </body>
    </html>
  )
}
