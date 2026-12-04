import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { currentPerson } from '@/lib/session'

// An address the hub has nothing at: a stream, group, vacancy, step or person that does not
// exist, or that this person may not see.
export default async function NotFound() {
  return (
    <HubFrame person={await currentPerson()}>
      <Crumb href="/">Projects</Crumb>
      <PageHead title="Page not found" />
    </HubFrame>
  )
}
