import type { ReactNode } from 'react'
import type { Profile } from '@/data/profiles'
import { firstNameOf, initialsOf } from '@/lib/format'
import { ABOUT_MAX, HOURS, NAME_MAX } from '@/lib/profile'
import { stateName } from '@/lib/zip'
import { Choice, TextArea, TextField } from './form'
import { Block, MetaItem, MetaList, PageHead } from './ui'

// A person's profile (Spec 17), yours and anybody's, and the fields you fill it with: the
// onboarding asks those of `OnboardingFields` (Spec 6), your profile's form all.

/**
 * Name, place (the state of their ZIP code), hours a week, the Discord name (shown only to
 * whom data/profiles.ts gives it, Spec 17) and what they wrote about themselves. `action`
 * stands beside the name and `notice` below the facts: "Connect Discord" on your own profile,
 * and how it ended.
 */
export function ProfileView({
  profile,
  own,
  action,
  notice,
}: {
  profile: Profile
  own: boolean
  action?: ReactNode
  notice?: ReactNode
}) {
  return (
    <>
      <PageHead
        eyebrow={own ? 'Your profile' : 'Profile'}
        title={profile.name}
        action={action}
        before={
          <span
            className="grid size-16 flex-none place-items-center bg-ink text-2xl font-extrabold text-white sm:size-[84px] sm:text-3xl"
            aria-hidden="true"
          >
            {initialsOf(profile.name)}
          </span>
        }
      >
        <MetaList>
          {profile.state && <MetaItem icon="pin">{stateName(profile.state)}</MetaItem>}
          {profile.hours && <MetaItem icon="clock">{HOURS[profile.hours]} a week</MetaItem>}
          {profile.discordName && (
            <MetaItem icon="user">
              <span data-testid="profile-discord">Discord: {profile.discordName}</span>
            </MetaItem>
          )}
        </MetaList>
        {notice}
      </PageHead>
      {(profile.about || profile.whyAiRisk || profile.wantedWork) && (
        <Block
          title={own ? 'About you' : `About ${firstNameOf(profile.name)}`}
          testId="profile-about"
        >
          <div className="prose">
            {profile.about && <p className="whitespace-pre-line">{profile.about}</p>}
            <MoreAnswers person={profile} first={own ? null : firstNameOf(profile.name)} />
          </div>
        </Block>
      )}
    </>
  )
}

/**
 * What someone answered of the onboarding's two optional questions (Spec 6), each under its
 * question: on a profile and on an application in Manage. `first` is their first name; null
 * where they are the one who reads it.
 */
export function MoreAnswers({
  person,
  first,
}: {
  person: { whyAiRisk: string | null; wantedWork: string | null }
  first: string | null
}) {
  const answers = [
    {
      of: 'why',
      question: first ? `Why ${first} cares about AI risk` : 'Why you care about AI risk',
      answer: person.whyAiRisk,
    },
    {
      of: 'work',
      question: first ? `What ${first} might want to do` : 'What you might want to do',
      answer: person.wantedWork,
    },
  ]
  return answers.map(
    ({ of, question, answer }) =>
      answer && (
        <div key={of} className="mt-4" data-testid={`answer-${of}`}>
          <p className="font-sans font-bold">{question}</p>
          <p className="whitespace-pre-line">{answer}</p>
        </div>
      ),
  )
}

export function NameField({ defaultValue }: { defaultValue: string }) {
  return (
    <TextField
      name="name"
      label="Name"
      defaultValue={defaultValue}
      required
      autoComplete="name"
      maxLength={NAME_MAX}
    />
  )
}

export function ZipField({ defaultValue }: { defaultValue: string }) {
  return (
    <TextField
      name="zip"
      label="ZIP code"
      defaultValue={defaultValue}
      required
      autoComplete="postal-code"
      inputMode="numeric"
      pattern="\d{5}"
      maxLength={5}
    />
  )
}

/**
 * The onboarding's questions (Spec 6), as they were answered: about yourself and your hours
 * are needed; why you care about AI risk and what work you might do are not.
 */
export function OnboardingFields({
  person,
}: {
  person: Pick<Profile, 'about' | 'whyAiRisk' | 'wantedWork' | 'hours'>
}) {
  return (
    <>
      <TextArea
        name="about"
        label="Tell us about yourself"
        defaultValue={person.about ?? ''}
        required
        maxLength={ABOUT_MAX}
        testId="about"
      />
      <TextArea
        name="why"
        label="Why do you care about AI risk?"
        defaultValue={person.whyAiRisk ?? ''}
        optional
        rows={3}
        maxLength={ABOUT_MAX}
        testId="why"
      />
      <TextArea
        name="work"
        label="What kind of work might you want to do?"
        note="For example: social media, local organizing, meeting with Congress, writing or design."
        defaultValue={person.wantedWork ?? ''}
        optional
        rows={2}
        maxLength={ABOUT_MAX}
        testId="work"
      />
      <Choice
        name="hours"
        legend="How many hours a week would you like to volunteer?"
        options={HOURS}
        defaultValue={person.hours}
        testId="hours"
      />
    </>
  )
}
