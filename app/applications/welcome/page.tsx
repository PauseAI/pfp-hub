import { notFound } from 'next/navigation'
import { EmailDraft } from '@/components/email-draft'
import { FormActions, FormCard, NotSaved, TextArea } from '@/components/form'
import { WelcomeAdds } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { button, Crumb, PageHead } from '@/components/ui'
import { hubAcceptedSubject, welcomeText } from '@/emails/hub'
import { senderOf } from '@/lib/admin-email'
import { greetingNameOf } from '@/lib/format'
import { keptFor } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { saveWelcomeText, toStandardText } from '../actions'

// "Your welcome email" (the vault's item `make the hub's acceptance email a personal welcome
// from the admin who accepted`, Spec 4), for admins, from beside the title of Applications: their
// own text of the welcome that their Accept of an application to the hub sends, in one field, as
// the email will go (`EmailDraft`): from them, replies to them, its subject, the hub's greeting
// above the field, which is no part of the text, and below it what the hub adds. Until they save
// one, theirs is the standard text with their first name, which the field shows (Spec 5); once
// they have, "Use the standard text" goes back to it. Saved, a text stays as it was typed, slots
// in square brackets and all, which the page of their Accept then has them fill in (Spec 3). A
// form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts).
const TEXTS = { text: 'Your welcome text' }

export default async function WelcomeTextPage({
  searchParams,
}: PageProps<'/applications/welcome'>) {
  const person = await requireInHub()
  const { kept: keptId, saved } = await searchParams
  const kept = keptFor(person, keptId)
  if (!person.isAdmin) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }

  return (
    <HubFrame person={person}>
      <Crumb href="/applications">Applications</Crumb>
      <PageHead title="Your welcome email" />
      <FormCard action={saveWelcomeText} kept={kept} testId="own-welcome-form">
        <EmailDraft sender={senderOf(person)} subject={hubAcceptedSubject} adds={<WelcomeAdds />}>
          <div className="flex flex-col gap-2">
            {/* The hub's greeting, which the page of an Accept fills in with the applicant's. */}
            <p data-testid="greeting">{'Hi <first name>,'}</p>
            <TextArea
              name="text"
              label={TEXTS.text}
              unlabelled
              rows={16}
              defaultValue={person.welcomeText ?? welcomeText(greetingNameOf(person.name))}
              kept={kept}
              required
              testId="email-text"
            />
          </div>
        </EmailDraft>
        <FormActions>
          <button className={button.ink} data-testid="save">
            Save
          </button>
          {person.welcomeText !== null && (
            <button
              formAction={toStandardText}
              formNoValidate
              className={button.tool}
              data-testid="standard-text"
            >
              Use the standard text
            </button>
          )}
          {saved && (
            <p role="status" className="font-bold" data-testid="saved">
              <Icon name="check" className="text-blue" /> Saved
            </p>
          )}
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
