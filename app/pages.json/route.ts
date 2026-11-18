import { allAddresses } from '@/app/pages'

// What scripts/check.py walks and scripts/publish.sh waits for: every address of the
// prototype, and the build that is being served.
export const dynamic = 'force-static'

export function GET() {
  return Response.json({ build: process.env.BUILD_ID ?? 'dev', pages: allAddresses() })
}
