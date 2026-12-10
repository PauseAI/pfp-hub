import { addFile } from '@/data/files'
import { readBody } from '@/lib/body'
import { FILE_MAX } from '@/lib/files'
import { currentPerson } from '@/lib/session'

// Uploads a file to send with a message (rule 70; data/files.ts), as soon as the box's "Attach a
// file" picked it (components/messages/attach.tsx): its bytes are the request's body, its name
// and of a picture its size in pixels are headers, so that no address and no log has its name.
// A route and no action, as an action takes 1 MiB at most and a file 25 MB. Below /api, where
// proxy.ts does not run. Only the hub's own pages send it: a browser says so (`Sec-Fetch-Site`),
// and another site's script could not send its headers without the hub's leave, which it never
// gives. It answers the file as the box shows it, or why it was not stored: `large`, `kind`,
// `day`, and `off` for whoever may not upload (no messaging, files off).

export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const site = request.headers.get('sec-fetch-site')
  const named = request.headers.get('x-file-name')
  const person = await currentPerson()
  if (!person || named === null || (site !== null && site !== 'same-origin')) {
    return Response.json({ refused: 'off' }, { status: 403 })
  }
  const bytes = await readBody(request, FILE_MAX)
  if (!bytes) return Response.json({ refused: 'large' }, { status: 413 })
  const pixels = (header: string) => Number(request.headers.get(header) ?? NaN)
  let name = named
  try {
    name = decodeURIComponent(named)
  } catch {
    // A name that is no encoding of one stays as it came.
  }
  const added = await addFile(person, {
    name,
    bytes: new Uint8Array(bytes),
    width: pixels('x-file-width'),
    height: pixels('x-file-height'),
  })
  if (added === null) return Response.json({ refused: 'off' }, { status: 403 })
  if (typeof added === 'string') return Response.json({ refused: added }, { status: 422 })
  return Response.json(added)
}
