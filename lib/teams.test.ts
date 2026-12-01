import { describe, expect, it } from 'vitest'
import { communityName, localGroupName, readCommunity, readLocalGroupRequest } from './teams'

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
    expect(communityName('Asheville')).toBe('Asheville circle')
    expect(communityName('DC')).toBe('DC circle')
  })

  it('names a local circle as a local group where it kept its circle’s name, and keeps any other (since 2026-12-01)', () => {
    expect(localGroupName('Asheville circle')).toBe('Asheville for a Pause')
    expect(localGroupName('DC Circle')).toBe('DC for a Pause')
    expect(localGroupName(communityName('Black Mountain'))).toBe('Black Mountain for a Pause')
    // One that would be longer than a name may be (100) stays as it is.
    const long = `${'a'.repeat(93)} circle`
    expect(localGroupName(long)).toBe(long)
    for (const name of [
      'Asheville for a Pause',
      'People for a Pause Boone',
      'Circle',
      'Encircle',
      'Asheville volunteers',
    ]) {
      expect(localGroupName(name)).toBe(name)
    }
  })

  it('takes none without a town, with a town too long for a name, or with a state nobody knows, and a description as long as it is', () => {
    expect(readCommunity(form({ town: '   ', description: 'Hello' }))).toBeNull()
    expect(readCommunity(form({ description: 'Hello' }))).toBeNull()
    for (const state of ['', 'nc', 'North Carolina', 'XX']) {
      const why: string[] = []
      expect(readCommunity(form({ town: 'Asheville', state }), why)).toBeNull()
      expect(why).toEqual(['The state is not picked.'])
    }
    // From 2026-11-29 a town had no limit (before, 60 characters): since 2026-12-01 as many as
    // leave "<town> for a Pause" a name (`NAME_MAX` of lib/text.ts). Its address takes the
    // first 60 of them (`slugOf`).
    const town = 'a'.repeat(88)
    const description = 'd'.repeat(100_000)
    expect(readCommunity(form({ town, description }))).toEqual({ town, state: null, description })
    const why: string[] = []
    expect(readCommunity(form({ town: `${town}a` }), why)).toBeNull()
    expect(why).toEqual(['The town is longer than 88 characters.'])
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
