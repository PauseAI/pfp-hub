import type { GroupKind } from '@/generated/prisma/client'

/** The website's privacy page: linked wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.org/privacy/'

/** The main page lists the local groups within this many miles (Spec 9). */
export const NEARBY_MILES = 50

/** The vacancy the main page's last line links (Spec 7, 16): its slug is fixed. */
export const START_A_GROUP_SLUG = 'start-a-local-group'

const PREFIX: Record<GroupKind, string> = {
  stream: '/s/',
  quick_actions: '/s/',
  local_group: '/g/',
  vacancy: '/v/',
}

/** A group's page: /s/… for a stream and for Quick actions, /g/… a local group, /v/… a vacancy. */
export function groupPath(group: { kind: GroupKind; slug: string }): string {
  return PREFIX[group.kind] + encodeURIComponent(group.slug)
}

/** A step's page: its number among its group's steps, from 1. */
export function stepPath(group: { kind: GroupKind; slug: string }, number: number): string {
  return `${groupPath(group)}/${number}`
}
