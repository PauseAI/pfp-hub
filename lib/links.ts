import type { StateId } from '@/world'

/** The website's privacy page: at the foot of every page, and wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.org/privacy/'

/** Where the site is served: the public repository's name (next.config.ts). */
export const BASE_PATH = '/pfp-hub-messaging-prototype'

/**
 * The address of a page in a state (README, Addresses): `at('member', 'messages')` is
 * /member/messages/, `at('member')` the state's own address.
 */
export function at(state: StateId, page = ''): string {
  return page ? `/${state}/${page}/` : `/${state}/`
}

// A page's address within a state, for `at`.

/**
 * Messages: the list; a conversation by its `page` (a group's slug, `dm/<id>`); a thread by
 * its conversation and the id of its first message; `threads`, the member's threads. A DM
 * opened from "Ask a question" or "Reply in a DM" has what it is about in the thread's place:
 * the slug of the team or project (`askPage`), the feedback's id (`replyPage`).
 */
export function messagesPage(conversation?: string, thread?: string): string {
  if (!conversation) return 'messages'
  return thread ? `messages/${conversation}/${thread}` : `messages/${conversation}`
}

export const THREADS = 'threads'

/** The DM with someone. */
export function dmPage(id: string): string {
  return messagesPage(`dm/${id}`)
}

/** "Ask a question" about a team or project: the DM with its lead, which starts with its card. */
export function askPage(group: { slug: string; lead: string | null }): string {
  return messagesPage(`dm/${group.lead}`, group.slug)
}

/** An admin's "Reply in a DM" to feedback: the DM with its writer, which starts with its card. */
export function replyPage(feedback: { id: string; by: string }): string {
  return messagesPage(`dm/${feedback.by}`, feedback.id)
}

// The pages around Messages.

export const PROJECTS = 'projects'
export const TEAMS = 'teams'
export const PEOPLE = 'people'
/** One's own profile, behind the initials in the top bar. */
export const ME = 'me'

/** A person's profile: one's own is `ME`. */
export function personPage(id: string, me: string): string {
  return id === me ? ME : `${PEOPLE}/${id}`
}

export function groupPage(group: { kind: 'team' | 'project'; slug: string }): string {
  return `${group.kind === 'team' ? TEAMS : PROJECTS}/${group.slug}`
}

export function taskPage(project: string, task: string): string {
  return `${PROJECTS}/${project}/tasks/${task}`
}

/** What came in through the Feedback button: an admin's page (Spec 18). */
export const FEEDBACK = 'feedback'

/** The two emails (Spec 12), shown as pages. */
export function emailPage(which: 'unread' | 'digest'): string {
  return `emails/${which}`
}
