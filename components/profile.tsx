import type { ReactNode } from 'react'
import type { Hours } from '@/generated/prisma/client'
import type { Profile } from '@/data/profiles'
import { firstNameOf, initialsOf } from '@/lib/format'
import { ABOUT_MAX, HOURS, NAME_MAX } from '@/lib/profile'
import { stateName } from '@/lib/zip'
import { Choice, TextArea, TextField } from './form'
import { Block, MetaItem, MetaList, PageHead } from './ui'

// A person's profile (Spec 17), yours and anybody's, and the fields you fill it with: the
// onboarding asks the two of `AboutField` and `HoursField` (Spec 6), your profile's form all.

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
      {profile.about && (
        <Block
          title={own ? 'About you' : `About ${firstNameOf(profile.name)}`}
          testId="profile-about"
        >
          <p className="prose whitespace-pre-line">{profile.about}</p>
        </Block>
      )}
    </>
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

export function AboutField({ defaultValue }: { defaultValue: string }) {
  return (
    <TextArea
      name="about"
      label="Tell us about yourself and why you care about AI risk"
      defaultValue={defaultValue}
      required
      maxLength={ABOUT_MAX}
      testId="about"
    />
  )
}

export function HoursField({ defaultValue }: { defaultValue: Hours | null }) {
  return (
    <Choice
      name="hours"
      legend="How many hours a week would you like to volunteer?"
      options={HOURS}
      defaultValue={defaultValue}
      testId="hours"
    />
  )
}
