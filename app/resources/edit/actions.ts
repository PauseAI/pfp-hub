'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import {
  addResource,
  addSection,
  moveResource,
  moveSection,
  removeResource,
  removeSection,
  renameSection,
  updateResource,
} from '@/data/resources'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { changed } from '@/lib/manage'
import { readResource, readSectionName } from '@/lib/resources'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// What admins do in the Resources page's Edit and its two forms (rule 16): each leads back to
// Edit, at the section it acted on. For anybody else the data-access module does nothing. A
// form that is not saved comes back as it was sent, saying why (`sendBack` in lib/kept.ts).

const at = (sectionId: string | null) =>
  sectionId ? `/resources/edit#section-${encodeURIComponent(sectionId)}` : '/resources/edit'

/** Back to Edit, which shows what changed. */
function back(sectionId: string | null): never {
  revalidatePath('/', 'layout')
  redirect(at(sectionId))
}

/** Save, of a section's form: a new section at the end of the page, or its new name. */
export async function saveSection(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const id = oneLine(formData.get('id'))
  const why: string[] = []
  const name = readSectionName(formData, why)
  if (name === null) return sendBack(person, formData, why)
  const renamed = id ? changed({ name }, formData).name : name
  const saved = id
    ? renamed === undefined
      ? id
      : await renameSection(person, id, renamed)
    : await addSection(person, name)
  if (!saved) return sendBack(person, formData, [NO_LONGER])
  back(saved)
}

/** Remove, below a section's form: the section with its resources. */
export async function deleteSection(formData: FormData): Promise<void> {
  const person = await requireInHub()
  await removeSection(person, oneLine(formData.get('id')))
  back(null)
}

/** A section's way up the list. */
export async function moveSectionUp(id: string): Promise<void> {
  const person = await requireInHub()
  back((await moveSection(person, id, -1)) ? id : null)
}

/** And down. */
export async function moveSectionDown(id: string): Promise<void> {
  const person = await requireInHub()
  back((await moveSection(person, id, 1)) ? id : null)
}

/** Save, of a resource's form: a new one at the end of its section, or what was changed. */
export async function saveResource(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const id = oneLine(formData.get('id'))
  const why: string[] = []
  const content = readResource(formData, why)
  if (!content) return sendBack(person, formData, why)
  const saved = id
    ? await updateResource(person, id, changed(content, formData))
    : await addResource(person, content)
  if (!saved) return sendBack(person, formData, [NO_LONGER])
  back(saved)
}

/** Remove, below a resource's form. */
export async function deleteResource(formData: FormData): Promise<void> {
  const person = await requireInHub()
  back(await removeResource(person, oneLine(formData.get('id'))))
}

/** A resource's way up its section. */
export async function moveResourceUp(id: string): Promise<void> {
  const person = await requireInHub()
  back(await moveResource(person, id, -1))
}

/** And down. */
export async function moveResourceDown(id: string): Promise<void> {
  const person = await requireInHub()
  back(await moveResource(person, id, 1))
}
