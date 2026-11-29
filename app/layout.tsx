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
  title: 'Messages in the hub (prototype) · People for a Pause',
  // A prototype with invented people: no search engine lists it.
  robots: { index: false, follow: false },
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en" className={`${grotesk.variable} ${sourceSerif.variable}`}>
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
