import { notAPage, readPageLink } from './manage'
import { oneLine, refuse } from './text'

// What the forms of the Resources page may hold (data/resources.ts): a section's name, and a
// resource's section, title, link and line.

export type ResourceContent = {
  sectionId: string
  title: string
  /** A page of the web or of the hub. */
  url: string
  /** A line on what it is; may be empty. */
  description: string
}

/** A section's form: its name. Null for none, which `why` says. */
export function readSectionName(form: FormData, why: string[] = []): string | null {
  const name = oneLine(form.get('name'))
  return refuse(why, [!name && 'The name is empty.']) ? null : name
}

/**
 * A resource's form: its section, a title, a link, a line. Null unless all of it is sound;
 * `why` says why not.
 */
export function readResource(form: FormData, why: string[] = []): ResourceContent | null {
  const sectionId = oneLine(form.get('sectionId'))
  const title = oneLine(form.get('title'))
  const url = readPageLink(form.get('url'))
  const description = oneLine(form.get('description'))
  const refused = refuse(why, [
    !sectionId && 'No section is picked.',
    !title && 'The title is empty.',
    !url && (url === null ? 'The link is empty.' : notAPage('The link')),
  ])
  return refused || !url ? null : { sectionId, title, url, description }
}
