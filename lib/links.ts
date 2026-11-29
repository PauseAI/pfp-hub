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
 * its conversation and the id of its first message; `threads`, the member's threads.
 */
export function messagesPage(conversation?: string, thread?: string): string {
  if (!conversation) return 'messages'
  return thread ? `messages/${conversation}/${thread}` : `messages/${conversation}`
}

export const THREADS = 'threads'

// Pages around Messages that a message links to where the prototype has them.

export function personPage(id: string): string {
  return `people/${id}`
}

export function groupPage(group: { kind: 'team' | 'project'; slug: string }): string {
  return `${group.kind === 'team' ? 'teams' : 'projects'}/${group.slug}`
}

export function taskPage(project: string, task: string): string {
  return `projects/${project}/tasks/${task}`
}
