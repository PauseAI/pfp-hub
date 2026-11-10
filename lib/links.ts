import type { GroupKind } from '@/generated/prisma/client'

/** The website's privacy page: linked wherever the hub asks for data. */
export const PRIVACY_URL = 'https://peopleforapause.org/privacy/'

/** How to write markdown, in a minute: linked where a form's texts are markdown. */
export const MARKDOWN_URL = 'https://commonmark.org/help/'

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

/** Manage, the page of a group's lead and of admins (Spec 18); one address for every kind. */
export function managePath(group: { slug: string }): string {
  return `/manage/${encodeURIComponent(group.slug)}`
}

/** The form of a group's content in Manage. */
export function contentFormPath(group: { slug: string }): string {
  return `${managePath(group)}/content`
}

/** The form of a step in Manage: of the step with this id, or of a new one. */
export function stepFormPath(group: { slug: string }, stepId?: string): string {
  return `${managePath(group)}/step${stepId ? `?id=${encodeURIComponent(stepId)}` : ''}`
}
