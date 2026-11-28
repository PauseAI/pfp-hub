import { describe, expect, it } from 'vitest'
import { readProject } from './projects'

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

  it('takes none without it, as a form from before it sends, or with what no form sends', () => {
    expect(readProject(form(FILLED))).toBeNull()
    expect(readProject(form({ ...FILLED, listed: 'on', team: 'asheville' }))).toBeNull()
    for (const share of ['team:', 'asheville', 'everyone']) {
      expect(readProject(form({ ...FILLED, share }))).toBeNull()
    }
  })
})
