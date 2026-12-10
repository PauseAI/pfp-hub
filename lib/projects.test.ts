import { describe, expect, it } from 'vitest'
import { readJoining, readProject, readTemplate } from './projects'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const FILLED = { name: 'Flyers', kind: 'project', description: 'One page.' }

describe('the form that creates a project', () => {
  it('shares it privately, lists it for everyone, or makes it a team’s, by one field', () => {
    // The vault's project ",get protest project template live on the hub", Spec 14.7.
    expect(readProject(form({ ...FILLED, share: 'private' }))).toMatchObject({
      list: false,
      team: null,
    })
    expect(readProject(form({ ...FILLED, share: 'listed' }))).toMatchObject({
      list: true,
      team: null,
    })
    expect(readProject(form({ ...FILLED, share: 'team:asheville' }))).toMatchObject({
      list: false,
      team: 'asheville',
    })
  })

  it('asks nothing of how it is joined, which follows from whom it is shared with', () => {
    // Rule 63 (since 2026-11-30, when "Joining" went from the form): what a form from before
    // sends of it is not read.
    const read = readProject(
      form({ ...FILLED, share: 'private', join: 'application', questions: 'Why?' }),
    )
    expect(read).not.toBeNull()
    expect(read).not.toHaveProperty('byApplication')
    expect(read).not.toHaveProperty('questions')
    // What a project's Manage reads below "Share with" while that is "Everyone": nothing, where
    // the form has no "Joining".
    expect(readJoining(form({ join: 'open' }))).toBe(false)
    expect(readJoining(form({ join: 'application' }))).toBe(true)
    expect(readJoining(form({}))).toBeUndefined()
    expect(readJoining(form({ join: 'closed' }))).toBeUndefined()
  })

  it('takes none without it, as a form from before it sends, or with what no form sends', () => {
    expect(readProject(form(FILLED))).toBeNull()
    expect(readProject(form({ ...FILLED, listed: 'on', team: 'asheville' }))).toBeNull()
    for (const share of ['team:', 'asheville', 'everyone']) {
      expect(readProject(form({ ...FILLED, share }))).toBeNull()
    }
  })

  it('takes a name of 100 characters at most, and says so of a longer one (since 2026-12-01)', () => {
    const name = 'n'.repeat(100)
    expect(readProject(form({ ...FILLED, name, share: 'private' }))).toMatchObject({ name })
    const why: string[] = []
    expect(readProject(form({ ...FILLED, name: `${name}!`, share: 'private' }), why)).toBeNull()
    expect(why).toEqual(['The name is longer than 100 characters.'])
  })
})

describe('the form that creates a template (since 2026-11-29)', () => {
  it('takes its name, kind, description, line and resources, and nothing of joining or sharing', () => {
    const sent = form({
      name: 'Phone bank',
      kind: 'project',
      description: 'Call your senators.',
      templateLine: '  Template for an evening   of calls. ',
      resources: '- [Script](https://example.org/script)',
      join: 'application',
      share: 'listed',
    })
    expect(readTemplate(sent)).toEqual({
      name: 'Phone bank',
      kind: 'project',
      description: 'Call your senators.',
      templateLine: 'Template for an evening of calls.',
      resources: '- [Script](https://example.org/script)',
    })
  })

  it('takes none without a name or a kind, or with a name too long, and says why', () => {
    const why: string[] = []
    expect(readTemplate(form({ name: ' ', kind: 'team' }), why)).toBeNull()
    expect(why).toEqual(['The name is empty.', 'Quest or Collab is not picked.'])
    const long: string[] = []
    expect(readTemplate(form({ ...FILLED, name: 'n'.repeat(101) }), long)).toBeNull()
    expect(long).toEqual(['The name is longer than 100 characters.'])
  })
})
