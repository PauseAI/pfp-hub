import { redirect } from 'next/navigation'
import { FormActions, FormCard } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { button, PageHead, PrivacyLink } from '@/components/ui'
import { AccountFoot, AgreementFields } from '@/components/way-in'
import { hasSigned, inHub } from '@/data/rules'
import { keptFor } from '@/lib/kept'
import { pageAfterSignIn } from '@/lib/links'
import { requirePerson } from '@/lib/session'
import { sign } from './actions'

// The volunteer agreement's page (rule 66; the vault's item "have volunteers sign the volunteer
// agreement after approval", as Simon and Matilda settled it on 2026-12-04): every page of the
// hub sends whoever is in it and has not signed the current version here, with itself as
// `next`, in the frame of the way in (components/hub-frame.tsx), and signed, they go on to that
// page. Whoever applies signs with the application instead, so this is for whoever got in
// before the agreement, or without applying, and for everyone once its version is raised. The
// line below the title says why they are here (Simon and Matilda's ask). Anybody else is led on:
// whoever has signed to `next`, whoever is not in the hub by `/` to their way in.
export default async function AgreementPage({ searchParams }: PageProps<'/agreement'>) {
  const person = await requirePerson()
  const { next: asked, kept: keptId } = await searchParams
  const next = pageAfterSignIn(asked)
  if (!inHub(person)) redirect('/')
  if (hasSigned(person)) redirect(next)
  const kept = keptFor(person, keptId)

  return (
    <HubFrame person={person}>
      <PageHead title="Sign the volunteer agreement" />
      <p className="mb-6" data-testid="agreement-why">
        Everyone in the hub signs it, and signs again when it changes.
      </p>
      <FormCard action={sign} kept={kept} testId="agreement">
        <input type="hidden" name="next" value={next} />
        <AgreementFields kept={kept} />
        <FormActions>
          <button className={button.primary} data-testid="sign">
            Sign and continue
          </button>
          <PrivacyLink />
        </FormActions>
      </FormCard>
      <AccountFoot />
    </HubFrame>
  )
}
