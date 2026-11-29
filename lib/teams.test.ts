import { describe, expect, it } from 'vitest'
import { communityName, readCommunity, readLocalGroupRequest } from './teams'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('the form that creates a local community', () => {
  it('takes a town, on one line, its state, and a description if there is one', () => {
    expect(
      readCommunity(
        form({ town: '  Black\n Mountain ', state: 'NC', description: 'Hello\n\n- one' }),
      ),
    ).toEqual({ town: 'Black Mountain', state: 'NC', description: 'Hello\n\n- one' })
    // A form opened before it asked the state (2026-11-29) gives none: the creator's is taken.
    expect(readCommunity(form({ town: 'Asheville' }))).toEqual({
      town: 'Asheville',
      state: null,
      description: '',
    })
    expect(communityName('Asheville')).toBe('Asheville for a Pause')
    expect(communityName('DC')).toBe('DC for a Pause')
  })

  it('takes none without a town or with a state nobody knows, and a town and a description as long as they are', () => {
    expect(readCommunity(form({ town: '   ', description: 'Hello' }))).toBeNull()
    expect(readCommunity(form({ description: 'Hello' }))).toBeNull()
    for (const state of ['', 'nc', 'North Carolina', 'XX']) {
      const why: string[] = []
      expect(readCommunity(form({ town: 'Asheville', state }), why)).toBeNull()
      expect(why).toEqual(['The state is not picked.'])
    }
    // Since 2026-11-29 (before, a town had 60 characters at most): its address takes the
    // first 60 of them (`slugOf`).
    const town = 'a'.repeat(1_000)
    const description = 'd'.repeat(100_000)
    expect(readCommunity(form({ town, description }))).toEqual({ town, state: null, description })
  })
})

describe('a community’s application to become a local group', () => {
  it('names who would lead and says what the community has done, and nothing less', () => {
    expect(readLocalGroupRequest(form({ lead: 'abc', done: ' Two tables.\r\nA talk. ' }))).toEqual({
      leadId: 'abc',
      text: 'Two tables.\nA talk.',
    })
    expect(readLocalGroupRequest(form({ lead: 'abc', done: '  ' }))).toBeNull()
    expect(readLocalGroupRequest(form({ done: 'Two tables.' }))).toBeNull()
    expect(readLocalGroupRequest(form({ lead: 'abc', done: 'a'.repeat(50_000) }))).toMatchObject({
      text: 'a'.repeat(50_000),
    })
  })
})
