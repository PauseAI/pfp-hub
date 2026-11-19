import { redirect } from 'next/navigation'
import { requireInHub } from '@/lib/session'

// `/` opens Projects (the project ",create hub v2", Spec 21), for whoever is in the hub;
// everybody else is sent to their way in (`requireInHub`).
export default async function HomePage() {
  await requireInHub()
  redirect('/projects')
}
