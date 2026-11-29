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
    return [
      { source: '/:path*', headers: securityHeaders },
      // The comms strategy's file, which its page frames (`FILE_PAGES` in lib/csp.ts; README,
      // Content security policy, 5): a page of the hub may frame it, and nothing else.
      {
        source: '/resources/comms-strategy/file',
        headers: [{ key: 'X-Frame-Options', value: 'SAMEORIGIN' }],
      },
    ]
  },
  // What was a stream before v2 is a project, and a local group a team: its old address leads
  // to its new page (the project ",create hub v2", Spec 13.6), so that links in emails and in
  // the texts of steps still work. Of the vacancies only "Start a local group" has a page,
  // the application to lead a local group; their list is gone (Spec 13.4).
  async redirects() {
    return [
      { source: '/s/:slug', destination: '/projects/:slug', permanent: true },
      { source: '/s/:slug/:step', destination: '/projects/:slug/:step', permanent: true },
      { source: '/streams', destination: '/projects/browse', permanent: true },
      { source: '/past', destination: '/projects/past', permanent: true },
      { source: '/g/:slug', destination: '/teams/:slug', permanent: true },
      { source: '/groups', destination: '/teams/local', permanent: true },
      { source: '/v/start-a-local-group', destination: '/teams/lead', permanent: true },
      { source: '/vacancies', destination: '/teams', permanent: true },
      // The onboarding of before v2: its questions are the application's now.
      { source: '/welcome', destination: '/apply', permanent: true },
      // The map stands where People stood (the vault's task "add a events and groups map", Spec,
      // Tabs and pages, 1): its panel lists the people, with People's two filters, which the
      // query carries over. PROTOTYPE: temporary, and app/people/page.tsx still lies behind it,
      // unreachable; the real page removes that and makes this permanent.
      { source: '/people', destination: '/map', permanent: false },
    ]
  },
}

export default nextConfig
