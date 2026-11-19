import type { NewProject } from '@/data/projects'
import { LINE_MAX, NAME_MAX, TEXT_MAX } from './manage'
import { lines, markdown, oneLine } from './text'

// "Create a project" (P 15.4): what its form may hold. The form tells the browser the same
// (components/project-form.tsx), so only a request no form sent comes back.

const length = (text: string) => Array.from(text).length

/**
 * The form that creates a project: a name; Quest or Collab; a description; how it is joined,
 * and for one joined by application the questions its apply page asks, a question to a line;
 * whether to ask that it be listed for everyone; the template it is filled in from and the
 * team it is a project of, by their addresses. Null unless all of it is sound.
 */
export function readProject(form: FormData): NewProject | null {
  const name = oneLine(form.get('name'))
  const kind = oneLine(form.get('kind'))
  const description = markdown(form.get('description'))
  const join = oneLine(form.get('join'))
  // A question to a line: no line is empty.
  const questions = lines(form.get('questions')).replace(/\n+/g, '\n')
  const template = oneLine(form.get('template'))
  const team = oneLine(form.get('team'))
  if (!name || length(name) > NAME_MAX) return null
  if (kind !== 'quest' && kind !== 'collab') return null
  if (join !== 'open' && join !== 'application') return null
  if (length(description) > TEXT_MAX || length(questions) > TEXT_MAX) return null
  if (length(template) > LINE_MAX || length(team) > LINE_MAX) return null
  return {
    name,
    kind,
    description,
    byApplication: join === 'application',
    questions,
    list: form.get('listed') === 'on',
    template: template || null,
    team: team || null,
  }
}
