import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { Act } from '@/components/mock'
import { Facts, Initials, Interests, Invite } from '@/components/person'
import {
  Block,
  button,
  Chip,
  Crumb,
  MetaList,
  PageHead,
  quietAction,
  textLink,
} from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at, teamPage } from '@/lib/links'
import {
  STANDINGS,
  stateThatShows,
  TEAM_KINDS,
  type PersonView,
  type Role,
  type View,
} from '@/world'

/** What someone is in a team, as a profile names it. */
const ROLES: Record<Role, string> = {
  lead: 'Lead',
  member: 'Member',
  trial: 'Trial member',
  applied: 'Application sent',
}

/**
 * A profile (Spec 20), the volunteer's own and anybody's: today's, with the town in place of
 * the state, the interests as tags where the answer on work stood, and the teams. "Trial
 * member" or "Member" is the red chip of the page's head: beside the name, so that both colors
 * stay in view as the page scrolls. One's own shows an application that waits and has Edit,
 * Sign out and Delete account, as today; another's has the way back to People.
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
          own ? (
            !person.discord && (
              <Act
                to={connectedIn ? at(connectedIn, 'me') : undefined}
                className={button.discord}
                testId="connect-discord"
              >
                Connect Discord
              </Act>
            )
          ) : (
            <Invite view={view} person={person} />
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
          <Act className={button.primary} testId="edit-profile">
            Edit
          </Act>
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
