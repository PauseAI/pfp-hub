import { HubFrame } from '@/components/hub-frame'
import { Credit } from '@/components/materials/credit'
import { MaterialsMaker } from '@/components/materials/maker'
import { Crumb } from '@/components/crumb'
import { requireInHub } from '@/lib/session'

// The materials maker (README, Materials): flyers, posters, social posts, event covers and
// business cards in PFP's look, made in the browser, for everyone in the hub, under the tab
// Resources, reached from its card in Resources' Tools; the page's head, with its main download, is the maker's
// (components/materials/maker.tsx).
export default async function MaterialsPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <Crumb href="/resources">Resources</Crumb>
      <MaterialsMaker />
      <Credit tool="materials maker" href="https://pauseai.info/tools/materials" />
    </HubFrame>
  )
}
