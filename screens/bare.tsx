import { HubFrame, type Tab } from '@/components/hub-frame'
import { PageHead } from '@/components/ui'
import type { View } from '@/world'

/** A page that is not built yet: its place in the frame, and its title. */
export function BarePage({ view, tab, title }: { view: View; tab?: Tab; title: string }) {
  return (
    <HubFrame view={view} tab={tab} wide>
      <PageHead eyebrow="Not built yet" title={title} />
    </HubFrame>
  )
}
