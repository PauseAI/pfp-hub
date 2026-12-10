import { permanentRedirect } from 'next/navigation'
import { taskFormPath } from '@/lib/links'
import { requireInHub } from '@/lib/session'

// A quest's step's form in Manage, until 2026-12-10, when steps became tasks for everyone with
// the same ids (the vault's item "consider revamping projects so it's not project level quest
// vs collab but task level"): a link to it leads to the task's form for good.
export default async function StepFormPage({
  params,
  searchParams,
}: PageProps<'/manage/[slug]/step'>) {
  await requireInHub()
  const { slug } = await params
  const { id, from } = await searchParams
  permanentRedirect(
    taskFormPath({ slug }, typeof id === 'string' ? id : undefined, from === 'page'),
  )
}
