import { getFile } from '@/data/files'
import { currentPerson } from '@/lib/session'

// A file sent with a message (rule 70; data/files.ts), which a message's picture and card load:
// for whoever reads its message, and to anybody else not found, as an id nobody has. Below
// /api, where proxy.ts does not run. A picture that a message shows opens in the browser, any
// other file downloads, under its name; whatever opens it, it runs nothing and loads nothing
// (`sandbox`), and no browser takes it for another type than the one it is served as: an HTML
// or SVG file is a download like any other. Its bytes come from the store as they are read.
// It never changes, so the browser keeps it, for its own person alone (`private`).

export const dynamic = 'force-dynamic'

export async function GET(_: Request, { params }: RouteContext<'/api/files/[id]'>) {
  const person = await currentPerson()
  const file = person && (await getFile(person, (await params).id))
  if (!file) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return new Response(file.body, {
    headers: {
      'Content-Type': file.type ?? 'application/octet-stream',
      'Content-Length': String(file.size),
      'Content-Disposition': `${file.type ? 'inline' : 'attachment'}; ${dispositionName(file.name)}`,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}

/**
 * A name as `Content-Disposition` says it (RFC 6266): in ASCII for whatever reads no more, and
 * whole in UTF-8 (RFC 8187).
 */
function dispositionName(name: string): string {
  const ascii = name.replace(/[^\x20-\x7e]|["\\%]/g, '_')
  const utf8 = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  )
  return `filename="${ascii}"; filename*=UTF-8''${utf8}`
}
