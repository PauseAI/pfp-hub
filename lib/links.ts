import type { GroupKind } from '@/generated/prisma/client'

/** The website's privacy page: at the foot of every page, and wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.org/privacy/'

/** The website's signup form (Spec 4): the sign-in page links it for whoever has not signed up. */
export const JOIN_URL = 'https://peopleforapause.org/join/'

/** Our events, on Luma: beside the application in the welcome email, and while one waits (P 10, 12). */
export const EVENTS_URL = 'https://luma.com/pfp'

/** How to write markdown, in a minute: linked where a form's texts are markdown. */
export const MARKDOWN_URL = 'https://commonmark.org/help/'

/** The main page lists the local groups within this many miles (Spec 9). */
export const NEARBY_MILES = 50

/**
 * The page the main page's last line links to lead a local group (Spec 7, 16): a vacancy at a
 * fixed address, but not one of the volunteer vacancies, which are national roles: it is not
 * on their list, and its page leads back to the main page.
 */
export const START_A_GROUP_SLUG = 'start-a-local-group'

// A page of the hub, as the hub writes its addresses: /, /groups, /projects/town-halls/2,
// /manage/town-halls/step?id=…. Nothing with dots, backslashes, empty segments or escapes,
// which a browser may read as another site (//example.org, /..//example.org).
const HUB_PAGE = /^\/$|^(?:\/[A-Za-z0-9_-]+)+\/?(?:\?[A-Za-z0-9_=&-]*)?$/

/** Whether `path` is the address of a page of the hub, and of nothing else. */
export function isHubPage(path: string): boolean {
  return HUB_PAGE.test(path)
}

/** The request header in which proxy.ts names the page that was asked for (lib/session.ts). */
export const ASKED_FOR = 'x-hub-asked-for'

/**
 * Where signing in leads, and the onboarding after it: `next`, the page somebody asked for
 * before they were signed in, carried there by the sign-in page, its email's link and their
 * forms. Anybody can write a link with a `next` of their own, so it counts only as a page of
 * the hub (`isHubPage`: never another site), and not as one that does something by being
 * opened (/api: Connect Discord) or that signs somebody in (/sign-in: as the link's writer).
 * Everything else is the main page.
 */
export function pageAfterSignIn(next: unknown): string {
  const page = typeof next === 'string' && next.length <= 200 && isHubPage(next)
  return page && !/^\/(?:api|sign-in)(?:[/?]|$)/.test(next) ? next : '/'
}

/** `path` with the page to go on to after it, where that is not the main page anyway. */
export function withNext(path: string, next: unknown): string {
  const page = pageAfterSignIn(next)
  return page === '/'
    ? path
    : `${path}${path.includes('?') ? '&' : '?'}next=${encodeURIComponent(page)}`
}

const PREFIX: Record<GroupKind, string> = {
  quest: '/projects/',
  collab: '/projects/',
  local_community: '/g/',
  local_group: '/g/',
  national_team: '/g/',
  vacancy: '/v/',
}

/**
 * A group's page: /projects/… for a project (P; Spec 21), and at the addresses of before v2
 * until their pages are there, /g/… for a team and /v/… the vacancy.
 */
export function groupPath(group: { kind: GroupKind; slug: string }): string {
  return PREFIX[group.kind] + encodeURIComponent(group.slug)
}

/**
 * What stands below /projects/ and /teams/ beside the pages of projects and teams: no
 * project or team gets one of these as its address (lib/manage.ts, `isSlug`).
 */
export const RESERVED_SLUGS: readonly string[] = ['browse', 'new', 'past', 'local', 'lead']

/** "Create a project": the form, empty or filled in from a template (P 15.4). */
export function newProjectPath(template?: string): string {
  return template ? `/projects/new?template=${encodeURIComponent(template)}` : '/projects/new'
}

/** A person's profile. */
export function profilePath(id: string): string {
  return `/people/${encodeURIComponent(id)}`
}

/** A step's page: its number among its group's steps, from 1. */
export function stepPath(group: { kind: GroupKind; slug: string }, number: number): string {
  return `${groupPath(group)}/${number}`
}

/** Manage, the page of a group's lead and of admins (Spec 18); one address for every kind. */
export function managePath(group: { slug: string }): string {
  return `/manage/${encodeURIComponent(group.slug)}`
}

/**
 * Manage's Admin, saying why what an admin set was not taken: one `error` for each value
 * (`noticeOf` in components/manage-form.tsx).
 */
export function adminErrorsPath(group: { slug: string }, errors: string[]): string {
  return `${managePath(group)}?${errors.map((error) => `error=${error}`).join('&')}#admin`
}

/** The form of a step in Manage: of the step with this id, or of a new one. */
export function stepFormPath(group: { slug: string }, stepId?: string): string {
  return `${managePath(group)}/step${stepId ? `?id=${encodeURIComponent(stepId)}` : ''}`
}

/** A direct link's page (Spec 8): what an admin copies and sends to whoever was vetted. */
export function directLinkPath(token: string): string {
  return `/join/${encodeURIComponent(token)}`
}

/**
 * The apply page of what is joined by application: a project's below its page (P 15.3), a
 * team's and the vacancy's at the address of before v2.
 */
export function applyPath(group: { kind: GroupKind; slug: string }): string {
  const slug = encodeURIComponent(group.slug)
  return group.kind === 'quest' || group.kind === 'collab'
    ? `/projects/${slug}/apply`
    : `/apply/${slug}`
}
