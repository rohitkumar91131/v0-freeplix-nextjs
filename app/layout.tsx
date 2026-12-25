import type { Metadata } from 'next'
import { getServerSession } from 'next-auth'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import AppProviders from '@/components/app-providers'
import RouteMetadata from '@/components/route-metadata'
import { authOptions } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'FreePlix',
  description: 'Browse movies and TV shows with FreePlix.',
  icons: {
    icon: [
      {
        url: '/icon-light-32x32.png',
        media: '(prefers-color-scheme: light)',
      },
      {
        url: '/icon-dark-32x32.png',
        media: '(prefers-color-scheme: dark)',
      },
      {
        url: '/icon.svg',
        type: 'image/svg+xml',
      },
    ],
    apple: '/apple-icon.png',
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  let session = null
  try {
    session = await getServerSession(authOptions)
  } catch {
    session = null
  }

  return (
    <html lang="en" className="dark">
      <head>
        {/* Load Inter from Google Fonts for Apple-style typography */}
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@300;400;500;600;700;800;900&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans antialiased">
        <AppProviders session={session}>{children}</AppProviders>
        <RouteMetadata />
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
