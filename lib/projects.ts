import type { NewProject } from '@/data/projects'
import { lines, markdown, oneLine, refuse } from './text'

// "Create a project" (P 15.4): what its form may hold. The form tells the browser the same
// (components/project-form.tsx), so only a request no form sent comes back.

/**
 * Who a new project is shared with (the vault's project ",get protest project template live on
 * the hub", Spec 14.7), the value of its form's field `share`: only the people its creator
 * invites, everyone once the core team has listed it, or one of its creator's teams, as
 * `team:<its address>`.
 */
export const SHARE = { private: 'private', listed: 'listed', team: 'team:' } as const

/**
 * The form that creates a project: a name; Quest or Collab; a description; how it is joined,
 * and for one joined by application the questions its apply page asks, a question to a line;
 * who it is shared with: privately, asking that it be listed for everyone, or as a project of
 * one of the person's teams, by its address; the template it is filled in from, by its
 * address. Null unless all of it is sound; `why` says why not.
 */
export function readProject(form: FormData, why: string[] = []): NewProject | null {
  const name = oneLine(form.get('name'))
  const kind = oneLine(form.get('kind'))
  const description = markdown(form.get('description'))
  const join = oneLine(form.get('join'))
  // A question to a line: no line is empty.
  const questions = lines(form.get('questions')).replace(/\n+/g, '\n')
  const template = oneLine(form.get('template'))
  const share = oneLine(form.get('share'))
  const team = share.startsWith(SHARE.team) ? share.slice(SHARE.team.length) : ''
  const refused = refuse(why, [
    !name && 'The name is empty.',
    kind !== 'quest' && kind !== 'collab' && 'Quest or Collab is not picked.',
    join !== 'open' && join !== 'application' && 'Joining is not picked.',
    share !== SHARE.private && share !== SHARE.listed && !team && 'Share with is not picked.',
  ])
  if (refused || (kind !== 'quest' && kind !== 'collab')) return null
  return {
    name,
    kind,
    description,
    byApplication: join === 'application',
    questions,
    list: share === SHARE.listed,
    template: template || null,
    team: team || null,
  }
}
