import type { Metadata } from 'next'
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

// Apply an explicit override before first paint. System mode needs no class.
const initializeTheme = `try {
  const theme = localStorage.getItem('lexifix-theme')
  if (theme === 'dark' || theme === 'light') document.documentElement.classList.add(theme)
} catch {}`

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" suppressHydrationWarning className={`${geist.variable} ${newsreader.variable} bg-background`}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
      </head>
      <body className="font-sans antialiased">
        {children}
        <Analytics />
      </body>
    </html>
  )
}
