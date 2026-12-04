import { notFound } from 'next/navigation'
import { EmailDraft } from '@/components/email-draft'
import { FormActions, FormCard, Marks, NotSaved, TextArea } from '@/components/form'
import { WelcomeAdds } from '@/components/hub-application'
import { HubFrame } from '@/components/hub-frame'
import { Icon } from '@/components/icon'
import { Crumb } from '@/components/crumb'
import { button, PageHead } from '@/components/ui'
import { getSharedWelcome } from '@/data/hub'
import { hubAcceptedSubject } from '@/emails/hub'
import { senderOf } from '@/lib/admin-email'
import { greetingNameOf } from '@/lib/format'
import { keptFor, type Kept } from '@/lib/kept'
import { requireInHub } from '@/lib/session'
import { ownWelcomeOff, ownWelcomeOn, saveWelcome } from '../actions'

// "Welcome email" (the vault's item `make the hub's acceptance email a personal welcome from the
// admin who accepted`, Spec 9 to 11), for admins, from beside the title of Applications: the
// welcome that their Accept of an application to the hub sends, as it will go (`EmailDraft`): from
// them, replies to them, its subject; the text for everyone, which any admin changes, and below
// it the admin's own version, off until "Use your own version" beside Save turns it on, as a copy
// of the text for everyone, and "Use the text for everyone" there off again; each between the
// hub's greeting and the admin's first name, which the hub adds, fixed around its field (none
// where their name gives none); and below them what the hub adds after the text. One form, whose
// every button saves what was typed first, and of it what was changed alone (`Marks`), so that
// what another admin saved meanwhile stays (CLAUDE.md, Layout, 10.5). Saved, a text stays as it was
// typed, slots in square brackets and all, which the page of an Accept then has them fill in
// (Spec 3). A form that was not saved comes back as it was sent (`?kept=`, lib/kept.ts).
const TEXTS = { shared: 'Text for everyone', own: 'Your own version' }

export default async function WelcomeEmailPage({
  searchParams,
}: PageProps<'/applications/welcome'>) {
  const person = await requireInHub()
  const [shared, { kept: keptId, saved }] = await Promise.all([
    getSharedWelcome(person),
    searchParams,
  ])
  const kept = keptFor(person, keptId)
  if (shared === null) {
    if (kept) return <NotSaved person={person} kept={kept} fields={TEXTS} />
    notFound()
  }
  const own = person.welcomeText
  const signed = greetingNameOf(person.name)

  return (
    <HubFrame person={person}>
      <Crumb href="/applications">Applications</Crumb>
      <PageHead title="Welcome email" />
      <FormCard action={saveWelcome} kept={kept} testId="welcome-email-form">
        <Marks of={own === null ? { shared } : { shared, own }} kept={kept} />
        <EmailDraft sender={senderOf(person)} subject={hubAcceptedSubject} adds={<WelcomeAdds />}>
          <WelcomeText
            name="shared"
            legend={TEXTS.shared}
            text={shared}
            signed={signed}
            kept={kept}
          />
          {own !== null && (
            <WelcomeText name="own" legend={TEXTS.own} text={own} signed={signed} kept={kept} />
          )}
        </EmailDraft>
        <FormActions>
          <button className={button.ink} data-testid="save">
            Save
          </button>
          {own === null ? (
            <button formAction={ownWelcomeOn} className={button.tool} data-testid="own-on">
              Use your own version
            </button>
          ) : (
            <button
              formAction={ownWelcomeOff}
              formNoValidate
              className={button.tool}
              data-testid="own-off"
            >
              Use the text for everyone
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

/**
 * One text of the welcome, in its field, as the email has it (Spec 11): the hub's greeting above
 * it, which the page of an Accept fills in with the applicant's first name, and below it the
 * admin's first name, both fixed.
 */
function WelcomeText({
  name,
  legend,
  text,
  signed,
  kept,
}: {
  name: 'shared' | 'own'
  legend: string
  text: string
  signed: string | null
  kept: Kept | null
}) {
  return (
    <fieldset className="flex flex-col gap-2" data-testid={`welcome-${name}`}>
      <legend className="mb-2 text-[17px] font-bold">{legend}</legend>
      <p data-testid="greeting">{'Hi <first name>,'}</p>
      <TextArea
        name={name}
        label="Text"
        unlabelled
        rows={12}
        defaultValue={text}
        kept={kept}
        required
        testId="email-text"
      />
      {signed && <p data-testid="signed">{signed}</p>}
    </fieldset>
  )
}
