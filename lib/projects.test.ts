import { describe, expect, it } from 'vitest'
import { readJoining, readProject, readTemplate } from './projects'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

const FILLED = { name: 'Flyers', description: 'One page.' }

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

  it('asks how it is joined once it is listed, of one shared with everyone alone (rule 63)', () => {
    // Since 2026-12-10, Simon on the vault's item "consider revamping projects so it's not
    // project level quest vs collab but task level", Spec 5; from 2026-11-30 the form asked
    // nothing of it. Nothing of questions, which its Manage asks.
    const read = (share: string, join?: string) =>
      readProject(form({ ...FILLED, share, ...(join && { join }), questions: 'Why?' }))
    expect(read('listed', 'application')).toMatchObject({ list: true, byApplication: true })
    expect(read('listed', 'open')).toMatchObject({ list: true, byApplication: false })
    // A form without "Joining" (one from before, or a team's) asks for one click.
    expect(read('listed')).toMatchObject({ list: true, byApplication: false })
    for (const share of ['private', 'team:asheville']) {
      expect(read(share, 'application')).toMatchObject({ byApplication: false })
    }
    expect(read('listed', 'application')).not.toHaveProperty('questions')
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
  it('takes its name, description, line and resources, and nothing of joining or sharing', () => {
    const sent = form({
      name: 'Phone bank',
      description: 'Call your senators.',
      templateLine: '  Template for an evening   of calls. ',
      resources: '- [Script](https://example.org/script)',
      join: 'application',
      share: 'listed',
    })
    expect(readTemplate(sent)).toEqual({
      name: 'Phone bank',
      description: 'Call your senators.',
      templateLine: 'Template for an evening of calls.',
      resources: '- [Script](https://example.org/script)',
    })
  })

  it('takes none without a name, or with a name too long, and says why', () => {
    const why: string[] = []
    expect(readTemplate(form({ name: ' ' }), why)).toBeNull()
    expect(why).toEqual(['The name is empty.'])
    const long: string[] = []
    expect(readTemplate(form({ ...FILLED, name: 'n'.repeat(101) }), long)).toBeNull()
    expect(long).toEqual(['The name is longer than 100 characters.'])
  })
})
