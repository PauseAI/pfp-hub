import { afterEach, describe, expect, it, vi } from 'vitest'
import { b2Upload, UPLOAD_ATTEMPTS, type B2Auth } from './b2'

describe('b2Upload', () => {
  const auth: B2Auth = { authorizationToken: 'auth', apiUrl: 'https://api.b2.test', accountId: 'a' }

  /** B2: each upload URL it hands out is a new one; the uploads answer `statuses` in turn, then 200. */
  function fakeB2(statuses: number[]): string[] {
    const uploads: string[] = []
    vi.stubGlobal('fetch', async (url: string) => {
      if (url === `${auth.apiUrl}/b2api/v2/b2_get_upload_url`) {
        const uploadUrl = `https://pod${uploads.length + 1}.b2.test/upload`
        return Response.json({ uploadUrl, authorizationToken: 'upload' })
      }
      uploads.push(url)
      const status = statuses[uploads.length - 1] ?? 200
      return Response.json(
        status === 200 ? { fileId: 'its-id' } : { message: 'no tomes available' },
        { status },
      )
    })
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.useFakeTimers()
    return uploads
  }

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('tries again with a new upload URL when B2 answers 503', async () => {
    const uploads = fakeB2([503])
    const upload = b2Upload(auth, 'bucket', 'backups/x.dump', Buffer.from('dump'))
    await vi.runAllTimersAsync()
    await expect(upload).resolves.toBe('its-id')
    expect(uploads).toEqual(['https://pod1.b2.test/upload', 'https://pod2.b2.test/upload'])
  })

  it(`gives up after ${UPLOAD_ATTEMPTS} attempts`, async () => {
    const uploads = fakeB2(Array(UPLOAD_ATTEMPTS).fill(503))
    const upload = expect(b2Upload(auth, 'bucket', 'backups/x.dump', Buffer.from('dump'))).rejects
    const failed = upload.toThrow('B2 b2_upload_file: 503')
    await vi.runAllTimersAsync()
    await failed
    expect(uploads).toHaveLength(UPLOAD_ATTEMPTS)
  })
})
