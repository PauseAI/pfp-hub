import Link from 'next/link'
import { notFound } from 'next/navigation'
import { EmailDraft } from '@/components/email-draft'
import { FormActions, FormCard, NotSaved, TextArea } from '@/components/form'
import { HubAnswers, WelcomeAdds } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Crumb } from '@/components/crumb'
import { button, PageHead, quietAction } from '@/components/ui'
import { getSharedWelcome, listRequests } from '@/data/hub'
import { hubAcceptedSubject } from '@/emails/hub'
import { senderOf, welcomeDraft } from '@/lib/admin-email'
import { dayOf } from '@/lib/format'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { stateName } from '@/lib/zip'
import { acceptAndSend } from '../actions'

// The page that Accept of an application to the hub opens (the vault's item `make the hub's
// acceptance email a personal welcome from the admin who accepted`, Spec 2), for admins: the
// application with all it says, and the welcome that "Accept and send" sends with the
// acceptance, as it will go (`EmailDraft`): from the admin, replies to them, its subject; the
// text in one field, the hub's greeting with the applicant's first name, below it the admin's own
// version or else the text for everyone, and below that the admin's first name (Spec 9 to 11:
// `welcomeDraft`); and below the field what the hub adds. Cancel leads back to the list. A form
// that was not sent comes back as it was typed (`?kept=`, lib/kept.ts), saying why; where the
// application no longer waits, what was typed stands to copy (`NotSaved`), and so it does where
// "Accept and send" accepted and its welcome did not go, or may not have (`?unsent=`, `UNSENT`),
// with the applicant's address. For anybody else, and for an application that waits no more,
// there is nothing here.
const TEXTS = { text: 'Text' }

/** What became of the welcome of an acceptance that stands, where it did not plainly go. */
const UNSENT = {
  refused: 'The welcome email could not be sent.',
  unknown: 'The hub could not tell whether the welcome email went.',
}

export default async function AcceptPage({ searchParams }: PageProps<'/applications/accept'>) {
  const person = await requireInHub()
  const [requests, { id, kept: keptId, unsent }] = await Promise.all([
    listRequests(person),
    searchParams,
  ])
  const kept = keptFor(person, keptId)
  const application = requests?.find((request) => request.id === id && request.kind === 'hub')
  if (!application) {
    if (kept && (unsent === 'refused' || unsent === 'unknown')) {
      const title = UNSENT[unsent]
      return (
        <NotSaved person={person} kept={kept} fields={TEXTS} heading="Accepted" title={title} />
      )
    }
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const { user, createdAt } = application
  const text = person.welcomeText ?? (await getSharedWelcome(person)) ?? ''

  return (
    <HubFrame person={person}>
      <Crumb href="/applications">Applications</Crumb>
      <PageHead title={`Accept ${user.name || user.email}`}>
        <p className="mt-3 text-[15px] text-muted [overflow-wrap:anywhere]" data-testid="applicant">
          {[user.email, user.state && stateName(user.state), `applied ${dayOf(createdAt)}`]
            .filter(Boolean)
            .join(' · ')}
        </p>
      </PageHead>
      <div className="mb-6 panel px-4 py-3 text-[15px]" data-testid="answers">
        <HubAnswers user={user} />
      </div>
      <FormCard action={acceptAndSend} kept={kept} testId="welcome-form">
        <input type="hidden" name="request" value={application.id} />
        <EmailDraft sender={senderOf(person)} subject={hubAcceptedSubject} adds={<WelcomeAdds />}>
          <TextArea
            name="text"
            label={TEXTS.text}
            unlabelled
            rows={16}
            defaultValue={welcomeDraft(user.name, text, person.name)}
            kept={kept}
            required
            testId="email-text"
          />
        </EmailDraft>
        <FormActions>
          <button className={button.ink} data-testid="accept-and-send">
            Accept and send
          </button>
          <Link href="/applications" className={`${quietAction} px-1.5`} data-testid="cancel">
            Cancel
          </Link>
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
