'use server'

import { revalidatePath } from 'next/cache'
import { redirect } from 'next/navigation'
import { after } from 'next/server'
import {
  addStep,
  addTask,
  getManaged,
  moveStep,
  moveTask,
  removeGroup,
  removeStep,
  removeTask,
  setLead,
  updateContent,
  updateSettings,
  updateStep,
  updateTask,
  type GroupPlace,
  type ManagedGroup,
} from '@/data/manage'
import {
  addMember,
  decide,
  makeTeamMember,
  removeMember,
  setManager,
  undoDecision,
} from '@/data/memberships'
import { endProject, reopenProject, requestListing } from '@/data/projects'
import { discordOfGroup } from '@/data/discord'
import { notifyApplicant } from '@/lib/applications'
import {
  dropGroupRoleLogged,
  ensureGroupDiscordLogged,
  syncGroupLogged,
  syncRolesLogged,
  tieTypedChannel,
} from '@/lib/discord'
import { tellAdminsOfRequest, tellOfAdding } from '@/lib/hub'
import { NO_LONGER, sendBack } from '@/lib/kept'
import { isTeam } from '@/lib/kinds'
import {
  addMemberPath,
  adminErrorsPath,
  groupPath,
  managePath,
  stepFormPath,
  stepPath,
  taskFormPath,
} from '@/lib/links'
import {
  changed,
  editedFieldsOf,
  readContent,
  readSettings,
  readStep,
  readTask,
} from '@/lib/manage'
import { readSought } from '@/lib/profile'
import { SHARE } from '@/lib/projects'
import { requireInHub } from '@/lib/session'
import { oneLine } from '@/lib/text'

// The actions of Manage (the project ",create hub v2", Spec 14.1). Who may do what is the
// data-access module's (rules 10, 11 and 44 to 48). A form that is not saved, for what it
// holds or because its user may no longer change what it changes, comes back as it was sent,
// saying why (`sendBack` in lib/kept.ts), and nothing has changed; the browser has checked
// what it can before (components/form.tsx). Of a form that is saved, only what its user
// changed is written (`changed`).
//
// Manage is one form, and every button in it saves what was typed before it does its own
// part (moving a step or a task, opening a step's or a task's form, deciding an application,
// ending the project): no button takes typed text away.

/**
 * Saves Manage's form: the content (of a local community, for its member who does not manage
 * it, its description and resources: rule 39), and for admins the address, the Discord channel
 * and what they set of a project, "Share with" among it. A project's creator who is no admin
 * picks "Everyone (needs approval)" there to ask that it be listed (rule 34; since 2026-11-29,
 * in place of "List it for everyone" at the foot of its page). Returns where the group now is;
 * a form that cannot be saved goes back to Manage, saying why: of what admins set, each value
 * that was not taken, in Admin.
 */
async function save(formData: FormData): Promise<GroupPlace> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const why: string[] = []
  const content = readContent(group, formData, editedFieldsOf(group), why)
  if (!content) return sendBack(person, formData, why)
  if (!(await updateContent(person, group.id, changed(content, formData)))) {
    return sendBack(person, formData, [NO_LONGER])
  }
  // The request waits for the admins, who are told (Spec 19); one that waits already is not
  // sent again (`requestListing`).
  const asks = !person.isAdmin && oneLine(formData.get('share')) === SHARE.listed
  if (asks && (await requestListing(person, group.slug))) {
    after(() => tellAdminsOfRequest('listing'))
  }
  let place: GroupPlace = group
  if (person.isAdmin) {
    const settings = readSettings(group, formData)
    const set = settings ? changed(settings, formData) : {}
    const saved = settings ? await updateSettings(person, group.id, set) : 'invalid'
    if (!saved) redirect('/')
    if (typeof saved !== 'string') {
      place = saved
      // Listed, a project carries a Discord role and channel; unlisted, or made a template, no
      // more (Spec 17).
      if (set.listed !== undefined || set.template !== undefined) {
        after(() => syncGroupLogged(group.id))
      }
      // Made a template, it has nobody in it any more (rule 30): whoever was loses its role.
      const { left } = saved
      if (left.length > 0) after(() => syncRolesLogged(...left))
    }
    // The channel that was named, if any: the bot ties it to the group (Spec 23).
    const channel = await tieTypedChannel(group.id, oneLine(formData.get('discordChannel')))
    const refused = typeof saved === 'string' ? saved : null
    const errors = [refused, channel].filter((error) => error !== null)
    if (errors.length > 0) {
      revalidatePath('/', 'layout')
      // The content is saved; what admins set comes back as it was typed, and Admin says why.
      return sendBack(person, formData, [], adminErrorsPath(place, errors))
    }
    // What carries a Discord role and channel gets what it lacks of them.
    after(() => ensureGroupDiscordLogged(group.id))
  }
  revalidatePath('/', 'layout')
  return place
}

/** Save: back to the page it manages, which shows what was saved (a project's, a team's). */
export async function saveManage(formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(groupPath(group))
}

/** A step's line in the list, or "Add a step": on to that step's form, or a new one's. */
export async function openStep(stepId: string, formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(stepFormPath(group, oneLine(stepId) || undefined))
}

async function move(
  of: 'steps' | 'tasks',
  id: string,
  formData: FormData,
  by: -1 | 1,
): Promise<never> {
  const saved = await save(formData)
  const person = await requireInHub()
  const group = await (of === 'steps' ? moveStep : moveTask)(person, oneLine(id), by)
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(saved)}#${of}` : '/')
}

/** A step's way up in the list of Manage. */
export async function moveStepUp(stepId: string, formData: FormData): Promise<void> {
  await move('steps', stepId, formData, -1)
}

/** And down. */
export async function moveStepDown(stepId: string, formData: FormData): Promise<void> {
  await move('steps', stepId, formData, 1)
}

/**
 * A task's way up in the list of Manage (the vault's project ",get protest project template
 * live on the hub", Spec 22).
 */
export async function moveTaskUp(taskId: string, formData: FormData): Promise<void> {
  await move('tasks', taskId, formData, -1)
}

/** And down. */
export async function moveTaskDown(taskId: string, formData: FormData): Promise<void> {
  await move('tasks', taskId, formData, 1)
}

/**
 * The list a new step or task goes to the end of, where the next one is added: the project's
 * page where "Add a step" or "Add a task" there opened its form (`from`), else Manage.
 */
function listOf(group: ManagedGroup, fromPage: boolean, of: 'steps' | 'tasks'): string {
  return `${fromPage ? groupPath(group) : managePath(group)}#${of}`
}

/**
 * Save, of a step's form. A new step goes to the end of the list, and back to it, where the
 * next one is added; a step that was changed is shown on its page. A step of Get started has
 * a button, and no other (Spec 14.2).
 */
export async function saveStep(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const stepId = oneLine(formData.get('step'))
  const fromPage = oneLine(formData.get('from')) === 'page'
  const why: string[] = []
  const step = readStep(formData, group.enrolls === 'everyone', why)
  if (!step) return sendBack(person, formData, why)
  const saved = stepId ? await updateStep(person, stepId, changed(step, formData)) : null
  const added = !stepId && (await addStep(person, group.id, step))
  if (!saved && !added) {
    const gone = stepId && !group.steps.some(({ id }) => id === stepId)
    return sendBack(person, formData, [gone ? 'This step has been removed.' : NO_LONGER])
  }
  revalidatePath('/', 'layout')
  redirect(saved ? stepPath(saved, saved.number) : listOf(group, fromPage, 'steps'))
}

/** Remove, in a step's form. */
export async function deleteStep(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await removeStep(person, oneLine(formData.get('step')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#steps` : '/')
}

/** A task's line in the list, or "Add a task": on to that task's form, or a new one's. */
export async function openTask(taskId: string, formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(taskFormPath(group, oneLine(taskId) || undefined))
}

/**
 * Save, of a task's form (rule 45). A new task goes to the end of the list, and back to it,
 * where the next one is added; a task that was changed is shown on its page.
 */
export async function saveTask(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) return sendBack(person, formData, [NO_LONGER])
  const taskId = oneLine(formData.get('task'))
  const fromPage = oneLine(formData.get('from')) === 'page'
  const why: string[] = []
  const task = readTask(formData, why)
  if (!task) return sendBack(person, formData, why)
  const saved = taskId ? await updateTask(person, taskId, changed(task, formData)) : null
  const added = !taskId && (await addTask(person, group.id, task))
  if (!saved && !added) return sendBack(person, formData, [taskNotSaved(group, taskId)])
  revalidatePath('/', 'layout')
  redirect(saved ? stepPath(saved, saved.number) : listOf(group, fromPage, 'tasks'))
}

/**
 * Why a task's form that is sound saved nothing (rule 45): the project has ended, the task is
 * gone, or whoever it was given to has left the project meanwhile.
 */
function taskNotSaved(group: ManagedGroup, taskId: string): string {
  if (group.ended) return 'The project has ended.'
  if (taskId && !group.tasks.some(({ id }) => id === taskId)) return 'This task has been removed.'
  if (!group.manages) return NO_LONGER
  return 'Whoever you gave it to is no longer in the project: give it to somebody else, or leave it open.'
}

/** Remove, in a task's form. */
export async function deleteTask(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await removeTask(person, oneLine(formData.get('task')))
  revalidatePath('/', 'layout')
  redirect(group ? `${managePath(group)}#tasks` : '/')
}

/** "Add a member", below a team's members, for admins (rule 51): on to its page. */
export async function openAddMember(formData: FormData): Promise<void> {
  const group = await save(formData)
  redirect(addMemberPath(group))
}

/**
 * Add, beside someone "Add a member" found by name (rule 51): a team member at once, whose
 * Discord role follows, and who is emailed after the response (since 2026-11-29), unless the
 * admin added themselves; back to the same name, saying whom it added.
 */
export async function addToTeam(userId: string, formData: FormData): Promise<void> {
  const person = await requireInHub()
  const group = await getManaged(person, { id: oneLine(formData.get('group')) })
  if (!group) redirect('/')
  const member = oneLine(userId)
  const added = await addMember(person, group.id, member)
  if (added) {
    after(() => syncRolesLogged(member))
    if (member !== person.id) after(() => tellOfAdding(added, person))
  }
  revalidatePath('/', 'layout')
  redirect(addMemberPath(group, readSought(formData.get('name')), added ? member : ''))
}

/**
 * "Make … lead", below "Make lead" beside a member, for admins (rules 11, 48; since 2026-11-29):
 * they lead the group from then on, and the one before stays a member; a forming local group is
 * established with that. Their Discord roles follow, which an invitation may change. Nobody is
 * emailed.
 */
export async function makeLead(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const member = oneLine(userId)
  if (await setLead(person, oneLine(formData.get('group')), member)) {
    after(() => syncRolesLogged(member))
  }
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/** "Make team member", beside a team's trial team member (rule 44). */
export async function makeMember(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  await makeTeamMember(person, oneLine(formData.get('group')), oneLine(userId))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/**
 * "Make manager" (`made`) and "Remove as manager", beside a project's member (rule 29; the
 * vault's project ",get protest project template live on the hub", Spec 20). Whoever took it
 * back from themselves, and manages the project no more, goes on to its page.
 */
async function manager(userId: string, formData: FormData, made: boolean): Promise<never> {
  const saved = await save(formData)
  const person = await requireInHub()
  const groupId = oneLine(formData.get('group'))
  await setManager(person, groupId, oneLine(userId), made)
  revalidatePath('/', 'layout')
  const still = await getManaged(person, { id: groupId })
  redirect(still?.manages ? `${managePath(saved)}#members` : groupPath(saved))
}

/** "Make manager", beside a project's member. */
export async function makeManager(userId: string, formData: FormData): Promise<void> {
  await manager(userId, formData, true)
}

/** "Remove as manager", beside a project's manager. */
export async function takeBackManager(userId: string, formData: FormData): Promise<void> {
  await manager(userId, formData, false)
}

/** "Set to Done" and "Set to Cancelled", below "End project" (rule 35): a past project. */
export async function endManaged(how: 'done' | 'cancelled', formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  if (how === 'done' || how === 'cancelled') await endProject(person, saved.slug, how)
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#end`)
}

/** "Reopen project", of one that has ended: it runs again. */
export async function reopenManaged(formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  await reopenProject(person, saved.slug)
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#end`)
}

/** Remove from the hub: an admin takes the group out, with all that hangs on it. */
export async function deleteGroup(formData: FormData): Promise<void> {
  const person = await requireInHub()
  const groupId = oneLine(formData.get('group'))
  const discord = await discordOfGroup(groupId)
  const kind = await removeGroup(person, groupId)
  // Its Discord role goes with it; the channel stays, for the server's admins only.
  if (kind) after(() => dropGroupRoleLogged(discord?.discordRoleId ?? null))
  revalidatePath('/', 'layout')
  redirect(kind === 'vacancy' ? '/applications' : kind && isTeam(kind) ? '/teams' : '/')
}

async function decideApplication(
  membershipId: string,
  formData: FormData,
  status: 'member' | 'rejected',
): Promise<never> {
  const saved = await save(formData)
  const person = await requireInHub()
  const decision = await decide(person, oneLine(membershipId), status)
  // The applicant is told after the response (Spec 14, 16).
  if (decision) after(() => notifyApplicant(decision))
  if (decision?.status === 'member') after(() => syncRolesLogged(decision.applicant.id))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}

/** Accept, of an application that waits. */
export async function acceptApplication(membershipId: string, formData: FormData): Promise<void> {
  await decideApplication(membershipId, formData, 'member')
}

/** Reject, of an application that waits. */
export async function rejectApplication(membershipId: string, formData: FormData): Promise<void> {
  await decideApplication(membershipId, formData, 'rejected')
}

/** Remove, beside a member: they are in the group no more, and nobody is emailed. */
export async function removeMemberOf(userId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const member = oneLine(userId)
  // Their Discord role ends with the membership (Spec 23).
  const group = oneLine(formData.get('group'))
  if (await removeMember(person, group, member)) after(() => syncRolesLogged(member))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#members`)
}

/** Undo, of a decided application: it waits again, and nobody is emailed. */
export async function undoApplication(membershipId: string, formData: FormData): Promise<void> {
  const saved = await save(formData)
  const person = await requireInHub()
  const undone = await undoDecision(person, oneLine(membershipId))
  if (undone) after(() => syncRolesLogged(undone.userId))
  revalidatePath('/', 'layout')
  redirect(`${managePath(saved)}#applications`)
}
