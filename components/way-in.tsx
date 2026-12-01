import Link from 'next/link'
import { requestMember } from '@/app/apply/actions'
import { signOut } from '@/app/sign-in/actions'
import type { Person } from '@/data/people'
import type { Kept } from '@/lib/kept'
import { HEARD_FROM, HOURS_OFFERED, INTERESTS } from '@/lib/profile'
import { CheckBox, Choice, Note, TagPicker, TextArea, TextField } from './form'
import { button, Callout, quietAction } from './ui'

// The pieces of the way into the hub (the project ",create hub v2", Spec 6 to 9): the
// application's questions, the line on who sees what, the foot of the pages before
// acceptance, and the two things the hub asks on Projects of whoever is in: the answers of
// whoever came in without applying, and the request at the end of the trial month.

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
      {/* Where is asked of whoever picks "Other", and the name of the event of whoever says yes. */}
      {application && (
        <>
          <div className="group/heard flex flex-col gap-3">
            <TagPicker
              name="heard"
              legend="How did you hear about us?"
              tags={HEARD_FROM}
              picked={person.heardFrom}
              kept={kept}
              testId="heard"
            />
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
