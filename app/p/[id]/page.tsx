import { permanentRedirect } from 'next/navigation'

// A profile's address of before v2: the page is at P's address now, /people/<id> (the project
// ",create hub v2", Spec 21).
export default async function OldProfilePage({ params }: PageProps<'/p/[id]'>) {
  permanentRedirect(`/people/${encodeURIComponent((await params).id)}`)
}
