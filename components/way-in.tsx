import Link from 'next/link'
import { applyByLink, requestMember, sendAnswers } from '@/app/apply/actions'
import { signOut } from '@/app/sign-in/actions'
import type { Person } from '@/data/people'
import { AGREEMENT_URL, CODE_OF_CONDUCT_URL } from '@/lib/agreement'
import type { Kept } from '@/lib/kept'
import { EVENTS_URL } from '@/lib/links'
import { HEARD_FROM, HOURS_OFFERED, INTERESTS } from '@/lib/profile'
import {
  CheckBox,
  Choice,
  FormActions,
  FormCard,
  Note,
  NOT_BLANK,
  TagPicker,
  TextArea,
  TextField,
} from './form'
import { button, Callout, ExternalMark, PrivacyLink, quietAction, textLink } from './ui'

// The pieces of the way into the hub (the project ",create hub v2", Spec 6 to 9): the
// application and its questions, the line on who sees what, the foot of the pages before
// acceptance, and the two things the hub asks on Projects of whoever is in: the answers of
// whoever came in without applying, and the request at the end of the trial month.

/**
 * The application to join the hub (Spec 7; P 11), as whoever has signed up sends it: its
 * questions, the box to commit, the volunteer agreement (rule 66) and Apply. At `/apply`, and
 * on the landing of a link that leads to it, which sends its `token` along (`applyByLink`). Of a
 * form that came back (`sendAnswers`): `notice` says why, `committed` is its box to commit as
 * it was sent, `signing` the agreement's fields.
 */
export function ApplicationForm({
  person,
  token,
  notice,
  committed = false,
  signing = null,
}: {
  person: Person
  token?: string
  notice?: string
  committed?: boolean
  signing?: Kept | null
}) {
  return (
    <FormCard action={token ? applyByLink : sendAnswers} notice={notice} testId="application">
      {token && <input type="hidden" name="token" value={token} />}
      <ApplicationFields person={person} />
      <div className="flex flex-col gap-1.5 border-l-4 border-red pl-3">
        <CheckBox
          name="commitment"
          label="Over the next month I’ll put in at least 5 hours."
          defaultChecked={committed}
          required
          testId="commitment"
        />
        <Note of="commitment">
          Membership starts as a one-month trial. After it you can renew this and ask to become a
          permanent member.
        </Note>
      </div>
      <AgreementFields kept={signing} />
      <WhoSees answers="your answers here, except how you heard about us and whether you’ve been to our events" />
      <FormActions>
        <button className={button.primary} data-testid="apply">
          Apply
        </button>
        <PrivacyLink />
      </FormActions>
    </FormCard>
  )
}

/**
 * The application's questions (P 11.1 to 11.5), filled in with what the person's row holds:
 * the onboarding's answers of before v2 (its question of work is "Something else": Spec 11),
 * or what they sent before. Every one needs an answer but those that say "(optional)": the
 * experience is one of them (Spec 7). That a tag is picked, the browser cannot ask for, nor
 * the line below "Other", which is hidden until "Other" is picked: the action does
 * (`hasAnswers`). Whether someone has been to an event, and to which, and how they heard about
 * us (Simon, 2026-11-30) are for whoever reviews the application, and show on no profile: only
 * the application asks them (`application`), and the form of one's profile, like the questions
 * for whoever is in the hub without their answers, asks the others alone (P 20). Of a form
 * that came back unsaved (`kept`: the application as whoever is in the hub updates their profile
 * with it, since 2026-12-01, and the form of one's profile), as it was sent.
 */
export function ApplicationFields({
  person,
  application = true,
  kept,
}: {
  person: Person
  application?: boolean
  kept?: Kept | null
}) {
  const event = person.beenToEvent === null ? null : person.beenToEvent ? 'yes' : 'no'
  return (
    <>
      <TextArea
        name="about"
        label="Tell us about yourself"
        defaultValue={person.about ?? ''}
        kept={kept}
        required
        testId="about"
      />
      <TextArea
        name="why"
        label="Why do you care about AI risk?"
        defaultValue={person.whyAiRisk ?? ''}
        kept={kept}
        rows={3}
        required
        testId="why"
      />
      <TagPicker
        name="interests"
        legend="What would you like to help with?"
        tags={INTERESTS}
        picked={person.interests}
        kept={kept}
        testId="interests"
      />
      <TextField
        name="other"
        label="Something else"
        defaultValue={person.wantedWork ?? ''}
        kept={kept}
        optional
      />
      <TextArea
        name="experience"
        label="What relevant experience do you have?"
        defaultValue={person.experience ?? ''}
        kept={kept}
        rows={3}
        optional
        testId="experience"
      />
      <Choice
        name="hours"
        legend="How many hours a week would you like to volunteer?"
        options={HOURS_OFFERED}
        defaultValue={person.hours}
        kept={kept}
        testId="hours"
      />
      {/* Where is asked of whoever picks "Other", what they searched for of whoever picks "Web
          search", and the name of the event of whoever says yes. The note below "How did you
          hear about us?" is Matilda's ask (2026-12-09), so that more people answer it. In a class,
          Tailwind reads "_" as a space: "\_" is the key's own. */}
      {application && (
        <>
          <div className="group/heard flex flex-col gap-3">
            <TagPicker
              name="heard"
              legend="How did you hear about us?"
              tags={HEARD_FROM}
              picked={person.heardFrom}
              kept={kept}
              note="This information helps people like you find their way to us."
              testId="heard"
            />
            <div className="hidden group-has-[[value=web\_search]:checked]/heard:block">
              <TextField
                name="heard-search"
                label="What did you search for?"
                defaultValue={person.heardFromSearch ?? ''}
                kept={kept}
                optional
              />
            </div>
            <div className="hidden group-has-[[value=other]:checked]/heard:block">
              <TextField
                name="heard-other"
                label="Where?"
                defaultValue={person.heardFromOther ?? ''}
                kept={kept}
              />
            </div>
          </div>
          <div className="group flex flex-col gap-3">
            <Choice
              name="event"
              legend="Have you been to one of our events?"
              options={{ yes: 'Yes', no: 'No' }}
              defaultValue={event}
              kept={kept}
              testId="event"
            />
            <div className="hidden group-has-[[value=yes]:checked]:block">
              <TextField
                name="which-event"
                label="Which one?"
                defaultValue={person.whichEvent ?? ''}
                kept={kept}
                optional
              />
            </div>
          </div>
        </>
      )}
    </>
  )
}

/**
 * The volunteer agreement's fields (rule 66; lib/agreement.ts), in the application and on the
 * agreement's own page: the box that agrees to the two documents, which its words link (in a
 * new tab, so that what was typed stays), the box that one is 18 or older, and the full name
 * typed as the signature (`readSignature`). Of a form that came back, as it was sent. The line
 * below the second box is Matilda's ask (2026-12-04): for now the hub is for adults, and
 * whoever is younger should not read that as for good.
 */
export function AgreementFields({ kept }: { kept?: Kept | null }) {
  return (
    <div className="flex flex-col gap-3 border-l-4 border-blue pl-3" data-testid="agreement-fields">
      <label className="flex cursor-pointer items-start gap-3 text-[17px] font-bold">
        <input
          type="checkbox"
          name="agree"
          defaultChecked={kept?.value('agree') !== undefined}
          required
          className="mt-1 size-5 flex-none accent-ink"
          data-testid="agree"
        />
        <span>
          I have read the <Document href={AGREEMENT_URL}>Volunteer Agreement</Document> and the{' '}
          <Document href={CODE_OF_CONDUCT_URL}>Code of Conduct</Document>, and I agree to follow
          them while volunteering with People for a Pause.
        </span>
      </label>
      <div className="flex flex-col gap-1.5">
        <CheckBox name="adult" label="I am 18 or older." kept={kept} required testId="adult" />
        <Note of="adult">
          Under 18? For now the hub is for adults, while we work out how younger volunteers can join
          it safely and lawfully. Until then you’re welcome at{' '}
          <Document href={EVENTS_URL}>our events</Document>, with a parent’s or guardian’s consent.
        </Note>
      </div>
      <TextField
        name="signature"
        label="Type your full name to sign"
        defaultValue=""
        kept={kept}
        required
        pattern={NOT_BLANK}
        autoComplete="name"
      />
    </div>
  )
}

/** A document of the agreement's, in a new tab. */
function Document({ href, children }: { href: string; children: string }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className={textLink}>
      {children}
      <ExternalMark />
    </a>
  )
}

/**
 * The line on who will see what (P 11.7; the project ",create hub v2", Spec 16), wherever
 * somebody is about to get into the hub: `answers` is what the page at hand calls what they
 * tell us. It says what rule 6 of data/rules.ts gives everyone in the hub of a person, and
 * agrees with the website's privacy page: change the two together.
 */
export function WhoSees({ answers }: { answers: string }) {
  return (
    <div className="border-l-4 border-blue pl-3">
      <Note of="visibility">
        Members of the hub see your first name and last initial, your town, the teams and projects
        you join, when you were last active, and {answers}. Our team and the leads of your groups
        see your full name, and only our team your email address and Discord name.
      </Note>
    </div>
  )
}

/**
 * The foot of the pages before acceptance (Spec 6): Sign out and Delete account, which
 * whoever is in the hub has on their profile.
 */
export function AccountFoot() {
  return (
    <div className="mt-11 flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line pt-6">
      <form action={signOut}>
        <button className={`${quietAction} min-h-11`} data-testid="sign-out">
          Sign out
        </button>
      </form>
      <Link href="/me/delete" className={`${quietAction} ml-auto`} data-testid="delete-account">
        Delete account
      </Link>
    </div>
  )
}

/**
 * Above Projects, for a trial member whose month is over (P 14.4; Spec 9): the box with
 * "Send request", which works once its box is ticked; and once the request waits, a line
 * that says so in its place. Made to be moved: Projects takes it as it is.
 */
export function MonthEnd({ month }: { month: 'over' | 'requested' }) {
  if (month === 'requested') {
    return (
      <p
        role="status"
        className="mt-[22px] border-l-4 border-blue pl-3 font-bold"
        data-testid="month-requested"
      >
        Your request to become a permanent member is in.
      </p>
    )
  }
  return (
    <form action={requestMember}>
      <Callout
        title="Your first month is over. Do you want to become a permanent member?"
        action={
          <button className={button.primary} data-testid="stay-on">
            Send request
          </button>
        }
        testId="month-end"
      >
        <CheckBox
          name="commitment"
          label="Yes, I renew my commitment: at least 5 hours a month."
          required
          testId="renew"
          className="mt-3 text-blue"
        />
      </Callout>
    </form>
  )
}

/**
 * Above Projects, for whoever is in the hub without the answers a profile shows (`hasProfile`;
 * Spec 8: they came in by a direct link, were invited at the switch, or answered the onboarding
 * of before v2): the way to the questions but the one on events, until they are answered. Made
 * to be moved, like `MonthEnd`.
 */
export function AnswersCallout() {
  return (
    <Callout
      label="Your profile"
      title="Tell us about yourself"
      action={
        <Link href="/apply" className={button.primary} data-testid="answer">
          Fill in your profile
        </Link>
      }
      testId="answers-callout"
    />
  )
}
