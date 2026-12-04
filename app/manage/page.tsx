import { redirect } from 'next/navigation'
import { readKind } from '@/lib/manage'
import { requireInHub } from '@/lib/session'

// The address of "Advanced" and of an admin's form of a new team until 2026-12-04: it leads on
// to where they are now, /advanced and /teams/new?kind=, so that links and bookmarks of before
// still work. The groups' Manage pages stay below it (/manage/<slug>).
export default async function ManagePage({ searchParams }: PageProps<'/manage'>) {
  await requireInHub()
  const kind = readKind((await searchParams).kind)
  redirect(kind ? `/teams/new?kind=${kind}` : '/advanced')
}
