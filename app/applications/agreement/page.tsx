import { notFound } from 'next/navigation'
import type { ReactNode } from 'react'
import { inkLink, Who } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { Block, Empty, ExternalMark, MetaItem, MetaList, PageHead } from '@/components/ui'
import { listSignatures } from '@/data/agreement'
import { AGREEMENT_URL, AGREEMENT_VERSION } from '@/lib/agreement'
import { dayOf } from '@/lib/format'
import { requireInHub } from '@/lib/session'

// Who has signed the volunteer agreement (rule 66; the vault's item "have volunteers sign the
// volunteer agreement after approval": Matilda's "track who hasn't signed it"), for admins,
// from beside the title of Applications: how many of everyone in the hub have signed its
// current version; who has not, by name, with their address and an earlier version they signed;
// and who has, with the name they typed as their signature and the day, the latest first.
// Anybody else finds nothing here.
export default async function SignedPage() {
  const person = await requireInHub()
  const list = await listSignatures(person)
  if (!list) notFound()
  const { signed, unsigned } = list
  const everyone = signed.length + unsigned.length

  return (
    <HubFrame person={person}>
      <Crumb href="/applications">Applications</Crumb>
      <PageHead title="Volunteer agreement">
        <MetaList>
          <MetaItem icon="users">
            <span data-testid="signed-count">
              {signed.length} of {everyone} in the hub signed version {AGREEMENT_VERSION}
            </span>
          </MetaItem>
          <MetaItem icon="file">
            <a href={AGREEMENT_URL} target="_blank" rel="noopener noreferrer" className={inkLink}>
              The agreement
              <ExternalMark />
            </a>
          </MetaItem>
        </MetaList>
      </PageHead>
      <Block title="Not signed yet" testId="unsigned">
        {unsigned.length > 0 ? (
          <People>
            {unsigned.map((one) => (
              <Row key={one.id} user={one} testId="unsigned-person">
                {one.agreementVersion !== null &&
                  one.agreementSignedAt &&
                  `Signed version ${one.agreementVersion} on ${dayOf(one.agreementSignedAt)}`}
              </Row>
            ))}
          </People>
        ) : (
          <Empty testId="everyone-signed">Everyone in the hub has signed.</Empty>
        )}
      </Block>
      {signed.length > 0 && (
        <Block title="Signed" testId="signed">
          <People>
            {signed.map((one) => (
              <Row key={one.id} user={one} testId="signed-person">
                {one.agreementSignedAt &&
                  `As “${one.agreementName}” on ${dayOf(one.agreementSignedAt)}`}
              </Row>
            ))}
          </People>
        </Block>
      )}
    </HubFrame>
  )
}

function People({ children }: { children: ReactNode }) {
  return <ul className="panel">{children}</ul>
}

/** A person, whose name opens their profile, with their address, and below what they signed. */
function Row({
  user,
  testId,
  children,
}: {
  user: { id: string; name: string; email: string }
  testId: string
  children: ReactNode
}) {
  return (
    <li className="border-line px-4 py-3 not-first:border-t" data-testid={testId}>
      <Who user={user} />
      {children && <p className="text-[15px] text-muted">{children}</p>}
    </li>
  )
}
