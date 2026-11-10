'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import {
  addStep,
  getManaged,
  moveStep,
  removeGroup,
  removeStep,
  updateContent,
  updateSettings,
  updateStep,
} from '@/data/manage'
import { contentFormPath, groupPath, managePath, stepFormPath, stepPath } from '@/lib/links'
import { changed, readContent, readSettings, readStep } from '@/lib/manage'
import { requireOnboarded } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The actions of Manage (Spec 18). Who may do what is the data-access module's (rules 10 and
// 11): here, whoever may not is sent to the main page, and nothing has changed. A form that
// cannot be saved comes back with `?error=` and says why; the browser has checked the same
// before (components/form.tsx), so that this only meets requests no form of ours sent. Of a
// form that is saved, only what its user changed is written (`changed`).

/** The group a form is about, by the id it carries, for whoever manages it. */
async function managed(formData: FormData) {
  const person = await requireOnboarded()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) redirect('/')
  return { person, group }
}

/** Save, of the group's content: on to its page, which shows what was saved. */
export async function saveContent(formData: FormData): Promise<void> {
  const { person, group } = await managed(formData)
  const content = readContent(group.kind, formData)
  if (!content) redirect(`${contentFormPath(group)}?error=1`)
  await updateContent(person, group.id, changed(content, formData))
  revalidatePath('/', 'layout')
  redirect(groupPath(group))
}

/**
 * Save, of a step's form. A new step goes to the end of the list, and back to it, where the
 * next one is added; a step that was changed is shown on its page.
 */
export async function saveStep(formData: FormData): Promise<void> {
  const { person, group } = await managed(formData)
  const stepId = oneLine(formData.get('step'))
  const step = readStep(formData)
  if (!step) redirect(`${stepFormPath(group, stepId)}${stepId ? '&' : '?'}error=1`)
  const saved = stepId ? await updateStep(person, stepId, changed(step, formData)) : null
  if (!stepId) await addStep(person, group.id, step)
  revalidatePath('/', 'layout')
  redirect(saved ? stepPath(saved, saved.number) : `${managePath(group)}#steps`)
}

async function move(formData: FormData, by: -1 | 1): Promise<never> {
  const person = await requireOnboarded()
  const group = await moveStep(person, oneLine(formData.get('step')), by)
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#steps` : '/')
}

/** A step's way up in the list of Manage. */
export async function moveStepUp(formData: FormData): Promise<void> {
  await move(formData, -1)
}

/** And down. */
export async function moveStepDown(formData: FormData): Promise<void> {
  await move(formData, 1)
}

/** Remove, in a step's form. */
export async function deleteStep(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const group = await removeStep(person, oneLine(formData.get('step')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#steps` : '/')
}

/** Save, of what admins set: the lead and the page's address. On to the page, at its address. */
export async function saveSettings(formData: FormData): Promise<void> {
  const { person, group } = await managed(formData)
  const settings = readSettings(formData)
  const saved = settings
    ? await updateSettings(person, group.id, changed(settings, formData))
    : 'invalid'
  if (!saved) redirect('/')
  if (typeof saved === 'string') redirect(`${managePath(group)}?error=${saved}#admin`)
  revalidatePath('/', 'layout')
  redirect(groupPath(saved))
}

/** Remove from the hub: an admin takes the group out, with all that hangs on it. */
export async function deleteGroup(formData: FormData): Promise<void> {
  const person = await requireOnboarded()
  const kind = await removeGroup(person, oneLine(formData.get('group')))
  revalidatePath('/', 'layout')
  redirect(kind === 'vacancy' ? '/vacancies' : kind === 'local_group' ? '/groups' : '/')
}
