import { pingDatabase } from '@/data/health'
import { env } from '@/lib/env'

export const dynamic = 'force-dynamic'

/** Railway's health check, and how a deploy is told apart: `commit` is what the image was built from. */
export async function GET() {
  await pingDatabase()
  return Response.json({ ok: true, commit: env.commit })
}
