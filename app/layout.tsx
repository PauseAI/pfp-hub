import type { Metadata } from 'next'
import localFont from 'next/font/local'
import './globals.css'

// The website's two typefaces (peopleforapause.org), under the Open Font License (app/fonts/).
const grotesk = localFont({
  src: './fonts/schibsted-grotesk.woff2',
  weight: '400 900',
  variable: '--font-grotesk',
})
const sourceSerif = localFont({
  src: './fonts/source-serif-4.woff2',
  weight: '200 900',
  variable: '--font-source-serif',
})

export const metadata: Metadata = {
  title: 'Volunteer hub · People for a Pause',
  // Everything here is behind sign-in.
  robots: { index: false, follow: false },
}

// Every page is one person's view of the database: rendered per request, never at build time.
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${grotesk.variable} ${sourceSerif.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
