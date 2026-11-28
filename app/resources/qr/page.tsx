import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Credit } from '@/components/materials/credit'
import { QrMaker } from '@/components/materials/qr-maker'
import { button, Crumb, PageHead } from '@/components/ui'
import { requireInHub } from '@/lib/session'

// The QR code generator (README, Materials): a code with PFP's mark in the middle, as a PNG or
// an SVG, made in the browser, for everyone in the hub, under the tab Resources. Its way to the
// materials maker stands beside its title.
export default async function QrPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <Crumb href="/resources">Resources</Crumb>
      <PageHead
        eyebrow="Tool"
        title="QR code generator"
        action={
          <Link href="/resources/materials" className={button.secondary} data-testid="to-materials">
            Materials maker
          </Link>
        }
      />
      <QrMaker />
      <Credit tool="QR code generator" href="https://pauseai.info/tools/qr" />
    </HubFrame>
  )
}
