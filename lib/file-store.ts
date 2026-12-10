import { mkdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  b2Authorize,
  b2BucketId,
  b2Call,
  B2Error,
  b2Upload,
  type B2Auth,
  type B2Config,
} from './b2'
import { env } from './env'

// Where the bytes of the files sent in messages are (rule 70; data/files.ts; the vault's item
// "let people send files in the hub's messages", Files 8): in production B2's bucket
// `B2_FILES_BUCKET` (private, in PFP's own Backblaze account, EU Central), which the hub alone
// reaches, with a key for that bucket alone; on a hub at localhost without it (`npm run local`,
// the walkthrough, the smoke test), a folder of this machine; in the tests, what they set. A hub
// elsewhere without the bucket has none: nobody attaches a file there, and none opens.

/** What keeps the bytes of a file, by its id; `ref` is what the store calls them besides. */
export type FileStore = {
  /** Stores them, and returns their `ref`. */
  put(id: string, bytes: Uint8Array, type: string): Promise<string>
  /** Their bytes as they are read; null where the store has none. */
  get(id: string, ref: string): Promise<ReadableStream<Uint8Array> | null>
  /** Deletes them for good; nothing where they are gone already. */
  remove(id: string, ref: string): Promise<void>
}

const globalForStore = globalThis as unknown as { fileStore?: FileStore | null }

/** For the tests: the store from now on (test/file-store.ts), or none. */
export function setFileStore(store: FileStore | null): void {
  globalForStore.fileStore = store
}

/** The store, or none where files are off. */
export function fileStore(): FileStore | null {
  if (globalForStore.fileStore !== undefined) return globalForStore.fileStore
  const b2 = filesBucket()
  const store = b2 ? b2Store(b2) : atLocalhost() ? folderStore() : null
  globalForStore.fileStore = store
  return store
}

/** Whether files are on: whether a message's box attaches one (rule 70). */
export function filesOn(): boolean {
  return fileStore() !== null
}

/** The bucket of the files, by its three variables (README, Environment). */
function filesBucket(): B2Config | null {
  const { B2_FILES_KEY_ID: keyId, B2_FILES_APP_KEY: appKey, B2_FILES_BUCKET: bucket } = process.env
  return keyId && appKey && bucket ? { keyId, appKey, bucket } : null
}

/** Whether the hub is this machine's (`BETTER_AUTH_URL`), as lib/local-sign-in.ts asks it. */
function atLocalhost(): boolean {
  try {
    const { hostname } = new URL(env.BETTER_AUTH_URL)
    return hostname === 'localhost' || hostname === '127.0.0.1'
  } catch {
    return false
  }
}

/**
 * The bucket in B2. The key's authorization lasts 24 hours: it is kept and made anew once B2
 * answers 401. A file is read by its B2 id and deleted as that version, so that nothing of it
 * stays in the bucket (B2 keeps a file's older versions, and a hidden one, until they are
 * deleted).
 */
function b2Store(config: B2Config): FileStore {
  let held: Promise<{ auth: B2Auth; bucketId: string }> | null = null
  const authorized = (anew = false) => {
    if (anew || !held) {
      held = b2Authorize(config).then(async (auth) => ({
        auth,
        bucketId: await b2BucketId(auth, config.bucket),
      }))
      held.catch(() => (held = null))
    }
    return held
  }
  async function withAuth<T>(act: (auth: B2Auth, bucketId: string) => Promise<T>): Promise<T> {
    const { auth, bucketId } = await authorized()
    try {
      return await act(auth, bucketId)
    } catch (error) {
      if (!(error instanceof B2Error) || error.status !== 401) throw error
      const fresh = await authorized(true)
      return act(fresh.auth, fresh.bucketId)
    }
  }
  return {
    put: (id, bytes, type) =>
      withAuth((auth, bucketId) => b2Upload(auth, bucketId, id, bytes, type)),
    get: (_, ref) =>
      withAuth(async (auth) => {
        const res = await fetch(
          `${auth.downloadUrl}/b2api/v2/b2_download_file_by_id?fileId=${encodeURIComponent(ref)}`,
          { headers: { Authorization: auth.authorizationToken } },
        )
        // No such file (404), or no such id (400).
        if (res.status === 404 || res.status === 400) return null
        if (!res.ok || !res.body) throw new B2Error('b2_download_file_by_id', res.status, '')
        return res.body
      }),
    remove: (id, ref) =>
      withAuth(async (auth) => {
        try {
          await b2Call(auth, 'b2_delete_file_version', { fileName: id, fileId: ref })
        } catch (error) {
          // Gone already: what deleting it wanted.
          if (error instanceof B2Error && (error.status === 404 || error.status === 400)) return
          throw error
        }
      }),
  }
}

/** A folder of this machine, which every local stack shares: ids are random. */
function folderStore(): FileStore {
  const folder = join(tmpdir(), 'pfp-hub-files')
  const at = (id: string) => join(folder, id.replace(/[^\w-]/g, ''))
  return {
    async put(id, bytes) {
      await mkdir(folder, { recursive: true })
      await writeFile(at(id), bytes)
      return id
    },
    async get(id) {
      const bytes = await readFile(at(id)).catch(() => null)
      return bytes && new Blob([new Uint8Array(bytes)]).stream()
    },
    async remove(id) {
      await rm(at(id), { force: true })
    },
  }
}
