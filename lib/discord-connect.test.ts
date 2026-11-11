import { describe, expect, it } from 'vitest'
import { backPath } from './discord-connect'

describe('where Connect Discord brings a person back to', () => {
  it('is the page of a stream or a local group, or their profile', () => {
    for (const path of ['/s/town-halls', '/g/iowa-city', '/me']) {
      expect(backPath(path)).toBe(path)
    }
  })

  it('is the main page for anything else: no other page, and no other site', () => {
    for (const path of [
      null,
      undefined,
      '',
      '/me/edit',
      '/me?next=https://evil.example',
      '/manage',
      '/v/media-outreach',
      '/s/town-halls/../../manage',
      '//evil.example/me',
      'https://evil.example/s/town-halls',
    ]) {
      expect(backPath(path)).toBe('/')
    }
  })
})
