import { createHash } from 'node:crypto'

// Backblaze B2's native API (https://www.backblaze.com/apidocs), with `fetch` alone: the hourly
// backup's dumps (lib/backup.ts) and the files sent in messages (lib/file-store.ts), each in a
// bucket of its own with a key that reaches that bucket alone.

export type B2Config = { keyId: string; appKey: string; bucket: string }

/**
 * What `b2_authorize_account` answers, as far as the hub uses it; `allowed.bucketId` where the
 * key reaches one bucket alone.
 */
export type B2Auth = {
  authorizationToken: string
  apiUrl: string
  accountId: string
  downloadUrl?: string
  allowed?: { bucketId?: string | null }
}

export async function b2Call<T>(auth: B2Auth, call: string, body: object): Promise<T> {
  const res = await fetch(`${auth.apiUrl}/b2api/v2/${call}`, {
    method: 'POST',
    headers: { Authorization: auth.authorizationToken, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  if (!res.ok) throw new B2Error(call, res.status, await res.text())
  return res.json() as Promise<T>
}

/** What B2 answered that was no success: its status and its body. */
export class B2Error extends Error {
  constructor(
    call: string,
    readonly status: number,
    readonly body: string,
  ) {
    super(`B2 ${call}: ${status} ${body}`)
  }
}

export async function b2Authorize({ keyId, appKey }: B2Config): Promise<B2Auth> {
  const res = await fetch('https://api.backblazeb2.com/b2api/v2/b2_authorize_account', {
    headers: { Authorization: `Basic ${Buffer.from(`${keyId}:${appKey}`).toString('base64')}` },
  })
  if (!res.ok) throw new B2Error('b2_authorize_account', res.status, await res.text())
  return res.json() as Promise<B2Auth>
}

/** The id of the bucket of this name: the key's own where it reaches one bucket alone. */
export async function b2BucketId(auth: B2Auth, bucketName: string): Promise<string> {
  if (auth.allowed?.bucketId) return auth.allowed.bucketId
  const { buckets } = await b2Call<{ buckets: { bucketId: string }[] }>(auth, 'b2_list_buckets', {
    accountId: auth.accountId,
    bucketName,
  })
  if (!buckets.length) throw new Error(`B2 bucket ${bucketName} not found`)
  return buckets[0].bucketId
}

export const UPLOAD_ATTEMPTS = 5

/**
 * Uploads `data` to the bucket as `fileName`, and returns B2's id of it, which deleting it
 * names. B2 now and then answers an upload with 503 ("no tomes available": the storage behind
 * that upload URL is full or busy; it failed the backup of 2026-11-18, 07:00 UTC) and wants a
 * new upload URL and another try. Every failure is tried again so, up to UPLOAD_ATTEMPTS
 * times, a second longer apart each time.
 */
export async function b2Upload(
  auth: B2Auth,
  bucketId: string,
  fileName: string,
  data: Uint8Array,
  contentType = 'application/octet-stream',
): Promise<string> {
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
          'X-Bz-File-Name': encodeURIComponent(fileName).replace(/%2F/g, '/'),
          'Content-Type': contentType,
          'X-Bz-Content-Sha1': sha1,
        },
        body: new Uint8Array(data),
      })
      if (res.ok) return ((await res.json()) as { fileId: string }).fileId
      throw new B2Error('b2_upload_file', res.status, await res.text())
    } catch (error) {
      if (attempt >= UPLOAD_ATTEMPTS) throw error
      console.warn(`[b2] upload, attempt ${attempt} of ${UPLOAD_ATTEMPTS}, failed:`, error)
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000))
    }
  }
}
