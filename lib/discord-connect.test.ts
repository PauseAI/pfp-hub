import { describe, expect, it } from 'vitest'
import { backPath } from './discord-connect'

describe('where Connect Discord brings a person back to', () => {
  it('is the page of a project, of a step or of a team, or their profile', () => {
    for (const path of [
      '/projects/town-halls',
      '/projects/get-started/1',
      '/teams/iowa-city',
      '/me',
    ]) {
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
      '/s/town-halls',
      '/projects/town-halls/../../manage',
      '/projects/town-halls/apply',
      '//evil.example/me',
      'https://evil.example/projects/town-halls',
    ]) {
      expect(backPath(path)).toBe('/')
    }
  })
})
