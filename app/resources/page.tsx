import { HubFrame } from '@/components/hub-frame'
import { PageHead } from '@/components/ui'
import { requireInHub } from '@/lib/session'

// The tab Resources (the project ",create hub v2", Spec 21): its address and its place in the
// frame. The page itself comes with a later item of that project.
export default async function ResourcesPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources">
      <PageHead title="Resources" />
    </HubFrame>
  )
}
