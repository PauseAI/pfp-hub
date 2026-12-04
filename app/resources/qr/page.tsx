import { HubFrame } from '@/components/hub-frame'
import { Credit } from '@/components/materials/credit'
import { QrMaker } from '@/components/materials/qr-maker'
import { Crumb } from '@/components/crumb'
import { PageHead } from '@/components/ui'
import { requireInHub } from '@/lib/session'

// The QR code generator (README, Materials): a code with PFP's mark in the middle, as a PNG or
// an SVG, made in the browser, for everyone in the hub, under the tab Resources, reached from its
// card in Resources' Tools.
export default async function QrPage() {
  const person = await requireInHub()
  return (
    <HubFrame person={person} tab="resources" wide>
      <Crumb href="/resources">Resources</Crumb>
      <PageHead title="QR code generator" />
      <QrMaker />
      <Credit tool="QR code generator" href="https://pauseai.info/tools/qr" />
    </HubFrame>
  )
}
