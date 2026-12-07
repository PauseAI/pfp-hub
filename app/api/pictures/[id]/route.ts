import { getPicture } from '@/data/pictures'
import { currentPerson } from '@/lib/session'

// A picture in a text (rule 68; data/pictures.ts), which an `<img>` of components/markdown.tsx
// loads: for whoever is in the hub, and to anybody else not found, as an id nobody has. Below
// /api, where proxy.ts does not run: a picture is no page one opened, nor one to lead back to.
// It never changes, so the browser keeps it, for its own person alone (`private`); and whatever
// opens it, it is a picture and nothing else: no sniffing of another type, and opened by itself
// it runs nothing and loads nothing.

export const dynamic = 'force-dynamic'

export async function GET(_: Request, { params }: RouteContext<'/api/pictures/[id]'>) {
  const person = await currentPerson()
  const picture = person && (await getPicture(person, (await params).id))
  if (!picture) return new Response(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  return new Response(picture.bytes, {
    headers: {
      'Content-Type': picture.type,
      'Cache-Control': 'private, max-age=31536000, immutable',
      'X-Content-Type-Options': 'nosniff',
      'Content-Security-Policy': "default-src 'none'; sandbox",
    },
  })
}
