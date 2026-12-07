'use server'

import { addPicture } from '@/data/pictures'
import { readPicture } from '@/lib/pictures'
import { requireInHub } from '@/lib/session'

/**
 * What "Add a picture" gets back (components/picture-button.tsx): the picture's address, which it
 * puts into the text, or why it was not added: `kind`, no JPEG, PNG or WebP; `large`, more than
 * 1 MB; `day`, the day's pictures (rule 68).
 */
export type Added = { path: string } | { refused: 'kind' | 'large' | 'day' }

/**
 * Stores the picture the button sent in `picture` (rule 68). Answers in place, as the feedback
 * button does (`CLAUDE.md`, Layout, 10.1): it is no form of its own, but a button within the form
 * of the text, whose page stays as it was; nothing another page shows changes until that form
 * is saved.
 */
export async function uploadPicture(formData: FormData): Promise<Added> {
  const person = await requireInHub()
  const bytes = await readPicture(formData.get('picture'))
  if (bytes === 'large') return { refused: 'large' }
  const added = bytes && (await addPicture(person, bytes))
  if (added === 'day') return { refused: 'day' }
  return added ? { path: added } : { refused: 'kind' }
}
