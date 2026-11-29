import type { NewCommunity } from '@/data/teams'
import { lines, markdown, oneLine, refuse } from './text'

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

/**
 * "Create your local group": the town, and a description if they like. Null without a town;
 * `why` says why not.
 */
export function readCommunity(form: FormData, why: string[] = []): NewCommunity | null {
  const town = oneLine(form.get('town'))
  const description = markdown(form.get('description'))
  return refuse(why, [!town && 'The town is empty.']) ? null : { town, description }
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
    !text && 'What your group has done so far is empty.',
  ])
  return refused ? null : { leadId, text }
}
