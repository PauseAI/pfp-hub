import type { NextConfig } from 'next'

const securityHeaders = [
  { key: 'X-Content-Type-Options', value: 'nosniff' },
  { key: 'X-Frame-Options', value: 'DENY' },
  // Sign-in links carry their token in the query: never send a path to another origin.
  { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
  { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
]

// The commit Railway builds and runs. Absent in development, where the key itself has to be
// absent too: `deploymentId: undefined` makes the dev server reload the page without end.
const commit = process.env.RAILWAY_GIT_COMMIT_SHA

const nextConfig: NextConfig = {
  // Ties each page to the deploy it was built from: a page that navigates into a newer
  // deploy reloads instead of running against code it was not built with.
  ...(commit ? { deploymentId: commit } : {}),
  poweredByHeader: false,
  // Next's badge in a corner of every page in development: it would be in every screenshot.
  devIndicators: false,
  async headers() {
    return [{ source: '/:path*', headers: securityHeaders }]
  },
  // What was a stream before v2 is a project, and its old address leads to its new page (the
  // project ",create hub v2", Spec 13.6): links in emails and in the texts of steps still work.
  async redirects() {
    return [
      { source: '/s/:slug', destination: '/projects/:slug', permanent: true },
      { source: '/s/:slug/:step', destination: '/projects/:slug/:step', permanent: true },
      { source: '/streams', destination: '/projects/browse', permanent: true },
      { source: '/past', destination: '/projects/past', permanent: true },
    ]
  },
}

export default nextConfig
