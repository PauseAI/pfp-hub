import Link from 'next/link'
import type { ReactNode } from 'react'
import { OPEN_THE_HUB, TRIAL_LINE } from '@/emails/hub'
import type { Hours } from '@/generated/prisma/client'
import { profilePath } from '@/lib/links'
import { HEARD_FROM, HOURS, INTERESTS, type HeardFrom, type Interest } from '@/lib/profile'
import { EmailButton } from './email-draft'

// What the admins' pages show of an application to the hub (the project ",create hub v2",
// Spec 7, 19): their one list, where it waits, and the past applications, where it is read;
// and the welcome that its Accept sends, on its page and on an admin's own (the vault's item
// `make the hub's acceptance email a personal welcome from the admin who accepted`, Spec 2, 4).

/**
 * A name that opens a page, underlined in ink: what only admins get tips no screen's balance
 * of red and blue (CLAUDE.md, rule 5), and these lists hold many names.
 */
export const inkLink =
  'font-semibold underline decoration-2 underline-offset-2 hover:decoration-blue'

/** A person by name, opening their profile, with their address, which admins alone read. */
export function Who({ user }: { user: { id: string; name: string; email: string } }) {
  return (
    <>
      <Link href={profilePath(user.id)} className={`${inkLink} text-[19px] font-extrabold`}>
        {user.name}
      </Link>{' '}
      <span className="text-[15px] text-muted">{user.email}</span>
    </>
  )
}

/** One of the things an application says, under what was asked. */
export function Answer({ question, children }: { question: string; children: ReactNode }) {
  return (
    <div className="mt-2.5 first:mt-0">
      <dt className="font-bold">{question}</dt>
      <dd className="whitespace-pre-line">{children}</dd>
    </div>
  )
}

/** What an application to the hub says: its answers, which are the applicant's profile (P 11). */
export function HubAnswers({
  user,
}: {
  user: {
    about: string | null
    whyAiRisk: string | null
    interests: string[]
    wantedWork: string | null
    experience: string | null
    hours: Hours | null
    beenToEvent: boolean | null
    whichEvent: string | null
    heardFrom: string[]
    heardFromOther: string | null
  }
}) {
  const interests = user.interests
    .filter((key): key is Interest => Object.hasOwn(INTERESTS, key))
    .map((key) => INTERESTS[key])
  const event =
    user.beenToEvent === null
      ? null
      : user.beenToEvent
        ? `Yes${user.whichEvent ? `: ${user.whichEvent}` : ''}`
        : 'No'
  // "Other" stands as what they wrote below it, where they wrote anything.
  const heard = user.heardFrom
    .filter((key): key is HeardFrom => Object.hasOwn(HEARD_FROM, key))
    .map((key) => (key === 'other' ? user.heardFromOther || HEARD_FROM.other : HEARD_FROM[key]))
  const answers: [string, ReactNode][] = [
    ['About', user.about],
    ['Why AI risk', user.whyAiRisk],
    ['Would like to help with', [...interests, user.wantedWork].filter(Boolean).join(' · ')],
    ['Experience', user.experience],
    ['Hours a week', user.hours && HOURS[user.hours]],
    ['Heard about us through', heard.join(' · ')],
    ['Been to an event', event],
  ]
  return (
    <dl>
      {answers.map(
        ([question, answer]) =>
          answer && (
            <Answer key={question} question={question}>
              {answer}
            </Answer>
          ),
      )}
    </dl>
  )
}

/**
 * What the hub adds below an admin's welcome, as it stands in the email (`HubAcceptedEmail` in
 * emails/hub.tsx): the button, which signs in, and the line on the trial month (Spec 2.2 there).
 */
export function WelcomeAdds() {
  return (
    <>
      <EmailButton>{OPEN_THE_HUB}</EmailButton>
      <p data-testid="trial-line">{TRIAL_LINE}</p>
    </>
  )
}
