import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Credit } from '@/components/materials/credit'
import { MaterialsMaker } from '@/components/materials/maker'
import { Crumb, quietAction } from '@/components/ui'
import { requireInHub } from '@/lib/session'

// The materials maker (README, Materials): flyers, posters, social posts, event covers and
// business cards in PFP's look, made in the browser, for everyone in the hub, under the tab
// Resources. Its way to the QR code generator stands across from the way back,
// quiet; the page's head, with its main download, is the maker's (components/materials/maker.tsx).
export default async function MaterialsPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <Crumb
        href="/resources"
        aside={
          <Link href="/resources/qr" className={quietAction} data-testid="to-qr">
            QR code generator
          </Link>
        }
      >
        Resources
      </Crumb>
      <MaterialsMaker />
      <Credit tool="materials maker" href="https://pauseai.info/tools/materials" />
    </HubFrame>
  )
}
