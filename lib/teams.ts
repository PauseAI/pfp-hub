import type { NewCommunity } from '@/data/teams'
import { lines, markdown, NAME_MAX, nameTooLong, oneLine, refuse } from './text'
import { isState } from './zip'

// What the forms of the tab Teams may hold (P 18, 19). The forms tell the browser the same,
// so only a request no form sent comes back.

/**
 * A community's name follows from its town: "Asheville for a Pause" (Spec 14.8, since 2026-11-28;
 * P 17.1 had "People for a Pause Asheville").
 */
export const COMMUNITY_SUFFIX = 'for a Pause'

export function communityName(town: string): string {
  return `${town} ${COMMUNITY_SUFFIX}`
}

/** How many characters a town has at most: as many as leave its community's name a name. */
const TOWN_MAX = NAME_MAX - communityName('').length

/**
 * "Start a local circle": the town, its state (a two-letter code; since 2026-11-29),
 * and a description if they like. A form without the state, opened before it had one, gives
 * none: the creator's own is taken. Null without a town, with one too long for the name it
 * gives (`NAME_MAX` of lib/text.ts; since 2026-12-01), or with a state the hub does not know;
 * `why` says why not.
 */
export function readCommunity(form: FormData, why: string[] = []): NewCommunity | null {
  const town = oneLine(form.get('town'))
  const state = form.has('state') ? oneLine(form.get('state')) : null
  const description = markdown(form.get('description'))
  const refused = refuse(why, [
    !town && 'The town is empty.',
    nameTooLong(communityName(town)) && `The town is longer than ${TOWN_MAX} characters.`,
    state !== null && !isState(state) && 'The state is not picked.',
  ])
  return refused ? null : { town, state, description }
}

/**
 * A community's application to become a local group: who would lead it, by their id, and what
 * the community has done so far. Null unless both are there; `why` says why not.
 */
export function readLocalGroupRequest(
  form: FormData,
  why: string[] = [],
): { leadId: string; text: string } | null {
  const leadId = oneLine(form.get('lead'))
  const text = lines(form.get('done'))
  const refused = refuse(why, [
    (!leadId || leadId.length > 100) && 'Who would lead the group is not picked.',
    !text && 'What your circle has done so far is empty.',
  ])
  return refused ? null : { leadId, text }
}
