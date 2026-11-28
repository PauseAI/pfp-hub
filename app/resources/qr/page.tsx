import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Credit } from '@/components/materials/credit'
import { QrMaker } from '@/components/materials/qr-maker'
import { Crumb, PageHead, quietAction } from '@/components/ui'
import { requireInHub } from '@/lib/session'

// The QR code generator (README, Materials): a code with PFP's mark in the middle, as a PNG or
// an SVG, made in the browser, for everyone in the hub, under the tab Resources. Its way to the
// materials maker stands across from the way back, quiet.
export default async function QrPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <Crumb
        href="/resources"
        aside={
          <Link href="/resources/materials" className={quietAction} data-testid="to-materials">
            Materials maker
          </Link>
        }
      >
        Resources
      </Crumb>
      <PageHead eyebrow="Tool" title="QR code generator" />
      <QrMaker />
      <Credit tool="QR code generator" href="https://pauseai.info/tools/qr" />
    </HubFrame>
  )
}
