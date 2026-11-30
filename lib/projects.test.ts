import { describe, expect, it } from 'vitest'
import { readJoining, readProject, readTemplate } from './projects'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const FILLED = { name: 'Flyers', kind: 'collab', description: 'One page.', join: 'open' }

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

  it('is joined with one click or by application, as "Joining" says, and by nothing else', () => {
    const shared = { ...FILLED, share: 'private' }
    expect(readProject(form(shared))).toMatchObject({ byApplication: false })
    expect(readProject(form({ ...shared, join: 'application' }))).toMatchObject({
      byApplication: true,
    })
    for (const join of ['', 'closed', 'Application']) {
      expect(readProject(form({ ...shared, join }))).toBeNull()
    }
    // What a project's Manage reads of it too (rule 63; since 2026-11-30): nothing, where the
    // form has no "Joining".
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
})

describe('the form that creates a template (since 2026-11-29)', () => {
  it('takes its name, kind, description, line and resources, and nothing of joining or sharing', () => {
    const sent = form({
      name: 'Phone bank',
      kind: 'quest',
      description: 'Call your senators.',
      templateLine: '  Template for an evening   of calls. ',
      resources: '- [Script](https://example.org/script)',
      join: 'application',
      share: 'listed',
    })
    expect(readTemplate(sent)).toEqual({
      name: 'Phone bank',
      kind: 'quest',
      description: 'Call your senators.',
      templateLine: 'Template for an evening of calls.',
      resources: '- [Script](https://example.org/script)',
    })
  })

  it('takes none without a name or a kind, and says why', () => {
    const why: string[] = []
    expect(readTemplate(form({ name: ' ', kind: 'team' }), why)).toBeNull()
    expect(why).toEqual(['The name is empty.', 'Quest or Collab is not picked.'])
  })
})
