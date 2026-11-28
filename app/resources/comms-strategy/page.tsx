import { FileFrame } from '@/components/file-frame'
import { HubFrame } from '@/components/hub-frame'
import { requireInHub } from '@/lib/session'

// The comms strategy (README, People and Resources, 7): Matilda's page of how our comms trace
// back to the theory of change, for everyone in the hub, as Resources is, in the hub's frame
// under the tab Resources. The page frames her file, which the route `file` beside it serves.
export default async function CommsStrategyPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <FileFrame src="/resources/comms-strategy/file" title="Comms strategy" />
    </HubFrame>
  )
}
