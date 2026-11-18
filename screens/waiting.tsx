import { HubFrame } from '@/components/hub-frame'
import { Out } from '@/components/mock'
import { button, PageHead } from '@/components/ui'
import type { View } from '@/world'

/** After Apply, until the answer: nothing of the hub is open yet. */
export function WaitingPage({ view }: { view: View }) {
  return (
    <HubFrame view={view}>
      <PageHead eyebrow="Volunteer hub" title="Your application is in" />
      <p className="text-lg" data-testid="waiting-status">
        We’ll email you our answer, usually within a day.
      </p>
      <p className="mt-6">
        <Out className={button.primary} solid testId="events-link">
          See our events
        </Out>
      </p>
    </HubFrame>
  )
}
