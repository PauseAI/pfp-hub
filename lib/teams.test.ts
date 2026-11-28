import { describe, expect, it } from 'vitest'
import { communityName, readCommunity, readLocalGroupRequest, TOWN_MAX } from './teams'

const form = (fields: Record<string, string>) => {
  const data = new FormData()
  for (const [name, value] of Object.entries(fields)) data.set(name, value)
  return data
}

describe('the form that creates a local community', () => {
  it('takes a town, on one line, and a description if there is one', () => {
    expect(
      readCommunity(form({ town: '  Black\n Mountain ', description: 'Hello\n\n- one' })),
    ).toEqual({ town: 'Black Mountain', description: 'Hello\n\n- one' })
    expect(readCommunity(form({ town: 'Asheville' }))).toEqual({
      town: 'Asheville',
      description: '',
    })
    expect(communityName('Asheville')).toBe('Asheville for a Pause')
    expect(communityName('DC')).toBe('DC for a Pause')
  })

  it('takes none without a town, or with one no address could hold', () => {
    expect(readCommunity(form({ town: '   ', description: 'Hello' }))).toBeNull()
    expect(readCommunity(form({ description: 'Hello' }))).toBeNull()
    expect(readCommunity(form({ town: 'a'.repeat(TOWN_MAX + 1) }))).toBeNull()
    expect(readCommunity(form({ town: 'a'.repeat(TOWN_MAX) }))).not.toBeNull()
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
    expect(readLocalGroupRequest(form({ lead: 'abc', done: 'a'.repeat(5001) }))).toBeNull()
  })
})
