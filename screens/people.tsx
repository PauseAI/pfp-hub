import Link from 'next/link'
import { HubFrame } from '@/components/hub-frame'
import { NotifyList } from '@/components/messages/notify'
import { Facts, Initials, Interests, MessageLink, standingOf } from '@/components/person'
import { Block, button, Crumb, PageHead, textLink } from '@/components/ui'
import { firstNameOf } from '@/lib/format'
import { at, groupPage, PEOPLE as PAGE, personPage } from '@/lib/links'
import {
  GROUPS,
  milesBetween,
  PEOPLE,
  person,
  PROFILES,
  type Person,
  type PersonId,
  type View,
} from '@/world'

/**
 * People, as on `main` (its app/people/page.tsx) without the filters: everyone else in the
 * hub, nearest first, a row each that opens their profile. New: "Message" on every row (Spec
 * 17), in ink as a row's action is.
 */
export function PeoplePage({ view }: { view: View }) {
  const { state, me } = view
  const people = (Object.keys(PEOPLE) as PersonId[])
    .filter((id) => id !== me.id)
    .map(person)
    .sort((a, b) => milesBetween(me.town, a.town) - milesBetween(me.town, b.town))
  return (
    <HubFrame view={view} tab="people" wide>
      <PageHead title="People" />
      <p className="mb-2 text-[15px] text-muted" data-testid="people-count">
        {people.length} people
      </p>
      <ul className="panel overflow-hidden" data-testid="people">
        {people.map((one) => (
          <li
            key={one.id}
            className="relative flex flex-wrap items-center gap-x-5 gap-y-3 border-t border-line p-4 first:border-t-0 has-[h3_a:hover]:bg-paper-2 sm:px-5"
            data-testid="person"
          >
            <Initials name={one.name} className="size-11 self-start text-base sm:self-center" />
            <div className="flex min-w-0 flex-1 basis-[220px] flex-col gap-1.5">
              <h3 className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[19px] leading-tight font-extrabold tracking-[-0.01em]">
                <Link
                  href={at(state, personPage(one.id, me.id))}
                  className="after:absolute after:inset-0 hover:underline"
                >
                  {one.name}
                </Link>
                <span
                  className="text-xs leading-[1.5] font-extrabold tracking-[0.08em] whitespace-nowrap text-red uppercase"
                  data-testid="standing"
                >
                  {standingOf(one.id)}
                </span>
              </h3>
              <ul className="flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-muted">
                <Facts person={one} reader={me} />
              </ul>
              <Interests id={one.id} />
            </div>
            <MessageLink
              state={state}
              person={one}
              className={`${button.tool} relative ml-16 sm:ml-0`}
              label
            />
          </li>
        ))}
      </ul>
    </HubFrame>
  )
}

/**
 * A profile, as on `main` (its components/profile.tsx): somebody's, from People or their name
 * on a page, with "Message" beside the name (Spec 17), in blue beside the red of where they
 * stand; and one's own, behind the initials in the top bar, which lists what comes by email,
 * channel by channel (Spec 13).
 */
export function ProfilePage({ view, who }: { view: View; who: Person }) {
  const { state, me } = view
  const own = who.id === me.id
  const first = own ? null : firstNameOf(who.name)
  const question = 'mt-4 mb-2.5 font-sans text-[17px] font-bold sm:text-lg'
  const teams = GROUPS.filter((group) => group.kind === 'team' && group.members.includes(who.id))
  return (
    <HubFrame view={view} tab={own ? undefined : 'people'}>
      {!own && <Crumb href={at(state, PAGE)}>People</Crumb>}
      <PageHead
        title={who.name}
        badge={
          <span
            className="rounded-tag bg-red px-2 py-[3px] text-[13px] leading-[1.3] font-extrabold tracking-[0.07em] whitespace-nowrap text-paper uppercase"
            data-testid="standing"
          >
            {standingOf(who.id)}
          </span>
        }
        action={
          !own && (
            <MessageLink
              state={state}
              person={who}
              className={`${button.secondary} min-w-[150px]`}
              label
            />
          )
        }
        before={
          <Initials name={who.name} className="size-16 text-2xl sm:size-[84px] sm:text-3xl" />
        }
      >
        <ul
          className="mt-4 flex flex-wrap gap-x-5 gap-y-1.5 text-[15px] font-medium"
          data-testid="facts"
        >
          <Facts person={who} reader={me} />
        </ul>
      </PageHead>

      <Block title={first ? `About ${first}` : 'About you'} testId="profile-about">
        <p className="prose">{PROFILES[who.id].about}</p>
        <p className={question}>
          {first ? `What ${first} would like to help with` : 'What you’d like to help with'}
        </p>
        <Interests id={who.id} />
      </Block>

      {teams.length > 0 && (
        <Block title={own ? 'Your teams' : 'Teams'} testId="profile-teams">
          <ul className="flex flex-col gap-2">
            {teams.map((team) => (
              <li key={team.slug} className="flex flex-wrap items-baseline gap-x-3">
                <Link href={at(state, groupPage(team))} className={textLink}>
                  {team.name}
                </Link>
                <span className="text-[15px] text-muted">
                  Established local group · {team.lead === who.id ? 'Lead' : 'Team member'}
                </span>
              </li>
            ))}
          </ul>
        </Block>
      )}

      {own && (
        <Block title="Email me about" id="email" testId="profile-email">
          <NotifyList view={view} />
        </Block>
      )}
    </HubFrame>
  )
}
