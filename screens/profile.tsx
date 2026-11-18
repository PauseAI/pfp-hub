import Link from 'next/link'
import { Choice, FormActions, FormCard, TagPicker, TextArea, TextField } from '@/components/form'
import { HubFrame } from '@/components/hub-frame'
import { Act } from '@/components/mock'
import { Facts, Initials, Interests } from '@/components/person'
import {
  Block,
  button,
  Chip,
  Crumb,
  MetaList,
  PageHead,
  PrivacyLink,
  quietAction,
  textLink,
} from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at, EDIT_PROFILE, teamPage } from '@/lib/links'
import {
  HOURS,
  ROLES,
  STANDINGS,
  stateThatShows,
  TAGS,
  TEAM_KINDS,
  type PersonView,
  type View,
} from '@/world'

/**
 * A profile (Spec 20), the volunteer's own and anybody's: today's, with the town in place of
 * the state, the interests as tags where the answer on work stood, the answer on experience,
 * and the teams. "Trial member" or "Member" is the red chip of the page's head: beside the
 * name, so that both colors stay in view as the page scrolls. One's own shows an application
 * that waits and has Edit, Sign out and Delete account, as today; another's has the way back
 * to People.
 */
export function ProfilePage({ view, person }: { view: View; person: PersonView }) {
  const own = person.id === view.me.id
  const first = own ? null : firstNameOf(person.name)
  const teams = view.teams.flatMap((team) => {
    const role = own ? team.role : team.people.find((entry) => entry.person.id === person.id)?.role
    return role ? [{ team, role }] : []
  })
  // Connecting Discord leads to the state in which the volunteer has, where one is.
  const connectedIn = stateThatShows(view, (later) => later.me.discord !== null)
  const question = 'mt-4 text-[17px] font-bold sm:text-lg'

  return (
    <HubFrame view={view} tab={own ? undefined : 'people'}>
      {!own && <Crumb href={at(view.state, 'people')}>People</Crumb>}
      <PageHead
        title={person.name}
        badge={<Chip>{STANDINGS[person.standing]}</Chip>}
        action={
          own &&
          !person.discord && (
            <Act
              to={connectedIn ? at(connectedIn, 'me') : undefined}
              className={button.discord}
              testId="connect-discord"
            >
              Connect Discord
            </Act>
          )
        }
        before={
          <Initials name={person.name} className="size-16 text-2xl sm:size-[84px] sm:text-3xl" />
        }
      >
        <MetaList>
          <Facts person={person} />
        </MetaList>
      </PageHead>

      <Block title={first ? `About ${first}` : 'About you'} testId="profile-about">
        <div className="prose">
          <p>{person.about}</p>
          <p className={`${question} font-sans`}>
            {first ? `Why ${first} cares about AI risk` : 'Why you care about AI risk'}
          </p>
          <p>{person.why}</p>
        </div>
        <p className={`${question} mb-2.5`}>
          {first ? `What ${first} would like to help with` : 'What you’d like to help with'}
        </p>
        <Interests person={person} />
        <div className="prose">
          <p className={`${question} font-sans`}>
            {first ? `${first}’s experience with this` : 'Your experience with this'}
          </p>
          <p data-testid="experience">{person.experience}</p>
        </div>
      </Block>

      {teams.length > 0 && (
        <Block title={own ? 'Your teams' : 'Teams'} testId="profile-teams">
          <ul className="flex flex-col gap-2">
            {teams.map(({ team, role }) => (
              <li key={team.slug} className="flex flex-wrap items-baseline gap-x-3">
                <Link href={at(view.state, teamPage(team.slug))} className={textLink}>
                  {team.name}
                </Link>
                <span className="text-[15px] text-muted">
                  {TEAM_KINDS[team.kind]} · {ROLES[role]}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {own && (
        <div className="mt-8 flex flex-wrap items-center gap-x-5 gap-y-3 border-t-2 border-ink pt-6">
          <Link
            href={at(view.state, EDIT_PROFILE)}
            className={button.primary}
            data-testid="edit-profile"
          >
            Edit
          </Link>
          <Act className={`${quietAction} min-h-11`} testId="sign-out">
            Sign out
          </Act>
          <Act className={`${quietAction} ml-auto`} testId="delete-account">
            Delete account
          </Act>
        </div>
      )}
    </HubFrame>
  )
}

/**
 * The form of one's own profile, behind Edit: today's fields, and what the application asked
 * that one may change later: the interests, the experience and the hours a week. Save leads
 * back to the profile.
 */
export function EditProfilePage({ view }: { view: View }) {
  const { me } = view
  const back = at(view.state, 'me')
  return (
    <HubFrame view={view}>
      <Crumb href={back}>Your profile</Crumb>
      <PageHead eyebrow="Your profile" title="Edit" />
      <FormCard testId="profile-form">
        <TextField name="name" label="Name" defaultValue={me.name} />
        <TextField name="zip" label="ZIP code" defaultValue={me.zip} />
        <TextArea name="about" label="Tell us about yourself" defaultValue={me.about} rows={3} />
        <TextArea
          name="why"
          label="Why do you care about AI risk?"
          defaultValue={me.why}
          rows={3}
        />
        <TagPicker
          name="interests"
          legend="What would you like to help with?"
          tags={TAGS}
          picked={me.interests}
          testId="interests"
        />
        <TextArea
          name="experience"
          label="What experience do you have with this?"
          defaultValue={me.experience}
          rows={3}
        />
        <Choice
          name="hours"
          legend="How many hours a week would you like to volunteer?"
          options={HOURS}
          defaultValue={me.hours}
          testId="hours"
        />
        <FormActions>
          <Act to={back} className={button.primary} testId="save-profile">
            Save
          </Act>
          <Link href={back} className={`${quietAction} px-1.5`}>
            Cancel
          </Link>
          <PrivacyLink />
        </FormActions>
      </FormCard>
    </HubFrame>
  )
}
