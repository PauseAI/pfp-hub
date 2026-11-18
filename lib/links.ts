import type { StateId } from '@/world'

/** The website's privacy page: at the foot of every page, and wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.org/privacy/'

/**
 * The address of a page in a state (README, Addresses): `at('active', 'teams')` is
 * /active/teams/, `at('active')` the state's own address, where that stage begins.
 */
export function at(state: StateId, page = ''): string {
  return page ? `/${state}/${page}/` : `/${state}/`
}

// A page's address within a state, for `at`: `at(view.state, projectPage('newsletter'))`.

export function projectPage(slug: string): string {
  return `projects/${slug}`
}

/** A quest's step, by its number among the quest's steps, from 1. */
export function stepPage(slug: string, number: number): string {
  return `projects/${slug}/${number}`
}

export function teamPage(slug: string): string {
  return `teams/${slug}`
}

/** A person's profile; the volunteer's own is `me`, behind their initials. */
export function personPage(id: string, me: string): string {
  return id === me ? 'me' : `people/${id}`
}
