import type { NewCommunity } from '@/data/teams'
import { APPLICATION_MAX } from './applications'
import { TEXT_MAX } from './manage'
import { lines, markdown, oneLine } from './text'

// What the forms of the tab Teams may hold (P 18, 19). The forms tell the browser the same,
// so only a request no form sent comes back.

/** A town's name: far above any real one, and short enough for its page's address. */
export const TOWN_MAX = 60

const length = (text: string) => Array.from(text).length

/**
 * A community's name follows from its town: "Asheville for a Pause" (Spec 14.8, since 2026-11-28;
 * P 17.1 had "People for a Pause Asheville").
 */
export const COMMUNITY_SUFFIX = 'for a Pause'

export function communityName(town: string): string {
  return `${town} ${COMMUNITY_SUFFIX}`
}

/** "Create your local group": the town, and a description if they like. Null without a town. */
export function readCommunity(form: FormData): NewCommunity | null {
  const town = oneLine(form.get('town'))
  const description = markdown(form.get('description'))
  if (!town || length(town) > TOWN_MAX || length(description) > TEXT_MAX) return null
  return { town, description }
}

/**
 * A community's application to become a local group: who would lead it, by their id, and what
 * the community has done so far. Null unless both are there.
 */
export function readLocalGroupRequest(form: FormData): { leadId: string; text: string } | null {
  const leadId = oneLine(form.get('lead'))
  const text = lines(form.get('done'))
  if (!leadId || length(leadId) > 100 || !text || length(text) > APPLICATION_MAX) return null
  return { leadId, text }
}
