import type { NewProject, NewTemplate } from '@/data/projects'
import { lines, markdown, oneLine, refuse } from './text'

// "Create a project" (P 15.4) and "Create a template" (since 2026-11-29): what their forms may
// hold. The forms tell the browser the same (components/project-form.tsx), so only a request no
// form sent comes back.

/**
 * Who a new project is shared with (the vault's project ",get protest project template live on
 * the hub", Spec 14.7), the value of its form's field `share`: only the people its creator
 * invites, everyone once the core team has listed it, or one of its creator's teams, as
 * `team:<its address>`.
 */
export const SHARE = { private: 'private', listed: 'listed', team: 'team:' } as const

/**
 * What both forms ask first: a name, Quest or Collab, a description. The reasons it refuses
 * them go into `refused`, in this order.
 */
function readStart(form: FormData, refused: (string | false)[]) {
  const name = oneLine(form.get('name'))
  const kind = oneLine(form.get('kind'))
  refused.push(
    !name && 'The name is empty.',
    kind !== 'quest' && kind !== 'collab' && 'Quest or Collab is not picked.',
  )
  const project: NewProject['kind'] | null = kind === 'quest' || kind === 'collab' ? kind : null
  return { name, kind: project, description: markdown(form.get('description')) }
}

/**
 * How a project is joined, as its form's "Joining" says, in "Create a project" and in its
 * Manage (data/rules.ts, rule 63; since 2026-11-30): by application (true) or with one click
 * (false); undefined where neither is picked, or the form has no "Joining".
 */
export function readJoining(form: FormData): boolean | undefined {
  const join = oneLine(form.get('join'))
  return join === 'application' ? true : join === 'open' ? false : undefined
}

/**
 * The form that creates a project: a name; Quest or Collab; a description; how it is joined,
 * and for one joined by application the questions its apply page asks, a question to a line;
 * who it is shared with: privately, asking that it be listed for everyone, or as a project of
 * one of the person's teams, by its address; the template it is filled in from, by its
 * address. Null unless all of it is sound; `why` says why not.
 */
export function readProject(form: FormData, why: string[] = []): NewProject | null {
  const refused: (string | false)[] = []
  const { name, kind, description } = readStart(form, refused)
  const byApplication = readJoining(form)
  // A question to a line: no line is empty.
  const questions = lines(form.get('questions')).replace(/\n+/g, '\n')
  const template = oneLine(form.get('template'))
  const share = oneLine(form.get('share'))
  const team = share.startsWith(SHARE.team) ? share.slice(SHARE.team.length) : ''
  refused.push(
    byApplication === undefined && 'Joining is not picked.',
    share !== SHARE.private && share !== SHARE.listed && !team && 'Share with is not picked.',
  )
  if (refuse(why, refused) || !kind) return null
  return {
    name,
    kind,
    description,
    byApplication: byApplication === true,
    questions,
    list: share === SHARE.listed,
    template: template || null,
    team: team || null,
  }
}

/**
 * The form that creates a template, an admin's (since 2026-11-29): a name; Quest or Collab; a
 * description; the line on what it is a template for; its resources. Nothing of who it is
 * shared with or how it is joined: nobody joins a template. Null unless all of it is sound;
 * `why` says why not.
 */
export function readTemplate(form: FormData, why: string[] = []): NewTemplate | null {
  const refused: (string | false)[] = []
  const { name, kind, description } = readStart(form, refused)
  if (refuse(why, refused) || !kind) return null
  return {
    name,
    kind,
    description,
    templateLine: oneLine(form.get('templateLine')),
    resources: markdown(form.get('resources')),
  }
}
