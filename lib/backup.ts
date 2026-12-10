import { timingSafeEqual } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'
import { b2Authorize, b2BucketId, b2Call, b2Upload, type B2Auth, type B2Config } from './b2'

/**
 * The hourly backup (Spec 1), after Catalyse's `jobs/backup.ts`: `pg_dump` of the database,
 * uploaded to a B2 bucket, and every dump there older than RETENTION_DAYS deleted, so that a
 * person deleted from the hub is gone from the backups within that time (privacy page).
 * Without the three B2 variables it only dumps, which proves that `pg_dump` works.
 */
export const RETENTION_DAYS = 30
const PREFIX = 'backups/'

/** Bearer CRON_SECRET, compared in constant time; false while no secret is set. */
export function cronAuthorized(authorization: string | null): boolean {
  const secret = process.env.CRON_SECRET
  if (!secret || !authorization) return false
  const a = Buffer.from(authorization)
  const b = Buffer.from(`Bearer ${secret}`)
  return a.length === b.length && timingSafeEqual(a, b)
}

export type BackupResult = { dumpKb: number; uploaded: string | null; expired: number }

export async function runBackup(): Promise<BackupResult> {
  const dir = await mkdtemp(join(tmpdir(), 'pfp-hub-backup-'))
  try {
    const name = `pfp-hub-${new Date().toISOString().slice(0, 19).replace(/:/g, '')}.dump`
    const file = join(dir, name)
    // Custom format: compressed, restores selectively with pg_restore. Prisma's own URL
    // parameters (`schema`, …) are unknown to libpq.
    const url = new URL(process.env.DATABASE_URL ?? '')
    url.searchParams.delete('schema')
    await promisify(execFile)('pg_dump', [
      '--format=custom',
      '--no-owner',
      '--no-privileges',
      '--file',
      file,
      url.toString(),
    ])
    const data = await readFile(file)
    const dumpKb = Math.round(data.length / 1024)
    const b2 = b2Config()
    if (!b2) {
      console.log(`[backup] dumped ${dumpKb} KB; B2 is not configured, nothing uploaded`)
      return { dumpKb, uploaded: null, expired: 0 }
    }
    const auth = await b2Authorize(b2)
    const bucketId = await b2BucketId(auth, b2.bucket)
    await b2Upload(auth, bucketId, PREFIX + name, data)
    const expired = await b2Expire(auth, bucketId)
    console.log(`[backup] uploaded ${PREFIX + name} (${dumpKb} KB); ${expired} expired`)
    return { dumpKb, uploaded: PREFIX + name, expired }
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
}

// ── B2's native API (lib/b2.ts) ───────────────────────────────────────────────────────────

function b2Config(): B2Config | null {
  const { B2_KEY_ID: keyId, B2_APP_KEY: appKey, B2_BUCKET: bucket } = process.env
  return keyId && appKey && bucket ? { keyId, appKey, bucket } : null
}

/** Deletes every version under PREFIX older than RETENTION_DAYS; returns how many. */
async function b2Expire(auth: B2Auth, bucketId: string): Promise<number> {
  const cutoff = Date.now() - RETENTION_DAYS * 24 * 60 * 60 * 1000
  let expired = 0
  let next: { startFileName?: string; startFileId?: string } = {}
  for (;;) {
    const page = await b2Call<{
      files: { fileId: string; fileName: string; uploadTimestamp: number }[]
      nextFileName: string | null
      nextFileId: string | null
    }>(auth, 'b2_list_file_versions', { bucketId, prefix: PREFIX, maxFileCount: 1000, ...next })
    for (const f of page.files) {
      if (f.uploadTimestamp >= cutoff) continue
      await b2Call(auth, 'b2_delete_file_version', { fileId: f.fileId, fileName: f.fileName })
      expired++
    }
    if (!page.nextFileName) return expired
    next = { startFileName: page.nextFileName, startFileId: page.nextFileId ?? undefined }
  }
}
