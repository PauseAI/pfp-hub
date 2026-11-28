import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Credit } from '@/components/materials/credit'
import { MaterialsMaker } from '@/components/materials/maker'
import { button, Crumb, PageHead } from '@/components/ui'
import { requireInHub } from '@/lib/session'

// The materials maker (README, Materials): flyers, posters, social posts, event covers and
// business cards in PFP's look, made in the browser, for everyone in the hub, under the tab
// Resources. Its way to the QR code generator stands beside its title.
export default async function MaterialsPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <Crumb href="/resources">Resources</Crumb>
      <PageHead
        eyebrow="Tool"
        title="Materials maker"
        action={
          <Link href="/resources/qr" className={button.secondary} data-testid="to-qr">
            QR code generator
          </Link>
        }
      />
      <MaterialsMaker />
      <Credit tool="materials maker" href="https://pauseai.info/tools/materials" />
    </HubFrame>
  )
}
