import type { Metadata, Viewport } from 'next'
import { Geist, Newsreader } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'

const geist = Geist({ subsets: ['latin'], variable: '--font-body' })
const newsreader = Newsreader({ subsets: ['latin'], variable: '--font-display' })

export const metadata: Metadata = {
  title: 'LexiFix',
  icons: { icon: '/lexifix-mark.svg' },
  description:
    'Find spelling, punctuation, abbreviation, number, and proper-noun inconsistencies across a manuscript, then review each one before exporting.',
}

export const viewport: Viewport = {
  themeColor: '#fbfaf7',
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${newsreader.variable} bg-background`}>
      <body className="font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
