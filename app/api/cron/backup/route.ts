import { cronAuthorized, runBackup } from '@/lib/backup'

export const dynamic = 'force-dynamic'

/** The nightly backup: Railway's cron service `backup` posts here with Bearer CRON_SECRET. */
export async function POST(request: Request) {
  if (!cronAuthorized(request.headers.get('authorization'))) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 })
  }
  try {
    return Response.json({ ok: true, ...(await runBackup()) })
  } catch (error) {
    console.error('[backup] failed:', error)
    return Response.json({ ok: false }, { status: 500 })
  }
}
