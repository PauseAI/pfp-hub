import type { ReactNode } from 'react'
import type { Hours } from '@/generated/prisma/client'
import type { Profile } from '@/data/profiles'
import { firstNameOf, initialsOf } from '@/lib/format'
import { ABOUT_MAX, HOURS, NAME_MAX } from '@/lib/profile'
import { stateName } from '@/lib/zip'
import { Block, MetaItem, MetaList, PageHead } from './ui'

// A person's profile (Spec 17), yours and anybody's, and the fields you fill it with: the
// onboarding asks the two of `AboutField` and `HoursField` (Spec 6), your profile's form all.

/** Name, place (the state of their ZIP code), hours a week and what they wrote about themselves. */
export function ProfileView({ profile, own }: { profile: Profile; own: boolean }) {
  return (
    <>
      <PageHead
        eyebrow={own ? 'Your profile' : 'Profile'}
        title={profile.name}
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
        </MetaList>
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

const LABEL = 'text-[17px] font-bold'
const INPUT =
  'w-full border-2 border-ink bg-white px-3 py-2.5 leading-[1.45] focus:border-blue focus:outline-none'

/** The frame of a form that asks a person for data. */
export function FormCard({
  action,
  notice,
  testId,
  children,
}: {
  action: (formData: FormData) => Promise<void>
  notice?: string
  testId: string
  children: ReactNode
}) {
  return (
    <form
      action={action}
      className="flex flex-col gap-5 border-2 border-ink bg-paper p-[18px] sm:p-6"
      data-testid={testId}
    >
      {notice && (
        <p role="status" className="font-bold text-red">
          {notice}
        </p>
      )}
      {children}
    </form>
  )
}

/** A form's last row: its buttons, and to the right the privacy link. */
export function FormActions({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-3">{children}</div>
}

export function TextField({
  name,
  label,
  defaultValue,
  ...input
}: {
  name: string
  label: string
  defaultValue: string
} & Pick<React.ComponentProps<'input'>, 'autoComplete' | 'inputMode' | 'pattern' | 'maxLength'>) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={LABEL}>{label}</span>
      <input name={name} defaultValue={defaultValue} required className={INPUT} {...input} />
    </label>
  )
}

export function NameField({ defaultValue }: { defaultValue: string }) {
  return (
    <TextField
      name="name"
      label="Name"
      defaultValue={defaultValue}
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
      autoComplete="postal-code"
      inputMode="numeric"
      pattern="\d{5}"
      maxLength={5}
    />
  )
}

export function AboutField({ defaultValue }: { defaultValue: string }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className={LABEL}>Tell us about yourself and why you care about AI risk</span>
      <textarea
        name="about"
        rows={5}
        required
        maxLength={ABOUT_MAX}
        defaultValue={defaultValue}
        className={`${INPUT} resize-y`}
        data-testid="about"
      />
    </label>
  )
}

export function HoursField({ defaultValue }: { defaultValue: Hours | null }) {
  return (
    <fieldset>
      <legend className={`${LABEL} mb-2`}>
        How many hours a week would you like to volunteer?
      </legend>
      <div className="flex flex-wrap gap-2" data-testid="hours">
        {Object.entries(HOURS).map(([value, label]) => (
          <label
            key={value}
            className="inline-flex cursor-pointer items-center gap-2 border-2 border-line bg-white px-3.5 py-[9px] font-semibold hover:border-blue has-checked:border-blue has-checked:bg-blue-tint has-checked:text-blue"
          >
            <input
              type="radio"
              name="hours"
              value={value}
              required
              defaultChecked={value === defaultValue}
              className="size-5 accent-blue"
            />
            {label}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
