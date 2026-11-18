import { createHash, timingSafeEqual } from 'node:crypto'
import { execFile } from 'node:child_process'
import { mkdtemp, readFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { promisify } from 'node:util'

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

// ── B2's native API ──────────────────────────────────────────────────────────────────────

type B2Config = { keyId: string; appKey: string; bucket: string }
export type B2Auth = { authorizationToken: string; apiUrl: string; accountId: string }

function b2Config(): B2Config | null {
  const { B2_KEY_ID: keyId, B2_APP_KEY: appKey, B2_BUCKET: bucket } = process.env
  return keyId && appKey && bucket ? { keyId, appKey, bucket } : null
}

async function b2Call<T>(auth: B2Auth, call: string, body: object): Promise<T> {
  const res = await fetch(`${auth.apiUrl}/b2api/v2/${call}`, {
    method: 'POST',
    headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new Error(`B2 ${call}: ${res.status} ${await res.text()}`)
  return res.json() as Promise<T>
}

async function b2Authorize({ keyId, appKey }: B2Config): Promise<B2Auth> {
  const res = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${appKey}`).toString('base64')}` },
  })
  if (!res.ok) throw new Error(`B2 b2_authorize_account: ${res.status} ${await res.text()}`)
  return res.json() as Promise<B2Auth>
}

async function b2BucketId(auth: B2Auth, bucketName: string): Promise<string> {
  const { buckets } = await b2Call<{ buckets: { bucketId: string }[] }>(auth, 'b2_list_buckets', {
    accountId: auth.accountId,
    bucketName,
  })
  if (!buckets.length) throw new Error(`B2 bucket ${bucketName} not found`)
  return buckets[0].bucketId
}

export const UPLOAD_ATTEMPTS = 5

/**
 * B2 now and then answers an upload with 503 ("no tomes available": the storage behind that
 * upload URL is full or busy; it failed the backup of 2026-11-18, 07:00 UTC) and wants a new
 * upload URL and another try. Every failure is tried again so, up to UPLOAD_ATTEMPTS times,
 * a second longer apart each time.
 */
export async function b2Upload(auth: B2Auth, bucketId: string, fileName: string, data: Buffer) {
  const sha1 = createHash('sha1').update(data).digest('hex')
  for (let attempt = 1; ; attempt++) {
    try {
      const { uploadUrl, authorizationToken } = await b2Call<{
        uploadUrl: string
        authorizationToken: string
      }>(auth, 'b2_get_upload_url', { bucketId })
      const res = await fetch(uploadUrl, {
        method: 'POST',
        headers: {
          Authorization: authorizationToken,
          'X-Bz-File-Name': fileName,
          'Content-Type': 'application/octet-stream',
          'X-Bz-Content-Sha1': sha1,
        },
        body: new Uint8Array(data),
      })
      if (res.ok) return
      throw new Error(`B2 b2_upload_file: ${res.status} ${await res.text()}`)
    } catch (error) {
      if (attempt >= UPLOAD_ATTEMPTS) throw error
      console.warn(`[backup] upload, attempt ${attempt} of ${UPLOAD_ATTEMPTS}, failed:`, error)
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000))
    }
  }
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
