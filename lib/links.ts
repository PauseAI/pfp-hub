import type { StateId } from '@/world'

/** The website's privacy page: at the foot of every page, and wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.org/privacy/'

/** A local team counts as nearby within this many miles. */
export const NEARBY_MILES = 50

/**
 * The address of a page in a state (README, Addresses): `at('active', 'teams')` is
 * /active/teams/, `at('active')` the state's own address, where that stage begins.
 */
export function at(state: StateId, page = ''): string {
  return page ? `/${state}/${page}/` : `/${state}/`
}
