import type { Metadata } from 'next'
import './globals.css'

export const metadata: Metadata = {
  title: 'People for a Pause',
  // Everything here is behind sign-in.
  robots: { index: false, follow: false },
}

// Every page is one person's view of the database: rendered per request, never at build time.
export const dynamic = 'force-dynamic'

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html lang="en">
      <body className="font-sans antialiased">{children}</body>
    </html>
  )
}
